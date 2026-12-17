import type {Tx,sql} from './db'
export function requireRule(condition:unknown,message:string): asserts condition {
 if(!condition) throw new RangeError(message)
}
const format=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})
export const when=(d:Date|string)=>format.format(new Date(d))
export const notify=(t:Tx,account:number,message:string)=>t`insert into events(account,message) values(${account},${message})`
/** Tell admins, and the coach concerned when there is one. */
export const notifyStaff=(t:Tx,space:string,message:string,coach:number|null=null)=>t`insert into events(account,message) select id,${message} from accounts where space=${space} and enabled and (role='admin' or (role='trainer' and coach=${coach}))`
export async function entitlement(t:Tx|typeof sql,id:number,starts:Date){
 const [m]=await t`select m.*,nullif(coalesce(m.allowance,p.credits),-1) credits,coalesce(m.private_limit,p.pt) pt,p.name,c.period,
 (select coalesce(sum(delta),0)::int from ledger where membership=m.id and period=c.period) used,
 (select count(*)::int from requests where member_plan=m.id and status in ('Pending','Approved') and period=c.period) pt_used,
 (select count(*)::int from rewards where membership=m.id and period=c.period and kind='private') pt_bonus
 from memberships m join plans p on p.id=m.plan cross join lateral (select member_period(m,${starts}) period) c where account=${id} and status='active' and ends>${starts} and starts<=${starts} for update of m`
 if(!m)return
 return {...m,privateLeft:Math.max(0,m.pt+m.pt_bonus-m.pt_used),left:m.credits==null?null:m.credits+m.used} as Record<string,any>
}
export async function book(t:Tx,user:number,s:any,promoting=false){
 const ends=new Date(+s.starts+s.minutes*60000)
 // Independent reads go out together, which saves a round trip and CPU for each.
 const [m,[rule]]=await Promise.all([entitlement(t,user,s.starts),t`select a.enabled,c.settings->'programmes'->(${s.programme}::int::text) rule,
 (select status from bookings where account=${user} and session=${s.id}) old,
 exists(select 1 from requests where account=${user} and status in ('Pending','Approved') and kind='Private training' and starts<${ends} and ends>${s.starts}) private,
 exists(select 1 from bookings b join sessions x on x.id=b.session join programmes p on p.id=x.programme where b.account=${user} and b.status in ('Confirmed','Attended') and (x.starts,x.starts+coalesce(x.duration,p.minutes)*interval '1 minute') overlaps (${s.starts}::timestamptz,${ends}::timestamptz)) clash,
 (select count(*)::int from bookings where session=${s.id} and status in ('Confirmed','Attended','No-show')) taken
 from accounts a left join studio_config c on c.space=a.space where a.id=${user}`])
 const old=rule?.old
 if(old && !(promoting?['Waitlisted']:['Cancelled','Expired']).includes(old))return 'You are already registered for this class'
 if(!m)return 'An active membership covering this date is required'
 if(m.left!==null&&m.left<=0)return 'No class credits left in this cycle'
 if(!rule?.enabled||rule.rule?.archived||m.plan<(rule.rule?.minPlan||0))return 'This programme is unavailable for this account or plan'
 if(+s.starts-Date.now()>(s.horizon??60)*86400000)return 'Booking has not opened for this class yet'
 if(rule.private)return 'This overlaps your private training'
 if(rule.clash)return 'You already have a class at this time'
 const status=rule.taken<s.capacity?'Confirmed':'Waitlisted'
 await t`with b as (insert into bookings(account,session,membership,status) values(${user},${s.id},${m.id},${status}) on conflict(account,session) do update set status=excluded.status,membership=excluded.membership,created=clock_timestamp(),pass=gen_random_uuid() returning id,status),
 paid as (insert into ledger(membership,booking,delta,period) select ${m.id}::int,id,-1,${m.period}::int from b where status='Confirmed')
 insert into events(account,message) values(${user},${(promoting?'A place opened up. You are booked · ':status+' · ')+s.name+' · '+when(s.starts)})`
}
/** Returns true when the member took a seat. Otherwise the waitlist place ends and the member is told why. */
export async function promote(t:Tx,account:number,s:any){
 const reason=await book(t,account,s,true)
 if(!reason)return true
 await t`update bookings set status='Expired' where account=${account} and session=${s.id}`
 await notify(t,account,'Waitlist place ended · '+s.name+' · '+when(s.starts)+' · '+reason)
 return false
}
export async function cancel(t:Tx,s:any,user:number,{studio=false,refund=false}:{studio?:boolean,refund?:boolean}={}){
 const [b]=await t`with b as (update bookings set status='Cancelled' where session=${s.id} and account=${user} and status in ('Confirmed','Waitlisted') returning id)
 select b.id,l.membership,l.delta,l.period from b left join lateral (select * from ledger where booking=b.id order by id desc limit 1) l on true`
 requireRule(b,'Booking unavailable')
 const charged=b.delta===-1,returned=charged&&(studio||refund||+s.starts-Date.now()>=7200000)
 const refill=!studio&&+s.starts-Date.now()>(s.cutoff??5)*60000
 const [waiting]=await Promise.all([
 refill?t`select account from bookings where session=${s.id} and status='Waitlisted' order by created,id`:[],
 notify(t,user,(studio?'Class cancelled by the studio · ':'Cancelled · ')+s.name+' · '+when(s.starts)+(returned?' · credit returned':'')),
 returned?t`insert into ledger(membership,booking,delta,period) values(${b.membership},${b.id},1,${b.period})`:null])
 // A freed waitlist place changes nothing, so only fill seats that are really open.
 for(const w of waiting){
 const [{count}]=await t`select count(*)::int from bookings where session=${s.id} and status in ('Confirmed','Attended','No-show')`
 if(count>=s.capacity||await promote(t,w.account,s))break
 }
}
/** Cancel everything a member still has ahead of them and free the seats. */
export async function release(t:Tx,user:number,refund=false){
 const upcoming=await t`select s.*,coalesce(s.duration,p.minutes) minutes,p.name from bookings b join sessions s on s.id=b.session join programmes p on p.id=s.programme where b.account=${user} and b.status in ('Confirmed','Waitlisted') and s.starts>now() order by s.starts for update of s`
 for(const s of upcoming)await cancel(t,s,user,{refund})
 const visits=await t`update requests r set status='Cancelled' from accounts a where a.id=r.account and r.account=${user} and r.kind='Private training' and r.status in ('Pending','Approved') and r.starts>now() returning r.starts,r.coach,a.name,a.space`
 for(const r of visits){
 await notify(t,user,'Private training cancelled · '+when(r.starts))
 await notifyStaff(t,r.space,'Private training cancelled · '+r.name+' · '+when(r.starts),r.coach)
 }
}
