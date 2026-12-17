import {z} from 'zod'
import type {Tx} from './db'
import {preferences,integer,text,field,rewardCosts} from '../../packages/shared/rules'
import {entitlement,release,notify,requireRule as check} from './booking'
import {configure,catalogue} from './catalog'
import {emailSchema,issue} from './auth'
import {balance} from './points'
import {scheduleAction} from './scheduling'
type R=Record<string,any>
const inviteMinutes=7*24*60
async function staffCoach(t:Tx,space:string,role:string,value:unknown,account=0){
 if(role!=='trainer')return null
 const coach=field('Coach profile',integer.nonnegative(),value)
 const {coaches}=await catalogue(t,space)
 check(coaches.some(c=>c.id===coach&&!c.archived),'Choose an active coach profile')
 const [taken]=await t`select 1 from accounts where space=${space} and role='trainer' and enabled and coach=${coach} and id<>${account}`
 check(!taken,'Another trainer already uses this coach profile')
 return coach
}
export async function manage(t:Tx,u:R,a:R,action:string,b:R):Promise<boolean|R>{
 if(['create','edit','block','unblock','request','respond'].includes(action)){
 await scheduleAction(t,u,action,b);return true
 }
 switch(action){
 case 'preferences':
 await t`update accounts set preferences=${t.json(preferences.parse(b))} where id=${u.id}`
 return true
 case 'seen':
 await t`update events set seen=true where account=${u.id}`
 return true
 case 'revoke':
 await t`delete from tokens where account=${u.id} and device=${z.string().uuid().parse(b.device)} and kind='login'`
 return true
 case 'note':
 await t`update bookings set note=${field('Note',text,b.note)} where account=${u.id} and session=${integer.parse(b.id)} and status='Attended'`
 return true
 case 'referral':{
 const [ref]=await t`select id from accounts where space=${u.space} and role='member' and id<>${u.id} and upper(left(referral::text,8))=${field('Referral code',z.string().trim().min(8),b.code).slice(0,8).toUpperCase()}`
 check(ref&&u.role==='member','This referral code was not found')
 const [swap]=await t`select 1 from referrals where invited=${ref.id} and referrer=${u.id}`
 check(!swap,'You already invited this member')
 const [r]=await t`insert into referrals values(${u.id},${ref.id}) on conflict do nothing returning invited`
 check(r,'You have already used a referral code')
 await t`insert into rewards(account,points,kind) values(${u.id},50,'Referral bonus')`
 await notify(t,u.id,'Referral code accepted · 50 points')
 await t`insert into events(account,message) values(${ref.id},'Your referral was used · 50 points')`
 return true
 }
 case 'redeem':{
 const kind=z.enum(['class','private']).parse(b.kind),cost=rewardCosts[kind]
 const m=u.role==='member'?await entitlement(t,u.id,new Date()):null
 check(m&&m.plan>0,'An active paid membership is required')
 check(kind==='private'||m.left!==null,'Your plan already has unlimited classes')
 check(await balance(t,u.id)>=cost,'You need '+cost+' points for this reward')
 await t`insert into rewards(account,points,kind,membership,period) values(${u.id},${-cost},${kind},${m.id},${m.period})`
 if(kind==='class')await t`insert into ledger(membership,period,delta,reason) values(${m.id},${m.period},1,'Reward points')`
 await notify(t,u.id,cost+' points used · 1 '+(kind==='class'?'class credit':'private session')+' added to this cycle')
 return true
 }
 }
 if(!['configure','credit','access','notify','resolve','moderate','invite','staff','reply'].includes(action))return false
 check(u.role==='admin','Admin access only')
 const space=u.space
 if(action==='configure')await configure(t,space,b)
 if(action==='credit'){
 const m=await entitlement(t,a.id,new Date())
 const delta=field('Credit adjustment',integer.min(-100).max(100),b.delta)
 const reason=field('Reason',text.min(3),b.reason)
 check(m&&m.left!=null&&delta&&m.left+delta>=0,'Check active plan and available balance')
 await t`insert into ledger(membership,period,delta,reason) values(${m.id},${m.period},${delta},${reason})`
 await t`insert into events(account,message) values(${a.id},${'Credits '+(delta>0?'+':'')+delta+' · '+reason})`
 }
 if(action==='access'){
 check(a.role==='member','Member access only')
 await t`update accounts set enabled=${z.boolean().parse(b.enabled)} where id=${a.id}`
 if(!b.enabled){
 await t`delete from tokens where account=${a.id}`
 await release(t,a.id,true)
 }
 }
 if(action==='invite'){
 let id=a.id
 if(b.account)check(!a.password&&!a.email.endsWith('.invalid'),'This account already has a password')
 else{
 const role=z.enum(['member','trainer','admin']).parse(b.role)
 const name=field('Name',z.string().trim().min(2).max(60),b.name),email=field('Email address',emailSchema,b.email)
 const coach=await staffCoach(t,space,role,b.coach)
 const [added]=await t`insert into accounts(space,name,email,role,coach) values(${space},${name},${email},${role},${coach}) on conflict(space,email) do nothing returning id`
 check(added,'This email already has an account')
 id=added.id
 }
 // Demo accounts can never sign in by email, so a link would lead nowhere.
 if(space!=='studio')return {demo:true}
 await t`delete from tokens where account=${id} and kind='reset'`
 return {code:await issue(t,id,'reset',inviteMinutes)}
 }
 if(action==='staff'){
 const role=z.enum(['member','trainer','admin']).parse(b.role)
 check(a.id!==u.id,'You cannot change your own access')
 check(a.role!=='member'||space!=='studio'||a.verified,'This person must verify their email first')
 const coach=await staffCoach(t,space,role,b.coach,a.id)
 if(a.role==='member'&&role!=='member'){
 await release(t,a.id,true)
 await t`update memberships set status='cancelled' where account=${a.id} and status in ('active','frozen')`
 }
 await t`update accounts set role=${role},coach=${coach} where id=${a.id}`
 await t`delete from tokens where account=${a.id} and kind='login'`
 await notify(t,a.id,'Your access is now '+role)
 }
 if(action==='reply'){
 const message=field('Reply',text.min(2),b.reply)
 const [e]=await t`update enquiries set reply=${message},replied=now(),resolved=true where space=${space} and id=${integer.parse(b.id)} returning account,message`
 check(e,'Enquiry unavailable')
 if(e.account)await notify(t,e.account,'Studio reply to “'+e.message.slice(0,60)+(e.message.length>60?'…':'')+'” · '+message)
 }
 if(action==='notify')await t`insert into events(account,message) select id,${field('Message',text.min(3),b.message)} from accounts where space=${space} and role='member' and (${!b.account} or id=${a.id})`
 if(action==='resolve')await t`update enquiries set resolved=not resolved where space=${space} and id=${integer.parse(b.id)}`
 if(action==='moderate')await t`update bookings b set hidden=not hidden from sessions s where s.id=b.session and s.space=${space} and b.id=${integer.parse(b.id)}`
 return true
}
