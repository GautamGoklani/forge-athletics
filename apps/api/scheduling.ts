import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {schedule,integer,date,rooms,text,field} from '../../packages/shared/rules'
import {catalogue} from './catalog'
import {requireRule as check,entitlement,promote,notify,notifyStaff,when} from './booking'
import type {Tx} from './db'
type R=Record<string,any>

async function available(t:Tx,space:string,coach:number|null,room:string|null,starts:Date,ends:Date,ignore=0,request=0){
 check(+starts>Date.now()&&+ends>+starts,'Select a valid future period')
 const [busy]=await t`select 1 from sessions s join programmes p on p.id=s.programme where space=${space} and s.id<>${ignore} and not cancelled and (s.coach=${coach} or s.room=${room}) and s.starts<${ends} and s.starts+coalesce(s.duration,p.minutes)*interval '1 minute'>${starts}`
 check(!busy,'A class already uses the coach or room during this time')
 const [blocked]=await t`select 1 from blocks where space=${space} and (coach=${coach} or room=${room}) and starts<${ends} and ends>${starts}`
 check(!blocked,'Coach or room blocked')
 const [reserved]=await t`select 1 from requests r join accounts a on a.id=r.account where a.space=${space} and r.id<>${request} and r.kind='Private training' and r.status in ('Pending','Approved') and r.coach=${coach} and r.starts<${ends} and r.ends>${starts}`
 check(!reserved,'Coach has a private appointment')
}

