import {sql} from './db'
import {z} from 'zod'
const [email,role,coachId]=process.argv.slice(2)
const url=new URL(process.env.DATABASE_URL!)
try{
 if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Local staff setup only')
 const target=z.enum(['trainer','admin','member']).parse(role)
 const coach=target==='trainer'?z.coerce.number().int().nonnegative().parse(coachId):null
 await sql.begin(async t=>{
 const [a]=await t`update accounts set role=${target},coach=${coach} where space='studio' and email=${z.email().parse(email.toLowerCase())} and verified and password is not null returning id`
 if(!a)throw Error('Verify a studio account first')
 await t`delete from tokens where account=${a.id}`
 await t`insert into audit(actor,action,subject,detail) values(${a.id},'local role change',${String(a.id)},${target})`
 })
 console.log('Role updated. Sign in again.')
}finally{await sql.end()}
