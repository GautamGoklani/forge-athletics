import React,{useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {ChevronLeft,ChevronRight,CalendarDays,ArrowUpRight,Check,QrCode} from 'lucide-react'
import {useStudio,Row,day,shift,fmt,time,Modal,Pick,Toggle,Calendar,Title,Go,download,photo,save,plural} from './ui'
export function exportEvent(s:Row){
 const iso=(n:number)=>new Date(n).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const t=Date.parse(s.starts)
 download('forge.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FORGE//Studio//EN','BEGIN:VEVENT','UID:forge-'+s.id+'@studio.invalid','DTSTAMP:'+iso(Date.now()),'DTSTART:'+iso(t),'DTEND:'+iso(t+s.minutes*60000),'SUMMARY:'+s.name,'LOCATION:FORGE Athletics - '+s.room,'END:VEVENT','END:VCALENDAR',''].join('\r\n'))
}
const booked=(r:Row)=>['Confirmed','Waitlisted'].includes(r.status)
function Cancel({s,close}:{s:Row,close:()=>void}){
 const [ask,set]=useState(false),late=!s.position&&Date.parse(s.starts)-Date.now()<7200000
 if(!ask)return <button className="outline danger" onClick={()=>set(true)}>{s.position?'Leave waitlist':'Cancel reservation'}</button>
 return <div className="panel stack"><p className={late?'error':''}>{s.position?'You will lose your place in the queue.':late?'Class starts in less than 2 hours, so your credit will not be returned.':'Your place will be offered to the next person, and any credit is returned.'}</p><div className="row"><button className="btn danger" onClick={async()=>{if(await save('cancel',{id:s.id},s.position?'You left the waitlist':'Reservation cancelled'))close()}}>{s.position?'Yes, leave':'Yes, cancel'}</button><button className="outline" onClick={()=>set(false)}>Keep it</button></div></div>
}
function Summary({s}:{s:Row}){
 return <dl className="summary"><div><dt>Class</dt><dd>{s.name}</dd></div><div><dt>When</dt><dd>{fmt(s.starts,{weekday:'long',day:'numeric',month:'long'})}<br/>{time(s.starts)} – {time(new Date(Date.parse(s.starts)+s.minutes*60000).toISOString())} IST</dd></div><div><dt>Coach</dt><dd>{s.trainer}</dd></div><div><dt>Where</dt><dd>{s.room}, Indiranagar</dd></div>{booked(s)&&<div><dt>Reference</dt><dd>FA-{s.booking}</dd></div>}</dl>
}
function Pass({s}:{s:Row}){
 const [open,set]=useState(false)
 return <div className="panel stack pass-box"><button type="button" className="line" aria-expanded={open} onClick={()=>set(!open)}><span className="row"><QrCode size={20}/><b>Check-in pass</b></span>{open?'Hide':'Show'}</button>{open&&<><img className="qr" alt="Check-in QR pass" src={'/api/pass/'+s.booking}/><p>Show this to your coach when you arrive. There is nothing to scan or fill in yourself.</p></>}</div>
}
function Blocked({s}:{s:Row}){
 const {user,active,history,plans}=useStudio(),here='/schedule?session='+s.id,frozen=history[0]?.status==='frozen'
 if(!user)return <><p>Sign in or start a free trial to book this class.</p><Go to={'/login?next='+encodeURIComponent(here)}>Sign in to book</Go><Go ghost to={'/signup?next='+encodeURIComponent(here)}>Start a free trial</Go></>
 if(user.role!=='member')return <Go to="/dashboard">Open staff dashboard</Go>
 if(frozen)return <><p>Your membership is frozen. Resume it to book classes.</p><Go to="/dashboard">Go to my membership</Go></>
 return <><p>{!active?'You need a membership to book this class.':active.plan<s.minPlan?'This class is included from the '+plans[s.minPlan]?.name+' plan.':'Your plan ends on '+fmt(active.ends)+', before this class.'}</p><Go to={'/memberships?then='+encodeURIComponent(here)}>{active?'See plans':'Choose a membership'}</Go></>
}
export function Sessions({rows,empty='No classes match these filters.',grouped=false}:{rows:Row[],empty?:string,grouped?:boolean}){
 const {user,active,sessions}=useStudio(),[params,search]=useSearchParams(),linked=Number(params.get('session'))||undefined
 const [selected,set]=useState<number|undefined>(linked)
 useEffect(()=>{if(linked)set(linked)},[linked])
 const s=sessions.find(r=>r.id===selected&&!r.cancelled&&!r.archived&&Date.parse(r.starts)>Date.now())
 const [move,pick]=useState(''),[fresh,celebrate]=useState(false)
 const choices=s?sessions.filter(x=>x.programme===s.programme&&x.id!==s.id&&!x.cancelled&&!booked(x)&&x.spots&&Date.parse(x.starts)>Date.now()+x.cutoff*60000):[]
 const label=(x:Row)=>fmt(x.starts)+' · '+time(x.starts)
 const close=()=>{set(undefined);pick('');celebrate(false);if(linked)search(p=>{p.delete('session');return p},{replace:true})}
 const ready=user?.role==='member'&&active&&active.plan>=(s?.minPlan||0)&&s&&Date.parse(active.ends)>Date.parse(s.starts)
 return <>{!rows.length&&<p className="panel">{empty}</p>}
 {rows.map((r,i)=><React.Fragment key={r.id}>{grouped&&(!i||day(rows[i-1].starts)!==day(r.starts))&&<h3 className="dayHead">{day(r.starts)===day()?'Today · ':day(r.starts)===shift(day(),1)?'Tomorrow · ':''}{fmt(r.starts,{weekday:'long',day:'numeric',month:'long'})}</h3>}<div className="session">
 <div><b>{time(r.starts)} – {time(new Date(Date.parse(r.starts)+60000*r.minutes).toISOString())}</b>{!grouped&&<small>{fmt(r.starts)}</small>}</div>
 <div><strong>{r.name}</strong><small>{r.minutes} min · {r.intensity} intensity</small></div>
 <div>{r.trainer}<small>{r.room}{active&&r.minPlan>active.plan?' · Upgrade needed':''}</small></div>
 <span className={r.spots?'green':'full'}>{r.spots?plural(r.spots,'spot')+' left':'Full'}</span>
 <button className="outline" onClick={()=>set(r.id)}>{booked(r)?(r.position?'Waitlist · no. '+r.position:'Booked'):r.spots?'Book class':'Join waitlist'} <ArrowUpRight size={16}/></button>
 </div></React.Fragment>)}
 {s&&<Modal key={s.id} close={close} title={booked(s)?(fresh?(s.position?'You’re on the waitlist':'You’re booked'):'Your booking'):s.spots?'Book this class':'Join the waitlist'}>
 {booked(s)&&fresh?<div className="success"><i><Check/></i><p>{s.position?'You’re number '+s.position+' in the queue. If a place opens, we’ll book you in and send a notification.':'Your place is saved. Arrive 10 minutes early, and bring indoor shoes and water.'}</p></div>:!booked(s)&&<img className="strip" src={photo(s.image)} alt=""/>}
 <Summary s={s}/>
 {booked(s)?<>{!fresh&&s.position&&<p>You’re number {s.position} in the queue.</p>}{fresh&&<div className="row"><button className="btn" onClick={close}>Done</button><Link className="outline" to="/dashboard" onClick={close}>See my bookings</Link></div>}{!s.position&&<><Pass s={s}/><div className="row"><button className="outline" onClick={()=>exportEvent(s)}>Add to calendar</button><button className="outline" onClick={()=>download('booking-'+s.booking+'.txt',['FORGE Athletics',s.name,fmt(s.starts),time(s.starts),s.room,s.trainer,'FA-'+s.booking,s.status].join('\n'))}>Download receipt</button></div>
 {!fresh&&Date.parse(s.starts)>Date.now()+7200000&&choices.length>0&&<><Pick label="Move to another time" options={choices.map(label)} value={move||'Choose a time'} change={pick}/>{move&&<button className="btn" onClick={async()=>{const id=choices.find(x=>label(x)===move)?.id;if(id&&await save('book',{from:s.id,id},'Reservation moved')){pick('');set(id)}}}>Move my booking</button>}</>}</>}{!fresh&&<Cancel s={s} close={close}/>}</>:ready?<>
 <p>{s.spots?(active.left==null?active.name+' plan · unlimited classes.':'Uses 1 class credit. You have '+active.left+' left in this cycle.'):'This class is full. Join the waitlist and we’ll book you in automatically if a place opens. No credit is used until then.'}</p>
 <button className="btn" onClick={async()=>{if(await save('book',{id:s.id},''))celebrate(true)}}>{s.spots?'Confirm booking':'Join waitlist'}</button></>:<Blocked s={s}/>}
 <small className="hint">Cancel at least 2 hours before class to get your credit back.</small></Modal>}</>
}
export function Schedule({preview=false}:{preview?:boolean}){
 const {sessions,programmes,coaches,active}=useStudio(),linked=Number(new URLSearchParams(location.search).get('session'))
 const open=(r:Row)=>!r.cancelled&&!r.archived&&Date.parse(r.starts)>Date.now()
 // After the last class of the day, start from the next day that has one.
 const [date,set]=useState(()=>day((sessions.find(x=>x.id===linked)||sessions.find(open))?.starts||Date.now())),[calendar,show]=useState(false),[week,weekly]=useState(!preview&&innerWidth>720),[only,toggle]=useState(false)
 const [filters,filter]=useState<string[]>([])
 const start=shift(date,-((new Date(date).getUTCDay()+6)%7))
 const days=Array.from({length:7},(_,i)=>shift(start,i))
 const listed=programmes.filter(p=>!p.archived),lengths=[...new Set(sessions.filter(open).map(s=>s.minutes as number))].sort((a,b)=>a-b)
 const items=[['Programme',...listed.map(p=>p.name)],['Coach',...coaches.filter(c=>!c.archived).map(c=>c.name)],['Time','Morning','Afternoon','Evening'],['Duration',...lengths.map(n=>n+' min')],['Intensity',...new Set(listed.map(p=>p.intensity))],['Difficulty',...new Set(listed.map(p=>p.level))]]
 const filtered=only||filters.some(f=>f&&f!=='All')
 const rows=sessions.filter(r=>{
 const h=Number(time(r.starts).slice(0,2))
 return open(r)&&(week?days.includes(day(r.starts)):day(r.starts)===date)&&(!only||r.spots)&&[r.name,r.trainer,h<12?'Morning':h<17?'Afternoon':'Evening',r.minutes+' min',r.intensity,r.level].every((v,i)=>!filters[i]||filters[i]==='All'||filters[i]===v)
 })
 const clear=()=>{filter([]);toggle(false)}
 return <section className="wrap"><Title main={!preview} tag="Indiranagar · IST">{preview?'On the floor':'Class schedule'}</Title>
 {!preview&&<div className="filters">{items.map(([label,...options],i)=><Pick key={label} label={label} options={['All',...options]} value={filters[i]||'All'} change={v=>{const a=filters.slice();a[i]=v;filter(a)}}/>)}</div>}
 <div className="line toolbar"><div className="row"><button aria-label="Previous week" className="icon" disabled={days[0]<=day()} onClick={()=>set(shift(date,-7)<day()?day():shift(date,-7))}><ChevronLeft/></button><button className="row" onClick={()=>show(true)}><CalendarDays size={18}/>{fmt(start,{day:'numeric',month:'short'})} – {fmt(days[6],{day:'numeric',month:'short'})}</button><button aria-label="Next week" className="icon" onClick={()=>set(shift(date,7))}><ChevronRight/></button><button className="textLink" onClick={()=>set(day())}>Today</button></div>
 {!preview&&<div className="row"><Toggle label="Available only" on={only} change={toggle}/>{filtered&&<button className="textLink" onClick={clear}>Clear filters</button>}<div className="tabs">{['Day','Week'].map((v,i)=><button key={v} aria-pressed={week===!!i} onClick={()=>weekly(!!i)}>{v}</button>)}</div></div>}</div>
 <div className="dates week">{days.map(d=><button key={d} disabled={d<day()} aria-label={fmt(d,{weekday:'long',day:'numeric',month:'long'})} aria-pressed={!week&&d===date} onClick={()=>{set(d);weekly(false)}}><small>{fmt(d,{weekday:'short'})}</small>{Number(d.slice(-2))}</button>)}</div>
 {active&&!preview&&<p>{active.name} · {active.left==null?'Unlimited classes':plural(active.left,'credit')+' left'} · Valid until {fmt(active.ends)}</p>}
 <Sessions grouped rows={preview?rows.slice(0,4):rows} empty={filtered?'No classes match these filters. Clear them to see everything.':date===day()&&!week?'No more classes today. Pick another day above.':'No classes on these dates yet.'}/>
 {preview&&<Go to="/schedule" ghost>Full schedule</Go>}
 {calendar&&<Calendar value={date} change={(d:string)=>set(d<day()?day():d)} close={()=>show(false)}/>}</section>
}
