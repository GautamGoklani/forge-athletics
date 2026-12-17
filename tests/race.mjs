import postgres from 'postgres'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
const db=postgres(process.env.DATABASE_URL)
const space=randomUUID()
const request=async(token,action,id)=>fetch('http://127.0.0.1:'+(process.env.API_PORT||8789)+'/api/'+action,{method:'POST',headers:{Cookie:'forge='+token,'X-Forge':'1','Content-Type':'application/json'},body:JSON.stringify({id})})
try{
 const [s]=await db`insert into sessions(space,programme,coach,room,starts,capacity) values(${space},0,0,'Test',now()+interval '1 day',1) returning id`
 const users=new Map()
 for(let i=0;i<3;i++){
 const token=randomUUID()
 const [a]=await db`insert into accounts(space,name,email,role) values(${space},'Test',${i+'@test.invalid'},'member') returning id`
 users.set(a.id,token)
 await db`insert into memberships(account,plan,ends) values(${a.id},1,now()+interval '30 days')`
 await db`insert into tokens values(${createHash('sha256').update(token).digest('hex')},${a.id},'login',now()+interval '1 hour')`
 }
 const res=await Promise.all([...users.values()].map(t=>request(t,'book',s.id)))
 assert.ok(res.every(r=>r.ok))
 const read=()=>db`select * from bookings where session=${s.id} order by created,id`
 const rows=await read()
 assert.equal(rows.filter(r=>r.status==='Confirmed').length,1)
 const first=rows.find(r=>r.status==='Confirmed')
 const waiting=rows.filter(r=>r.status==='Waitlisted')
 assert.ok((await request(users.get(first.account),'cancel',s.id)).ok)
 const after=await read()
 assert.equal(after.find(r=>r.account===waiting[0].account).status,'Confirmed')
 assert.equal(after.find(r=>r.account===waiting[1].account).status,'Waitlisted')
 console.log('Last-seat race and FIFO promotion passed')
}finally{
 await db`delete from sessions where space=${space}`
 await db`delete from accounts where space=${space}`
 await db.end()
}
