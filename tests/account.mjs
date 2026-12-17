import postgres from 'postgres'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
const sql=postgres(process.env.DATABASE_URL)
const email='test-'+randomUUID()+'@example.com',password=randomUUID()
let cookie=''
async function post(path,data={}){
 const r=await fetch('http://127.0.0.1:'+(process.env.API_PORT||8789)+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Forge':'1',cookie},body:JSON.stringify(data)})
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return r.status
}
/** The server may write its log slightly after it answers. */
async function code(kind){
 for(let i=0;i<20;i++){
 const line=readFileSync(process.env.API_LOG||'.local/api.log','utf8').split(/\r?\n/).findLast(s=>s.includes(email)&&s.includes('/'+kind+'?code='))
 if(line)return line.split('code=')[1]
 await new Promise(r=>setTimeout(r,250))
 }
 throw Error('No '+kind+' link in the log')
}
try{
 assert.equal(await post('auth/signup',{email,password,name:'QA Member'}),200)
 assert.equal(await post('auth/verify',{code:await code('verify')}),200)
 assert.equal(await post('plan',{plan:0}),200)
 assert.equal(await post('plan',{plan:0}),400)
 assert.equal(await post('plan',{plan:2,months:3,coupon:'FORGE10'}),200)
 assert.equal(await post('freeze'),200)
 assert.equal(await post('resume'),200)
 assert.equal(await post('auth/logout'),200)
 assert.equal(await post('auth/login',{email,password}),200)
 assert.equal(await post('auth/forgot',{email}),200)
 const replacement=randomUUID()
 assert.equal(await post('auth/reset',{code:await code('reset'),password:replacement}),200)
 assert.equal(await post('freeze'),401)
 assert.equal(await post('auth/login',{email,password:replacement}),200)
 console.log('Account verification, trial, checkout, freeze, login and password reset passed')
}finally{
 await sql`delete from accounts where space='studio' and email=${email}`
 await sql.end()
}
