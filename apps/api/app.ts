import {manage} from './management'
import {catalogue} from './catalog'
import {price,planDays,explain,field} from '../../packages/shared/rules'
// @ts-ignore The package ships no types.
import QR from 'qrcode-terminal/vendor/QRCode/index.js'
import {Hono,type Context} from 'hono'
import {bodyLimit} from 'hono/body-limit'
import {z} from 'zod'
import {current,auth,emailSchema} from './auth'
import {runtime} from './runtime'
import {sql} from './db'
import {state,roster} from './state'
import {book,cancel,release,notify,requireRule as check} from './booking'
/** The whole API without a server around it, so any Fetch runtime can run it. address tells clients apart for throttling. */
export function createApi(address:(c:Context)=>string){
const api=new Hono()
api.onError((e,c)=>{
 if(e instanceof RangeError||e instanceof z.ZodError)return c.json({error:e instanceof RangeError?e.message:explain(e)},400)
 console.error('Request failed',c.req.path.split('/').slice(0,3).join('/'),e.name);const clash=(e as any).code==='23505'
 return c.json({error:clash?'This clashes with something already saved. Refresh and try again.':'Something went wrong. Please try again.'},clash?409:500)
})
api.use('*',bodyLimit({maxSize:8192}))
const requests=new Map<string,number>()
let minute=0
api.use('*',async(c,next)=>{
 c.header('Cache-Control','no-store')
 if(c.req.method!=='GET'){
 if(c.req.header('X-Forge')!=='1')return c.json({error:'Invalid request'},403)
 const now=Math.floor(Date.now()/60000)
 if(now!==minute){minute=now;requests.clear()}
 const key=address(c)+(c.req.path.startsWith('/api/auth/')?'/auth':'')
 requests.set(key,(requests.get(key)||0)+1)
 if(requests.get(key)!>(key.endsWith('/auth')?60:240))return c.json({error:'Please wait a minute'},429)
 }
 await next()
})
api.get('/api/pass/:booking',async c=>{
 const user=await current(c)
 if(!user)return c.notFound()
 const [b]=await sql`select pass from bookings where account=${user.id} and id=${z.coerce.number().int().parse(c.req.param('booking'))} and status='Confirmed'`
 if(!b)return c.notFound()
 const qr=new QR(-1,1)
 qr.addData(runtime().origin+'/check-in/'+b.pass)
 qr.make()
 const size=qr.moduleCount+8
 const pixels=qr.modules.map((row:boolean[],y:number)=>row.map((p,x)=>p?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'').join('')).join('')
 return c.body('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+pixels+'"/></svg>',200,{'Content-Type':'image/svg+xml'})
})
api.get('/api/checkin/:pass',async c=>{
 const u=await current(c),pass=z.string().uuid().safeParse(c.req.param('pass'))
 if(!u||!['admin','trainer'].includes(u.role))return c.json({error:'Staff access only'},403)
 const [b]=pass.success?await sql`select b.status,a.name,s.starts,s.room,s.programme,s.cancelled from bookings b join accounts a on a.id=b.account join sessions s on s.id=b.session where b.pass=${pass.data} and s.space=${u.space} and (${u.role==='admin'} or s.coach=${u.coach})`:[]
 return b?c.json(b):c.json({error:'This pass is not valid for your classes'},404)
})
api.get('/api/health',async c=>{await sql`select 1`;return c.json({service:'forge'})})
api.get('/api/state',async c=>c.body(await state(await current(c)),200,{'Content-Type':'application/json; charset=UTF-8'}))
api.get('/api/roster',async c=>{
 const u=await current(c)
 if(!u||!['admin','trainer'].includes(u.role))return c.json({error:'Staff access only'},403)
 return c.body(await roster(u),200,{'Content-Type':'application/json; charset=UTF-8'})
})
api.post('/api/auth/:action',async c=>auth(c,await c.req.json()))
const num=z.number().int().nonnegative()
api.post('/api/:action',async c=>{
 const u=await current(c),b=await c.req.json(),action=c.req.param('action')
 if(action==='contact'){
 await sql`insert into enquiries(space,account,email,message) values(${u?.space||'studio'},${u?.id||null},${u?u.email:field('Email address',emailSchema,b.email)},${field('Message',z.string().trim().min(4).max(800),b.message)})`
 return c.json({ok:true})
 }
 if(!u)return c.json({error:'Sign in first'},401)
 const admin=u.role==='admin'
 let reply={}
 await sql.begin(async t=>{
 const id=admin&&b.account?num.parse(b.account):u.id
 const [,[a]]=await Promise.all([t`select pg_advisory_xact_lock(hashtext(${u.space}))`,t`select * from accounts where id=${id} and space=${u.space} for update`])
 check(a,'Account unavailable')
 const managed=await manage(t,u,a,action,b)
 if(managed){
 if(typeof managed==='object')reply=managed
 // Management writes share this transaction and its audit entry.
 }else if(action==='challenge'){
 check(a.role==='member'&&Number.isInteger(b.goal)&&Object.hasOwn((await catalogue(t,u.space)).settings.badges,b.goal),'Invalid challenge')
 await t`insert into challenges(account,goal) values(${id},${b.goal}) on conflict do nothing`
 }else if(action==='checkin'){
 const [entry]=await t`update bookings b set status='Attended' from sessions s where b.session=s.id and b.pass=${z.string().uuid().parse(b.pass)} and s.space=${u.space} and (${admin} or s.coach=${u.coach}) and not s.cancelled and s.starts between now()-interval '1 hour' and now()+interval '15 minutes' and b.status='Confirmed' returning b.id`
 check(entry,'Check the pass, assigned coach and check-in window')
 }else if(action==='profile'){
 await t`update accounts set name=${field('Name',z.string().trim().min(2).max(60),b.name)},goal=${field('30-day goal',z.coerce.number().int().min(1).max(90),b.goal)} where id=${id}`
 }else if(action==='plan'){
 check(a.role==='member','Member access only')
 const {settings,plans}=await catalogue(t,u.space);const p=plans.find(p=>p.id===num.parse(b.plan))
 check(p,'Plan unavailable')
 const months=p.id?z.union([z.literal(1),z.literal(3),z.literal(12)]).parse(b.months):1
 const [old]=await t`select * from memberships where account=${id} order by id desc limit 1`
 check(p.id||!old,'Trial limited to new members')
 check(!b.coupon||Object.hasOwn(settings.offers,b.coupon),'Invalid offer code')
 const amount=price(p.price,months,b.coupon?settings.offers[b.coupon]:0)
 await t`update memberships set status='cancelled' where account=${id} and status in ('active','frozen')`
 await t`insert into memberships(account,plan,cycles,ends,amount,allowance,private_limit,coupon) values(${id},${p.id},${months},now()+${p.id?planDays(months):7}::int*interval '1 day',${amount},${p.credits??-1},${p.pt},${b.coupon||null})`
 await t`insert into events(account,message) values(${id},${p.name+' activated · simulated ₹'+amount})`
 }else if(['freeze','resume','end'].includes(action)){
 const [m]=await t`update memberships set status=${action==='resume'?'active':action==='end'?'cancelled':'frozen'},frozen=case when ${action}::text='freeze' then now() end,paused=coalesce(paused,0)+case when ${action}::text='resume' then extract(epoch from now()-frozen) else 0 end,ends=ends+case when ${action}::text='resume' then now()-frozen else interval '0' end where account=${id} and (status=${action==='resume'?'frozen':'active'} or (${action}::text='end' and status='frozen')) and (ends>now() or status='frozen') returning id`
 check(m,'No eligible membership')
 if(action==='end')await release(t,id)
 await notify(t,id,'Membership '+(action==='resume'?'resumed':action==='end'?'ended':'frozen'))
 }else{
 const [s]=await t`select s.*,coalesce(s.duration,p.minutes) minutes,p.name from sessions s join programmes p on s.programme=p.id where s.id=${num.parse(b.id)} and space=${u.space} and not cancelled for update of s`
 check(s,'Class unavailable')
 if(action==='attend'){
 check((admin||u.coach===s.coach)&&+s.starts<=Date.now()+900000,'Check-in opens 15 minutes before class')
 const [r]=await t`update bookings set status=${z.enum(['Attended','No-show']).parse(b.status)} where id=${num.parse(b.booking)} and session=${s.id} and status in ('Confirmed','No-show','Attended') returning id`
 check(r,'Invalid registration')
 }else if(action==='rate'){
 await t`update bookings set rating=${num.min(1).max(5).parse(b.rating)} where session=${s.id} and account=${id} and status='Attended'`
 }else{
 check(+s.starts>Date.now(),'Class has started')
 if(action==='close'&&admin){
 await t`update sessions set cancelled=true where id=${s.id}`
 for(const r of await t`select account from bookings where session=${s.id} and status in ('Confirmed','Waitlisted')`)await cancel(t,s,r.account,{studio:true})
 }else{
 check(a.role==='member','Member access only')
 if(action==='cancel')await cancel(t,s,id)
 else{
 check(action==='book'&&+s.starts>Date.now()+s.cutoff*60000,'Booking window closed')
 if(b.from){
 const [prior]=await t`select s.*,coalesce(s.duration,p.minutes) minutes,p.name from sessions s join programmes p on p.id=s.programme where s.space=${u.space} and s.id=${num.parse(b.from)} and s.starts>now()+interval '2 hours' and s.programme=${s.programme} for update of s`
 check(prior&&prior.id!==s.id,'Reschedule at least two hours in advance')
 const [vacancy]=await t`select count(*)::int total from bookings where session=${s.id} and status in ('Confirmed','Attended','No-show')`
 check(vacancy.total<s.capacity,'This class is now full. Choose another time.')
 await cancel(t,prior,id)
 }
 const error=await book(t,id,s);check(!error,error||'')
 }
 }
 }
 }
 if(admin)await t`insert into audit(actor,action,subject,detail) values(${u.id},${action},${String(b.id??id)},${String(b.reason||b.kind||b.status||'').slice(0,600)+(action==='credit'?' '+b.delta:'')})`
 })
 return c.json({ok:true,...reply})
})
return api
}
