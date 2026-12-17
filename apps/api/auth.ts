import {randomBytes,scrypt,createHash,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {getCookie,setCookie,deleteCookie} from 'hono/cookie'
import type {Context} from 'hono'
import {z} from 'zod'
import {sql} from './db'
import {runtime} from './runtime'
import {requireRule as check} from './booking'
import {field} from '../../packages/shared/rules'
const random=()=>randomBytes(32).toString('hex')
/** One stored format only: bcrypt made by PostgreSQL. Hashing is slow on purpose, and a Cloudflare Worker has 10 ms
 of CPU, so the database does it. It receives this digest and never the password. */
const secret=(password:unknown)=>digest('forge:'+field('Password',z.string().min(8).max(128),password))
const bcrypt=(t:any,password:unknown)=>t`crypt(${secret(password)},gen_salt('bf',10))`
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
/** Accounts from before the change have a scrypt hash, which is replaced the first time it matches. */
async function matches(account:any,password:unknown){
 if(!account?.password)return false
 if(account.password.startsWith('$2')){
 const [r]=await sql`select crypt(${secret(password)},${account.password})=${account.password} same`
 return r.same as boolean
 }
 const salt=account.password.slice(0,64),key=await promisify(scrypt)(String(password),salt,64) as Buffer
 if(!timingSafeEqual(Buffer.from(account.password),Buffer.from(salt+key.toString('hex'))))return false
 await sql`update accounts set password=${bcrypt(sql,password)} where id=${account.id}`
 return true
}
export function current(c:Context){
 return sql`select a.id,a.space,a.name,a.role,a.coach,a.email,a.goal,a.verified,a.preferences,a.referral,t.device from tokens t join accounts a on a.id=t.account where t.hash=${digest(getCookie(c,'forge')||'')} and a.enabled and kind='login' and expires>now()`.then(r=>r[0])
}
export const emailSchema=z.string().trim().toLowerCase().email().max(180).refine(v=>!v.endsWith('.invalid'))
export async function issue(t:any,account:number,kind:'verify'|'reset',minutes=30):Promise<string>{
 const code=random()
 await t`insert into tokens values(${digest(code)},${account},${kind},now()+${minutes}::int*interval '1 minute')`
 return code
}
/** A mail problem is logged but does not undo the sign-up. The member can ask for the link again. */
async function mail(to:string,kind:'verify'|'reset',code:string){
 const {origin,send}=runtime(),link=origin+'/'+kind+'?code='+code
 const [subject,intro]=kind==='verify'?['Verify your Forge account','Open this link to verify your email address:']:['Reset your Forge password','Open this link to choose a new password:']
 try{await send({to,subject,link,text:intro+'\n\n'+link+'\n\nThe link works for 30 minutes. If you did not ask for it, ignore this email.'})}catch(e){console.error('Email not sent:',(e as Error).message)}
}
export async function auth(c:Context,b:any){
 const action=c.req.param('action')
 const old=digest(getCookie(c,'forge')||'')
 if(action==='password'){
 const [a]=await sql`select a.* from accounts a join tokens t on a.id=t.account where t.hash=${old} and kind='login' and expires>now() and enabled`
 check(await matches(a,b.current),'Incorrect current password')
 await sql.begin(async t=>{
 await t`update accounts set password=${bcrypt(t,b.password)} where id=${a.id}`
 await t`delete from tokens where account=${a.id} and hash<>${old}`
 })
 return c.json({ok:true})
 }
 if(action==='resend'){
 const u=await current(c)
 check(u&&!u.verified&&u.space==='studio','Sign in to verify your email')
 await sql`delete from tokens where account=${u.id} and kind='verify'`
 await mail(u.email,'verify',await issue(sql,u.id,'verify'))
 return c.json({ok:true})
 }
 if(action==='logout'){
 await sql`delete from tokens where hash=${old}`
 deleteCookie(c,'forge',{path:'/'})
 return c.json({ok:true})
 }
 let id:number
 if(action==='demo'){
 const role=z.enum(['member','trainer','admin']).parse(b.role)
 const [demo]=await sql`select open_demo(${random()},${role}) id`
 id=demo.id
 }else if(action==='reset'||action==='verify'){
 await sql.begin(async t=>{
 const [r]=await t`delete from tokens where hash=${digest(z.string().parse(b.code))} and kind=${action} and expires>now() returning account`
 check(r,'Invalid or expired link')
 if(action==='reset'){
 await t`update accounts set password=${bcrypt(t,b.password)},verified=true where id=${r.account}`
 await t`delete from tokens where account=${r.account}`
 }else await t`update accounts set verified=true where id=${r.account}`
 })
 return c.json({ok:true})
 }else{
 const email=field('Email address',emailSchema,b.email)
 const [a]=await sql`select * from accounts where space='studio' and email=${email}`
 if(action==='signup'||action==='forgot'){
 if(action==='signup')check(!a,'Email already registered')
 id=action==='signup'?(await sql`insert into accounts(space,name,email,password,role) values('studio',${field('Name',z.string().trim().min(2).max(60),b.name)},${email},${bcrypt(sql,b.password)},'member') returning id`)[0].id:a?.id
 if(id){
 const kind=action==='signup'?'verify':'reset'
 await mail(email,kind,await issue(sql,id,kind))
 }
 if(action==='forgot')return c.json({ok:true})
 }else{
 check(action==='login'&&a?.enabled&&await matches(a,b.password),'Incorrect email or password')
 id=a.id
 }
 }
 const token=random(),seconds=action==='demo'?7200:b.remember?2592000:86400
 await sql`with cleared as (delete from tokens where hash=${old} or expires<now()) insert into tokens values(${digest(token)},${id},'login',now()+${seconds}::int*interval '1 second')`
 setCookie(c,'forge',token,{httpOnly:true,secure:runtime().origin.startsWith('https:'),sameSite:'Lax',path:'/',maxAge:seconds})
 return c.json({ok:true})
}
