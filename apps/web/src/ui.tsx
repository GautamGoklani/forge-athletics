import React,{useState,useEffect,useRef,createContext,useContext} from 'react'
import {createPortal} from 'react-dom'
import {ArrowUpRight,Check,ChevronDown,X,ChevronLeft,ChevronRight,Sun,Moon,Copy} from 'lucide-react'
import {Link} from 'react-router-dom'
import {QueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'
export type Row=Record<string,any>
type Studio={notices:string[],settings:Row,requests:Row[],blocks:Row[],audit:Row[],devices:Row[],ledger:Row[],sales:Row[],staff:Row[],points:number,leaders:Row[],referrals:number,challenges:Row[],sessions:Row[],programmes:Row[],coaches:Row[],plans:Row[],history:Row[],people:Row[],events:Row[],roster:Row[],enquiries:Row[],active?:Row,user?:Row}
export const Context=createContext({} as Studio)
export const useStudio=()=>useContext(Context)
export const client=new QueryClient()
export async function load():Promise<Studio>{
 const r=await fetch('/api/state')
 if(!r.ok)throw Error('Offline')
 const s=await r.json(),programmes=new Map<number,Row>(s.programmes.map((p:Row)=>[p.id,p])),coaches=new Map<number,Row>(s.coaches.map((c:Row)=>[c.id,c]))
 for(const x of s.sessions){
 const p=programmes.get(x.programme)
 Object.assign(x,{name:p?.name,intensity:p?.intensity,level:p?.level,image:p?.image,minPlan:p?.minPlan,archived:p?.archived,trainer:coaches.get(x.coach)?.name})
 }
 s.roster=[]
 if(s.user&&s.user.role!=='member'){
 const b=await fetch('/api/roster')
 if(!b.ok)throw Error('Offline')
 const {roster,names}=await b.json()
 s.roster=roster.map(([id,account,session,status,rating,hidden]:any[])=>({id,account,session,status,rating,hidden,name:names[account]}))
 }
 const now=Date.now(),prefs=s.user?.preferences
 s.notices=[]
 if(s.active&&prefs?.expiry&&Date.parse(s.active.ends)-now<604800000)s.notices.push('Your membership expires within 7 days.')
 if(prefs?.reminders)for(const x of s.sessions)if(x.status==='Confirmed'&&!x.cancelled&&Date.parse(x.starts)>now&&Date.parse(x.starts)<now+86400000)s.notices.push('Coming up · '+x.name+' · '+fmt(x.starts)+', '+time(x.starts)+' · '+x.room)
 return s
}
let busy=false
/** Keep messages above any open pop-up: the newest popover sits on top of the page's top layer. */
export function raise(){
 const el=document.getElementById('toasts')
 try{if(el?.matches(':popover-open'))el.hidePopover();el?.showPopover()}catch{}
}
const say=(kind:'success'|'error',msg:string)=>{raise();toast[kind](msg)}
/** Resolves to the server's answer, or false when nothing was saved. */
export async function save(path:string,data:Row={},msg='Saved'):Promise<Row|false>{
 if(busy)return false
 busy=true
 document.body.classList.add('busy')
 try{
 const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Forge':'1'},body:JSON.stringify(data)})
 const body=await r.json().catch(()=>({error:'The studio is offline. Please try again.'}))
 if(!r.ok)throw Error(body.error)
 await client.cancelQueries()
 client.setQueryData(['studio'],await load())
 if(msg)say('success',msg)
 return body
 }catch(e){say('error',e instanceof TypeError?'The studio is offline. Please try again.':(e as Error).message);return false}finally{busy=false;document.body.classList.remove('busy')}
}
export async function copy(text:string){
 try{await navigator.clipboard.writeText(text);say('success','Copied')}catch{say('error','Copy is blocked here. Select the text instead.')}
}
export const plural=(n:number,one:string,many=one+(/(s|x|ch|sh)$/.test(one)?'es':'s'))=>n+' '+(n===1?one:many)
export const photo=(i:number|string)=>'/images/'+(i==='run'?'run':'club'+i)+'.webp'
export const slug=(s:string)=>s.toLowerCase().replace(/[^a-z]+/g,'-')
export const day=(d:string|number=Date.now())=>new Date(+new Date(d)+19800000).toISOString().slice(0,10)
export const shift=(d:string,n:number)=>day(Date.parse(d)+n*86400000)
const formats=new Map<string,Intl.DateTimeFormat>()
/** Building a formatter is slow and the lists format thousands of dates, so each one is kept. */
export const fmt=(d:string,opts:Intl.DateTimeFormatOptions={day:'numeric',month:'short',weekday:'short'})=>{
 const key=JSON.stringify(opts)
 let f=formats.get(key)
 if(!f)formats.set(key,f=new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'Asia/Kolkata'}))
 return f.format(new Date(d))
}
export const time=(d:string)=>fmt(d,{hour:'2-digit',minute:'2-digit'})
export const money=(n:number)=>'₹'+n.toLocaleString('en-IN')
/** main marks the page's own heading. Sections on the page use the default. */
export function Title({tag,main,children}:Row){const H=main?'h1':'h2';return <><div className="tag">{tag}</div><H className="title">{children}<em>.</em></H></>}
const dark=()=>document.documentElement.classList.contains('night')
export function useDark(){
 const [on,set]=useState(dark)
 useEffect(()=>{const change=()=>set(dark());addEventListener('forge-theme',change);return()=>removeEventListener('forge-theme',change)},[])
 return on
}
export function Theme({className='',label=false}:{className?:string,label?:boolean}){
 const on=useDark()
 return <button type="button" className={className} aria-label={on?'Use light theme':'Use dark theme'} onClick={()=>{document.documentElement.classList.toggle('night',!on);localStorage.setItem('club-theme',on?'light':'dark');dispatchEvent(new Event('forge-theme'))}}>{on?<Sun size={19}/>:<Moon size={19}/>}{label&&(on?'Light theme':'Dark theme')}</button>
}
export function CopyLine({text,label}:{text:string,label:string}){return <div className="copyLine"><input readOnly aria-label={label} value={text} onFocus={e=>e.target.select()}/><button type="button" className="outline" onClick={()=>copy(text)}><Copy size={15}/> Copy</button></div>}
export function Confirm({title,label,run,children,danger=false,yes='Confirm',className='outline'}:Row){
 const [open,set]=useState(false)
 return <><button className={className+(danger?' danger':'')} type="button" onClick={()=>set(true)}>{label}</button>{open&&<Modal title={title} close={()=>set(false)}>{children&&<p>{children}</p>}<div className="row"><button type="button" className={'btn'+(danger?' danger':'')} onClick={async()=>{if(await run())set(false)}}>{yes}</button><button type="button" className="outline" onClick={()=>set(false)}>Go back</button></div></Modal>}</>
}
export function Go({to,children,ghost}:Row){return <Link className={'btn '+(ghost?'ghost':'')} to={to}>{children}<ArrowUpRight size={18}/></Link>}
export function Toggle({label,on,change}:Row){return <button type="button" className="toggle" aria-pressed={on} onClick={()=>change(!on)}><i>{on&&<Check size={14}/>}</i>{label}</button>}
export function Modal({title,close,children}:Row){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();if(document.querySelector('[data-sonner-toast]'))raise();return()=>el.close()},[])
 return createPortal(<dialog aria-label={title} ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><div className="sheet"><div className="sheetHead"><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={close}><X/></button></div><div className="sheetBody stack">{children}</div></div></dialog>,document.body)
}
export function Pick({label,value,change,options}:{label:string,value:string,change:(s:string)=>void,options:string[]}){
 const [open,set]=useState(false),root=useRef<HTMLDivElement>(null),btn=useRef<HTMLButtonElement>(null)
 function focus(i:number){root.current?.querySelectorAll<HTMLButtonElement>('[role=option]')[(i+options.length)%options.length]?.focus()}
 useEffect(()=>{if(open)focus(Math.max(0,options.indexOf(value)))},[open])
 return <div className="pick" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))set(false)}} onKeyDown={e=>{
 if(['ArrowDown','ArrowUp','Home','End','Escape'].includes(e.key)){
 e.preventDefault();e.stopPropagation()
 if(e.key==='Escape'){set(false);btn.current?.focus()}
 else if(!open)set(true)
 else focus(e.key==='Home'?0:e.key==='End'?options.length-1:Number((e.target as HTMLElement).dataset.i)+(e.key==='ArrowDown'?1:-1))
 }}}>
 <button type="button" ref={btn} aria-expanded={open} aria-haspopup="listbox" onClick={()=>set(!open)}><span><small>{label}</small>{value}</span><ChevronDown size={16}/></button>
 {open&&<div className="options" role="listbox" aria-label={label}>{options.map((o,i)=><button type="button" tabIndex={-1} role="option" data-i={i} key={o} aria-selected={o===value} onClick={()=>{change(o);set(false);btn.current?.focus()}}>{o}{o===value&&<Check size={16}/>}</button>)}</div>}</div>
}
export function Calendar({value,change,close}:Row){
 const [month,set]=useState<string>(value.slice(0,7)+'-01')
 const [cursor,move]=useState<string>(value)
 const calendar=useRef<HTMLDivElement>(null)
 useEffect(()=>{calendar.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()},[cursor])
 function navigate(d:string){set(d.slice(0,7)+'-01');move(d)}
 const start=shift(month,-((new Date(month).getUTCDay()+6)%7))
 return <Modal title="Choose date" close={close}><div className="line"><button className="icon" aria-label="Previous month" onClick={()=>navigate(shift(month,-1))}><ChevronLeft/></button>{fmt(month,{month:'long',year:'numeric'})}<button className="icon" aria-label="Next month" onClick={()=>navigate(shift(month,32).slice(0,7)+'-01')}><ChevronRight/></button></div>
 <div className="dates" ref={calendar} onKeyDown={e=>{
 const offsets:Record<string,number>={ArrowDown:7,ArrowUp:-7,ArrowLeft:-1,ArrowRight:1}
 if(offsets[e.key]){e.preventDefault();navigate(shift(cursor,offsets[e.key]))}
 }}>{'MTWTFSS'.split('').map((l,i)=><small key={i}>{l}</small>)}{Array.from({length:42},(_,i)=>{const d=shift(start,i);return <button tabIndex={d===cursor?0:-1} aria-label={fmt(d,{day:'numeric',month:'long',year:'numeric'})} aria-current={d===day()?'date':undefined} key={d} aria-pressed={value===d} className={d.slice(0,7)!==month.slice(0,7)?'dim':''} onClick={()=>{change(d);close()}}>{Number(d.slice(-2))}</button>})}</div><button className="outline" onClick={()=>{change(day());close()}}>Today</button></Modal>
}
export function download(name:string,content:string){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:name.endsWith('ics')?'text/calendar':name.endsWith('csv')?'text/csv':'text/plain'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
