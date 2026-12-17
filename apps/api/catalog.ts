import type {Tx,sql} from './db'
import {z} from 'zod'
import {programmeSchema,trainerSchema,planSchema,integer,title,text,clock} from '../../packages/shared/rules'
import {requireRule as check} from './booking'
type R=Record<string,any>
export const defaults:R={programmes:{},coaches:{},plans:{},offers:{FORGE10:10},badges:{3:'First three',10:'Double digits',20:'Twenty strong'},opens:'05:30',closes:'21:00',address:'12th Main Road, Indiranagar, Bengaluru',announcement:''}
export async function catalogue(t:Tx|typeof sql,space:string){
 const [c]=await t`select (select settings from studio_config where space=${space}) settings,
 (select json_agg(p order by p.id) from programmes p where owner_space is null or owner_space=${space}) programmes,
 (select json_agg(c order by c.id) from coaches c where owner_space is null or owner_space=${space}) coaches,
 (select json_agg(p order by p.id) from plans p) plans`
 const settings:R=structuredClone({...defaults,...c.settings})
 settings.hours='Daily · '+settings.opens+' – '+settings.closes+' IST'
 const programmes:R[]=c.programmes.map((p:R)=>({...p,image:p.id,capacity:12,minPlan:0,level:'All levels',...settings.programmes[p.id]}))
 const coaches:R[]=c.coaches.map((p:R)=>({...p,image:8+p.id,experience:p.id<6?6+p.id:null,...settings.coaches[p.id]}))
 const plans:R[]=c.plans.map((p:R)=>({...p,...settings.plans[p.id]}))
 return {settings,programmes,coaches,plans}
}
export async function configure(t:Tx,space:string,b:R){
 const {settings,programmes,coaches,plans}=await catalogue(t,space)
 const id=b.id==null?null:integer.nonnegative().parse(b.id)
 const data=b.data
 if(b.kind==='programmes'||b.kind==='coaches'){
 const isClass=b.kind==='programmes'
 const list=isClass?programmes:coaches
 const x=isClass?programmeSchema.parse(data):trainerSchema.parse(data)
 const slug=(s:string)=>s.toLowerCase().replace(/[^a-z]+/g,'-')
 check(/[a-z]/i.test(x.name)&&!list.some(p=>p.id!==id&&slug(p.name)===slug(x.name)),'Choose a unique name')
 if('coach' in x)check(coaches.some(c=>c.id===x.coach&&!c.archived),'Coach unavailable')
 if(x.archived&&id!==null&&isClass){
 const [reserved]=await t`select 1 from sessions s join bookings b on b.session=s.id join accounts a on a.id=b.account where s.space=${space} and s.programme=${id} and s.starts>now() and b.status in ('Confirmed','Waitlisted') and a.email not like '%@sample.invalid'`
 check(!reserved,'Cancel upcoming member reservations first')
 }
 if(x.archived&&id!==null&&!isClass)check(!programmes.some(p=>!p.archived&&p.coach===id),'Reassign active programmes first')
 let key=id
 if(id===null){
 const [added]='coach' in x?await t`insert into programmes(id,name,minutes,intensity,gear,description,coach,owner_space) values(nextval('programme_ids'),${x.name},${x.minutes},${x.intensity},${x.gear},${x.description},${x.coach},${space}) returning id`:await t`insert into coaches(id,name,bio,owner_space) values(nextval('coach_ids'),${x.name},${x.bio},${space}) returning id`
 key=added.id
 }else check(list.some(p=>p.id===id),'Unknown record')
 settings[b.kind][String(key)]=x
 }else if(b.kind==='plans'){
 check(id&&plans.some(p=>p.id===id),'Invalid plan')
 const p=planSchema.parse(data);settings.plans[id]={...p,credits:p.credits||null}
 }else if(b.kind==='offers'){
 const code=z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/).parse(data.code)
 if(b.remove)delete settings.offers[code]
 else settings.offers[code]=integer.min(1).max(90).parse(data.discount)
 }else if(b.kind==='badges'){
 const goal=integer.min(1).max(365).parse(data.goal)
 if(b.remove)delete settings.badges[goal]
 else settings.badges[goal]=title.parse(data.title)
 }else if(b.kind==='studio'){
 const x=z.object({opens:clock,closes:clock,address:text.min(4),announcement:text}).parse(data)
 check(x.opens<x.closes,'Closing time must be after opening time')
 Object.assign(settings,x)
 }else throw new RangeError('Invalid category')
 await t`insert into studio_config values(${space},${t.json(settings)}) on conflict(space) do update set settings=excluded.settings`
}
