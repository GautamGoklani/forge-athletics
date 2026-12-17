import assert from 'node:assert/strict'
import postgres from 'postgres'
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
 const state=await request('state')
 spaces.push(state.user.space)
 return {request,...state}
}
try{
 const admin=await as('admin'), post=admin.request
 const iso=(d,h=9)=>new Date(Date.now()+d*86400000).toISOString().slice(0,10)+'T'+String(h-6).padStart(2,'0')+':30:00.000Z'
 const session={programme:0,capacity:10,coach:0,room:'The Yard',starts:iso(3),repeat:3}
 await post('create',session)
 await post('create',{...session,coach:1},400)
 await post('create',{...session,room:'Studio B'},400)
 await post('create',{...session,starts:iso(3-0,14),repeat:2})
 await post('block',{room:'Studio A',minutes:60,starts:iso(11,15),reason:'Floor cleaning'})
 await post('create',{...session,starts:iso(4,15),room:'Studio A'},400)
 const updated=await post('state')
 assert.ok(!updated.sessions.some(s=>s.starts===iso(4,15)))
 const slots=updated.sessions.filter(s=>s.series&&s.room==='The Yard'&&s.starts.slice(11,16)==='03:30')
 assert.equal(slots.length,3)
 await post('edit',{...session,id:slots[0].id,starts:iso(3,11),repeat:1})
 await post('configure',{kind:'offers',data:{code:'SAVE20',discount:20}})
 const account=admin.people[0].id
 await post('plan',{account,plan:1,months:1,coupon:'SAVE20'})
 await post('credit',{account,delta:3,reason:'Service credit'})
 await post('access',{account,enabled:false})
 await post('book',{account,id:slots[0].id},400)
 const report=await post('state')
 assert.ok(report.sales.some(r=>r.account===account&&r.amount===1199))
 assert.ok(report.audit.some(r=>r.action==='credit'))
 const member=await as('member')
 assert.ok(!member.settings.offers.SAVE20)
 await member.request('configure',{kind:'offers',data:{}},400)
 await member.request('plan',{plan:4,months:1})
 await member.request('request',{kind:'Private training',starts:iso(2,9),coach:0})
 const training=await member.request('state')
 assert.equal(training.active.privateLeft,1)
 await member.request('respond',{id:training.requests[0].id,status:'Cancelled'})
 assert.equal((await member.request('state')).active.privateLeft,2)
 const trainer=await as('trainer')
 await trainer.request('request',{kind:'Availability',minutes:90,starts:iso(3,9)})
 await trainer.request('checkin',{pass:crypto.randomUUID()},400)
 const attended=(await trainer.request('roster')).roster.map(([id,account,session,status])=>({id,account,session,status})).find(b=>b.status==='Attended')
 await trainer.request('attend',{booking:attended.id,id:attended.session,status:'No-show'})
 assert.equal((await trainer.request('roster')).roster.find(b=>b[0]===attended.id)[3],'No-show')
 console.log('Recurring schedules, rollback, coach and room conflicts, credit audit, discounts, access, demo isolation, private sessions, attendance and QR checks passed')
}finally{
 for(const space of spaces){
 await db.begin(async t=>{
 for(const table of ['sessions','accounts','studio_config','blocks','schedule_seed'])await t`delete from ${t(table)} where space=${space}`
 })
 }
 await db.end()
}
