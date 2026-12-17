// Membership, waitlist, points and staff rules. Needs the API running and DATABASE_URL set.
import assert from 'node:assert/strict'
import postgres from 'postgres'
import {scryptSync} from 'node:crypto'
const db=postgres(process.env.DATABASE_URL)
const url='http://127.0.0.1:'+(process.env.API_PORT||8789)+'/api/'
const spaces=[]
async function as(role){
 let cookie=''
 async function request(route,body,expected=200){
 const r=await fetch(url+route,{method:body?'POST':'GET',headers:{cookie,'X-Forge':'1','Content-Type':'application/json'},body:JSON.stringify(body)})
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 const data=await r.json()
 assert.equal(r.status,expected,route+' '+data.error)
 return data
 }
 await request('auth/demo',{role})
 const state=()=>request('state'),start=await state()
 spaces.push(start.user.space)
 return {request,state,id:start.user.id,space:start.user.space,start}
}
const at=(days,time)=>new Date(new Date(Date.now()+19800000+days*864e5).toISOString().slice(0,10)+'T'+time+':00+05:30').toISOString()
const upcoming=s=>s.sessions.filter(x=>['Confirmed','Waitlisted'].includes(x.status)&&Date.parse(x.starts)>Date.now())
const open=(s,n=3)=>s.sessions.filter(x=>!x.cancelled&&!x.status&&x.spots>=n&&Date.parse(x.starts)>Date.now()+9e6&&Date.parse(x.starts)<Date.now()+20*864e5)
try{
 const m=await as('member')
 // Freezing pauses the credit cycle instead of adding another one.
 await m.request('plan',{plan:1,months:1})
 await db`update memberships set starts=now()-interval '25 days',ends=now()+interval '5 days',status='frozen',frozen=now()-interval '20 days' where account=${m.id} and status='active'`
 const [{id:ms}]=await db`select id from memberships where account=${m.id} and status='frozen'`
 await db`insert into ledger(membership,period,delta) values(${ms},0,-8)`
 await m.request('resume',{})
 let s=await m.state()
 assert.equal(s.active.left,0)
 const [late]=await db`select member_period(m,m.ends-interval '1 hour') p from memberships m where id=${ms}`
 assert.equal(late.p,0)
 await m.request('book',{id:open(s).at(-1).id},400)
 // Annual plans run 365 days with 12 cycles.
 await m.request('plan',{plan:2,months:12})
 s=await m.state()
 assert.equal(Math.round((Date.parse(s.active.ends)-Date.parse(s.active.starts))/864e5),365)
 const [last]=await db`select member_period(m,m.ends-interval '1 hour') p from memberships m where id=${s.active.id}`
 assert.equal(last.p,11)
 // An expired waitlist place can be booked again.
 const target=open(s)[0]
 await m.request('book',{id:target.id})
 await db`update bookings set status='Expired' where account=${m.id} and session=${target.id}`
 await m.request('book',{id:target.id})
 // Moving out of a full class with a waitlist works and fills the seat.
 const full=s.sessions.find(x=>!x.spots&&Date.parse(x.starts)>Date.now()+9e6&&s.sessions.some(y=>y.programme===x.programme&&y.spots&&y.id!==x.id&&Date.parse(y.starts)>Date.now()+9e6))
 const [seat]=await db`select id,account from bookings where session=${full.id} and status='Confirmed' limit 1`
 await db`delete from bookings where id=${seat.id}`
 await db`insert into bookings(account,session,membership,status) values(${m.id},${full.id},${s.active.id},'Confirmed')`
 const other=s.sessions.filter(y=>y.programme===full.programme&&y.spots&&y.id!==full.id&&Date.parse(y.starts)>Date.now()+9e6)
 let moved=false
 for(const y of other.slice(0,8)){
 const r=await m.request('book',{id:y.id,from:full.id}).catch(()=>null)
 if(r){moved=true;break}
 }
 assert.ok(moved)
 const [{n}]=await db`select count(*)::int n from bookings where session=${full.id} and status='Confirmed'`
 assert.equal(n,full.capacity)
 // Points buy credits once, and only with enough balance.
 const before=await m.state()
 assert.ok(before.points>=400)
 await m.request('redeem',{kind:'class'})
 const after=await m.state()
 assert.equal(after.points,before.points-200)
 assert.equal(after.active.left,before.active.left+1)
 await m.request('redeem',{kind:'private'},400)
 // Private training keeps to opening hours.
 await m.request('plan',{plan:4,months:1})
 await m.request('request',{kind:'Private training',coach:2,starts:at(3,'05:00')},400)
 await m.request('request',{kind:'Private training',coach:2,starts:at(3,'20:30')},400)
 let booked=false
 for(const time of ['09:00','13:00','14:00','15:00','11:00'])if(!booked)booked=!!await m.request('request',{kind:'Private training',coach:2,starts:at(3,time)}).catch(()=>null)
 assert.ok(booked)
 // Ending the plan cancels everything ahead.
 assert.ok(upcoming(await m.state()).length)
 await m.request('end',{})
 s=await m.state()
 assert.equal(upcoming(s).length,0)
 assert.ok(s.requests.every(r=>r.status==='Cancelled'))
 await m.request('contact',{message:'Where can I park?'})

 const a=await as('admin')
 // Deactivating frees seats, with notice.
 const [busy]=await db`select b.account from bookings b join sessions x on x.id=b.session join accounts u on u.id=b.account where u.space=${a.space} and b.status='Confirmed' and x.starts>now() limit 1`
 await a.request('access',{account:busy.account,enabled:false})
 const [left]=await db`select count(*)::int n from bookings b join sessions x on x.id=b.session where b.account=${busy.account} and b.status in ('Confirmed','Waitlisted') and x.starts>now()`
 assert.equal(left.n,0)
 // Staff can cancel an approved private session.
 const person=a.start.people.find(p=>p.id!==busy.account)
 const [r]=await db`insert into requests(account,kind,coach,starts,ends,status) values(${person.id},'Private training',1,now()+interval '50 days',now()+interval '50 days 1 hour','Approved') returning id`
 await a.request('respond',{id:r.id,status:'Cancelled'})
 // People and staff access.
 assert.deepEqual(await a.request('invite',{name:'New Person',email:'new.person@example.com',role:'member'}),{ok:true,demo:true})
 await a.request('invite',{name:'New Person',email:'new.person@example.com',role:'member'},400)
 await a.request('staff',{account:person.id,role:'trainer',coach:1})
 await a.request('staff',{account:busy.account,role:'trainer',coach:1},400)
 await a.request('staff',{account:a.id,role:'member'},400)
 const enquiry=a.start.enquiries[0]
 await a.request('reply',{id:enquiry.id,reply:'Yes, come along on Saturday.'})
 const end=await a.state()
 assert.ok(end.staff.some(p=>p.id===person.id))
 assert.equal(end.enquiries.find(e=>e.id===enquiry.id).resolved,true)
 await m.request('staff',{role:'admin'},400)
 // Accounts with an older scrypt hash can still sign in, and are moved to bcrypt.
 const email='legacy-'+Date.now()+'@example.com',salt='ab'.repeat(32)
 const [old]=await db`insert into accounts(space,name,email,password,role) values('studio','Old Account',${email},${salt+scryptSync('older password',salt,64).toString('hex')},'member') returning id`
 try{
 await m.request('auth/login',{email,password:'wrong password'},400)
 await m.request('auth/login',{email,password:'older password'})
 assert.match((await db`select password from accounts where id=${old.id}`)[0].password,/^\$2/)
 await m.request('auth/login',{email,password:'wrong password'},400)
 await m.request('auth/login',{email,password:'older password'})
 }finally{await db`delete from accounts where id=${old.id}`}
 console.log('Freeze, annual cycles, waitlist, points, opening hours, ending plans, deactivation, staff access and replies passed')
}finally{
 for(const space of spaces)await db.begin(async t=>{
 for(const table of ['sessions','enquiries','accounts','studio_config','blocks','schedule_seed'])await t`delete from ${t(table)} where space=${space}`
 })
 await db.end()
}