export async function scheduleAction(t:Tx,u:R,action:string,b:R){
 const {space}=u,admin=u.role==='admin'
 const {programmes,coaches,settings}=await catalogue(t,space)
 if(action==='request'){
 const kind=z.enum(['Availability','Change request','Private training']).parse(b.kind)
 const personal=kind==='Private training'
 check(personal?u.role==='member':u.role==='trainer','Wrong role')
 const coach=personal?integer.parse(b.coach):u.coach
 check(coaches.some(c=>c.id===coach&&!c.archived),'Invalid coach')
 const starts=new Date(date.parse(b.starts))
 const ends=new Date(+starts+(personal?60:field('Minutes',integer.min(15).max(720),b.minutes))*60000)
 check(+starts>Date.now(),'Select a future time')
 const session=kind==='Change request'?integer.parse(b.id):null
 if(session){
 const [s]=await t`select 1 from sessions where space=${space} and coach=${coach} and id=${session} and starts>now() and not cancelled`
 check(s,'Choose one of your upcoming classes')
 }
 let membership=null,period=null
 if(personal){
 const local=(d:Date)=>new Date(+d+19800000).toISOString().slice(11,16)
 check(local(starts)>=settings.opens&&local(ends)<=settings.closes&&local(ends)>local(starts),'Private training runs between '+settings.opens+' and '+settings.closes)
 await available(t,space,coach,null,starts,ends)
 const m=await entitlement(t,u.id,starts)
 check(m&&m.privateLeft>0,'No private credits available for this date')
 const [conflict]=await t`select 1 from bookings b join sessions s on s.id=b.session join programmes p on p.id=s.programme where b.account=${u.id} and status='Confirmed' and s.starts<${ends} and s.starts+coalesce(s.duration,p.minutes)*interval '1 minute'>${starts}
 union all select 1 from requests where account=${u.id} and kind='Private training' and status in ('Pending','Approved') and starts<${ends} and ends>${starts}`
 check(!conflict,'This time overlaps another reservation')
 membership=m.id;period=m.period
 }
 await t`insert into requests(account,kind,coach,session,starts,ends,message,member_plan,period) values(${u.id},${kind},${coach},${session},${starts},${ends},${field('Message',text,b.message||'')},${membership},${period})`
 await notifyStaff(t,space,kind+' request · '+u.name+' · '+when(starts),personal?coach:null)
 return
 }
 if(action==='respond'){
 const [r]=await t`select r.* from requests r join accounts a on a.id=r.account where a.space=${space} and r.id=${integer.parse(b.id)} for update of r`
 const status=z.enum(['Approved','Declined','Cancelled']).parse(b.status)
 const staff=r&&(admin||(r.kind==='Private training'&&u.role==='trainer'&&u.coach===r.coach))
 check(r&&((status==='Cancelled'&&(r.account===u.id||(staff&&r.kind==='Private training'&&r.status==='Approved'))&&['Pending','Approved'].includes(r.status)&&+r.starts>Date.now())||(status!=='Cancelled'&&r.status==='Pending'&&staff)),'Request unavailable')
 if(status==='Approved'){
 check(+r.starts>Date.now(),'Requested time has passed')
 if(r.kind==='Private training')await available(t,space,r.coach,null,r.starts,r.ends,0,r.id)
 if(r.kind==='Change request'){
 const [s]=await t`select * from sessions where id=${r.session} and space=${space} and coach=${r.coach}`
 check(s,'Class changed')
 await scheduleAction(t,u,'edit',{...s,starts:r.starts.toISOString()})
 }
 }
 await t`update requests set status=${status} where id=${r.id}`
 if(r.account===u.id)await notifyStaff(t,space,r.kind+' '+status.toLowerCase()+' · '+u.name+' · '+when(r.starts),r.kind==='Private training'?r.coach:null)
 else await notify(t,r.account,r.kind+' '+status.toLowerCase()+' · '+when(r.starts))
 return
 }
 check(admin,'Admin access only')
 if(action==='unblock'){
 await t`delete from blocks where space=${space} and id=${integer.parse(b.id)}`
 return
 }
 if(action==='block'){
 const starts=new Date(date.parse(b.starts)),ends=new Date(+starts+integer.min(15).max(1440).parse(b.minutes)*60000)
 const room=b.room?z.enum(rooms).parse(b.room):null
 const coach=room?null:integer.parse(b.coach)
 check(room||coaches.some(c=>c.id===coach),'Invalid coach')
 await available(t,space,coach,room,starts,ends)
 await t`insert into blocks(space,coach,room,starts,ends,reason) values(${space},${coach},${room},${starts},${ends},${text.parse(b.reason)})`
 return
 }
 const data=schedule.parse(b)
 const p=programmes.find(p=>p.id===data.programme)
 check(p&&!p.archived,'Choose an active programme')
 const coach=data.coach??p.coach
 check(coaches.some(c=>c.id===coach&&!c.archived),'Coach unavailable')
 const series=data.repeat>1?randomUUID():null
 const prior=action==='edit'?(await t`select * from sessions where space=${space} and id=${integer.parse(b.id)} and starts>now() and not cancelled for update`)[0]:null
 if(action==='edit')check(prior&&data.repeat===1&&prior.programme===p.id,'Select a single upcoming class')
 for(let i=0;i<data.repeat;i++){
 const starts=new Date(Date.parse(data.starts)+i*86400000*(data.interval==='Weekly'?7:1))
 const ends=new Date(+starts+p.minutes*60000)
 await available(t,space,coach,data.room,starts,ends,prior?.id)
 if(!prior){
 await t`insert into sessions(space,programme,coach,room,starts,capacity,duration,series,cutoff,horizon) values(${space},${p.id},${coach},${data.room},${starts},${data.capacity},${p.minutes},${series},${data.cutoff},${data.horizon})`
 continue
 }
 const confirmed=await t`select b.account,m.ends,member_period(m,${prior.starts})=member_period(m,${starts}) same from bookings b join memberships m on m.id=b.membership where session=${prior.id} and b.status in ('Confirmed','Attended','No-show')`
 check(confirmed.length<=data.capacity,'Capacity below current registrations')
 if(+prior.starts!==+starts||p.minutes!==prior.duration){
 for(const a of confirmed){
 check(a.ends>starts&&a.same,'Time change crosses a booked membership cycle')
 const [clash]=await t`select 1 from bookings b join sessions x on x.id=b.session join programmes p on p.id=x.programme where b.account=${a.account} and b.status='Confirmed' and x.id<>${prior.id} and x.starts<${ends} and x.starts+coalesce(x.duration,p.minutes)*interval '1 minute'>${starts}
 union all select 1 from requests where account=${a.account} and kind='Private training' and status in ('Pending','Approved') and starts<${ends} and ends>${starts}`
 check(!clash,'Change would double-book a member')
 }
 }
 await t`update sessions set coach=${coach},room=${data.room},starts=${starts},duration=${p.minutes},capacity=${data.capacity},cutoff=${data.cutoff},horizon=${data.horizon} where id=${prior.id}`
 await t`insert into events(account,message) select account,${'Class updated · '+p.name+' · now '+when(starts)+' · '+data.room} from bookings where session=${prior.id} and status in ('Confirmed','Waitlisted')`
 if(data.capacity>confirmed.length){
 let free=data.capacity-confirmed.length
 for(const w of await t`select account from bookings where session=${prior.id} and status='Waitlisted' order by created,id`){
 if(await promote(t,w.account,{...prior,...data,starts,minutes:p.minutes,name:p.name})&&!--free)break
 }
 }
 }
}
