import {catalogue} from './catalog'
import {defaultPrefs} from '../../packages/shared/rules'
import {sql} from './db'
import {entitlement} from './booking'
import {balance} from './points'
// PostgreSQL writes the lists as JSON text and this file only joins the pieces. Parsing thousands of rows
// here would use far more than the 10 ms of CPU a Cloudflare Worker gets. The web app adds class, coach
// and member names, and reads each roster entry in the order id, account, session, status, rating, hidden.
// Its bytes go into the reply untouched, because decoding them to a string and back costs as much again.
// Empty fields are left out, since the CPU used grows with the size of the reply.
const list=(query:any)=>sql`(select coalesce(json_agg(x),'[]') from (${query}) x)::text`
const names=['sessions','history','events','people','enquiries','challenges','requests','blocks','audit','devices','ledger','sales','leaders','staff','referrals']
export async function state(user:any):Promise<Uint8Array<ArrayBuffer>>{
 const none=sql`'[]'::text`
 const space=user?.space||'studio',id=user?.id||0,admin=user?.role==='admin',trainer=user?.role==='trainer',coach=user?.coach??null
 const [{plans,coaches,programmes,settings},[lists],active,points]=await Promise.all([
 catalogue(sql,space),
 sql`select (select coalesce(json_agg(json_strip_nulls(to_json(y)) order by y.starts),'[]') from (select s.id,to_char(s.starts at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') starts,s.programme,s.coach,s.room,s.capacity,s.cancelled,s.series,s.cutoff,s.horizon,coalesce(s.duration,p.minutes) minutes,s.capacity-count(b.id) filter(where b.status in ('Confirmed','Attended','No-show'))::int spots,
 me.id booking,me.status,me.rating,me.note,case when me.status='Waitlisted' then count(b.id) filter(where b.status='Waitlisted' and (b.created,b.id)<=(me.created,me.id)) end position
 from sessions s join programmes p on p.id=s.programme join coaches c on c.id=s.coach
 left join bookings b on b.session=s.id left join bookings me on me.session=s.id and me.account=${id}
 where s.space=${space} and (s.starts>=current_date or me.id is not null or (${admin} and s.starts>=current_date-90) or (${trainer} and s.starts>=current_date-30))
 group by s.id,p.id,c.id,me.id) y)::text sessions,
 ${id?list(sql`select m.*,p.name,case when m.ends<now() and status='active' then 'expired' else status end display_status from memberships m join plans p on p.id=m.plan where account=${id} order by m.id desc`):none} history,
 ${id?list(sql`select * from events where account=${id} order by id desc limit 20`):none} events,
 ${admin?list(sql`select a.id,a.name,a.enabled,a.verified,a.password is null and a.email not like '%.invalid' pending,a.created,a.email,a.goal,m.ends,m.status,p.name plan,m.amount from accounts a left join memberships m on a.id=m.account and m.status in ('active','frozen') and (m.ends>now() or m.status='frozen') left join plans p on p.id=m.plan where a.space=${space} and a.role='member' order by a.name`):none} people,
 ${admin?list(sql`select * from enquiries where space=${space} order by id desc`):none} enquiries,
 ${id?list(sql`select c.goal,c.joined,count(b.id)::int progress from challenges c left join bookings b on b.account=c.account and b.status='Attended' and exists(select 1 from sessions s where s.id=b.session and s.starts>=c.joined) where c.account=${id} group by c.account,c.goal`):none} challenges,
 ${id?list(sql`select r.*,a.name from requests r join accounts a on a.id=r.account where a.space=${space} and (r.account=${id} or ${admin} or (r.kind='Private training' and r.coach=${coach})) order by r.created desc`):none} requests,
 ${admin||trainer?list(sql`select * from blocks where space=${space} and ends>now() and (${admin} or coach=${coach}) order by starts`):none} blocks,
 ${admin?list(sql`select l.*,a.name from audit l join accounts a on a.id=l.actor where a.space=${space} order by l.id desc limit 200`):none} audit,
 ${id?list(sql`select device,expires from tokens where account=${id} and kind='login' and expires>now() order by expires`):none} devices,
 ${id?list(sql`select l.* from ledger l join memberships m on m.id=l.membership where m.account=${id} order by l.id desc limit 50`):none} ledger,
 ${admin?list(sql`select m.id,m.account,m.starts,m.ends,m.amount,m.coupon,m.plan,m.status from memberships m join accounts a on a.id=m.account where a.space=${space} order by m.id desc`):none} sales,
 ${user?.preferences?.publicScore?list(sql`select a.name,count(b.id)::int classes from accounts a left join bookings b on a.id=b.account and b.status='Attended' where a.space=${space} and a.enabled and a.preferences->>'publicScore'='true' group by a.id order by classes desc limit 10`):none} leaders,
 ${admin?list(sql`select id,name,email,role,coach,enabled,password is null and email not like '%.invalid' pending from accounts where space=${space} and role<>'member' order by role,name`):none} staff,
 (select count(*)::int::text from referrals where referrer=${id}) referrals`.raw(),
 user?.role==='member'?entitlement(sql,id,new Date()):null,
 user?.role==='member'?balance(sql,id):0])
 if(trainer&&user.preferences?.avatar==null)user.preferences={...user.preferences,avatar:coaches.find(c=>c.id===coach)?.image??defaultPrefs.avatar}
 if(user)user.preferences={...defaultPrefs,...user.preferences}
 const small=JSON.stringify({settings,user:user||null,plans,coaches,programmes,active:active||null,points})
 return Buffer.concat([Buffer.from(small.slice(0,-1)),...(lists as unknown as Buffer[]).flatMap((json,i)=>[Buffer.from(',"'+names[i]+'":'),json]),Buffer.from('}')])
}
/** Every booking staff may see. It is the longest list, so it has a request and a CPU budget of its own. */
export async function roster(user:any):Promise<Uint8Array<ArrayBuffer>>{
 const admin=user.role==='admin'
 const [[json]]=await sql`select '{"roster":'||(select coalesce(json_agg(case when x.rating is null and not x.hidden then json_build_array(x.id,x.account,x.session,x.status) else json_build_array(x.id,x.account,x.session,x.status,x.rating,x.hidden) end order by x.created,x.id),'[]')
 from (select b.id,b.account,b.session,b.status,b.created,case when b.hidden and not ${admin} then null else b.rating end rating,b.hidden from bookings b join accounts a on a.id=b.account join sessions s on s.id=b.session
 where a.space=${user.space} and (${admin} or s.coach=${user.coach}) and s.starts>=current_date-case when ${admin} then 90 else 30 end and (${admin} or b.status!='Cancelled')) x)::text||',"names":'||
 (select coalesce(json_object_agg(id,name),'{}') from accounts where space=${user.space})::text||'}'`.raw() as unknown as Uint8Array<ArrayBuffer>[][]
 return json
}
