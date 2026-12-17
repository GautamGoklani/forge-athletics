import assert from 'node:assert/strict'
const url='http://127.0.0.1:'+(process.env.WEB_PORT||5175)+'/api/'
async function request(path,data,cookie=''){
 const res=await fetch(url+path,{method:data?'POST':'GET',headers:{'X-Forge':'1',cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await res.json()
 return {result,cookie:res.headers.get('set-cookie')?.split(';')[0],status:res.status}
}
const {cookie}=await request('auth/demo',{role:'member'})
// The demo member has unlimited classes, so switch to a plan that counts credits.
assert.equal((await request('plan',{plan:2,months:1},cookie)).status,200)
const state=async()=> (await request('state',undefined,cookie)).result
const before=await state()
console.log(before.user?.role,before.active?.left,before.sessions?.[0].starts)
const s=before.sessions.find(s=>Date.parse(s.starts)>Date.now()+10800000&&s.spots===1)
const reserve=()=>request('book',{id:s.id},cookie)
const pair=await Promise.all([reserve(),reserve()])
console.log(pair)
assert.deepEqual(pair.map(x=>x.status).sort(),[200,400])
assert.equal((await state()).active.left,before.active.left-1)
const active=(await state()).sessions.find(x=>x.id===s.id)
const pass=await fetch(url+'pass/'+active.booking,{headers:{cookie}})
assert.ok((await pass.text()).includes('<svg'))
const next=before.sessions.find(x=>x.programme===s.programme&&x.spots&&Date.parse(x.starts)>Date.parse(s.starts))
assert.equal((await request('book',{id:next.id,from:s.id},cookie)).status,200)
assert.equal((await state()).sessions.find(x=>x.id===s.id).status,'Cancelled')
assert.equal((await request('cancel',{id:next.id},cookie)).status,200)
assert.equal((await state()).active.left,before.active.left)
assert.equal((await request('close',{id:s.id},cookie)).status,400)
const full=before.sessions.find(r=>r.spots===0&&Date.parse(r.starts)>Date.now()+7200000)
assert.equal((await request('book',{id:full.id},cookie)).status,200)
assert.equal((await state()).sessions.find(r=>r.id===full.id).status,'Waitlisted')
console.log('Booking, refund, authorization and waitlist passed')
