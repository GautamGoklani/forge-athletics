// CPU time per request, without time spent waiting for PostgreSQL. A Cloudflare Worker on the free plan gets 10 ms.
// The figures include garbage collection and depend on the computer, so close other heavy programs first.
// Run with: node --env-file=.env --import tsx tests/cpu.mjs
import postgres from 'postgres'
const {createApi}=await import('../apps/api/app.ts'),{sql}=await import('../apps/api/db.ts')
const db=postgres(process.env.DATABASE_URL),api=createApi(()=>String(Math.random())),log=console.log,spaces=[],email='cpu-'+Date.now()+'@example.com'
console.log=()=>{}
let failed=false
let count=0
async function send(path,body,cookie='',read=true){
 count++
 const r=await api.request('/api/'+path,{method:body?'POST':'GET',headers:{cookie,'X-Forge':'1','Content-Type':'application/json'},body:body&&JSON.stringify(body)})
 // Decoding the reply is the browser's work, so measured requests skip it.
 const text=read||!r.ok?await r.text():(await r.arrayBuffer(),'')
 if(!r.ok)throw Error(path+' '+text)
 return {text,cookie:r.headers.get('set-cookie')?.split(';')[0]}
}
async function measure(name,run,times=20){
 const cpu=()=>{const c=process.cpuUsage();return (c.user+c.system)/1000}
 const start=cpu();await run();const first=cpu()-start
 for(let i=0;i<10;i++)await run()
 // Other programs can only add to the time, so the best of several batches is the fairest figure.
 let each=Infinity
 for(let n=0;n<6;n++){
 count=0
 const from=cpu();for(let i=0;i<times;i++)await run()
 each=Math.min(each,(cpu()-from)/count)
 }
 if(each>10)failed=true
 log(name.padEnd(26),each.toFixed(1).padStart(6)+' ms','  first run',first.toFixed(0)+' ms')
}
const [{id:last}]=await db`select coalesce(max(id),0) id from accounts`
try{
 await measure('Guest data',()=>send('state',undefined,'',false))
 for(const role of ['member','trainer','admin']){
 const {cookie}=await send('auth/demo',{role})
 const s=JSON.parse((await send('state',undefined,cookie)).text);spaces.push(s.user.space)
 await measure(role+' data '+Math.round((await send('state',undefined,cookie)).text.length/1024)+' KB',()=>send('state',undefined,cookie,false))
 if(role!=='member')await measure(role+' bookings '+Math.round((await send('roster',undefined,cookie)).text.length/1024)+' KB',()=>send('roster',undefined,cookie,false))
 if(role==='member'){
 const c=s.sessions.find(x=>x.spots>2&&Date.parse(x.starts)>Date.now()+9e6&&Date.parse(x.starts)<Date.now()+864e6)
 await measure('Book and cancel',async()=>{await send('book',{id:c.id},cookie);await send('cancel',{id:c.id},cookie)})
 await send('book',{id:c.id},cookie)
 const pass=JSON.parse((await send('state',undefined,cookie)).text).sessions.find(x=>x.id===c.id).booking
 await measure('Check-in pass',()=>send('pass/'+pass,undefined,cookie))
 }
 }
 await send('auth/signup',{name:'Cpu Test',email,password:'long password 1'})
 await measure('Sign in',()=>send('auth/login',{email,password:'long password 1'}))
 await measure('Open a demo',()=>send('auth/demo',{role:'member'}),4)
}finally{
 for(const r of await db`select distinct space from accounts where id>${last} and email='guest@demo.invalid' and name='Aarav Rao'`)spaces.push(r.space)
 await db`delete from accounts where email=${email}`
 for(const space of spaces)for(const table of ['sessions','enquiries','accounts','studio_config','blocks','schedule_seed'])await db`delete from ${db(table)} where space=${space}`
 await db.end();await sql.end()
}
log(failed?'Over 10 ms':'All within 10 ms')
process.exitCode=failed?1:0
