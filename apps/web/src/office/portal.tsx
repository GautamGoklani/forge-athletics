import React,{useEffect,useRef,useState} from 'react'
import {Link,useNavigate,useSearchParams} from 'react-router-dom'
import {LayoutDashboard,CalendarDays,Users,Ticket,UserRound,Settings2,ClipboardList,Inbox,Activity as Chart,LogOut,RotateCcw,Dumbbell,CreditCard,Clock3,Bell,Heart,ShieldCheck,Gift} from 'lucide-react'
import {useStudio,day,shift,fmt,save,photo,time,money,Row,slug,Confirm,plural} from '../ui'
import {rewardCosts} from '../../../../packages/shared/rules'
import {Activity} from '../activity'
import {Table,Requests,Field} from './controls'
import {Scheduler,Bookings} from './scheduler'
import {Members,Staff,Settings,Catalogue,Inbox as Messages} from './manage'
import {Profile} from './profile'
import './portal.css'
const icons={Overview:LayoutDashboard,Schedule:CalendarDays,Members:Users,Staff:ShieldCheck,Bookings:Ticket,Programmes:Dumbbell,Coaches:UserRound,Plans:CreditCard,Requests:Clock3,Inbox,Settings:Settings2,Audit:ClipboardList,Account:UserRound,Progress:Chart,Notifications:Bell,Favourites:Heart,'Private training':Clock3}
type Page=keyof typeof icons
function Overview(){
 const {user,sessions,people,roster,sales,coaches,audit,requests}=useStudio(),admin=user!.role==='admin'
 const rows=sessions.filter(r=>!r.cancelled&&day(r.starts)>=shift(day(),-30)&&(admin||r.coach===user!.coach)),ids=new Set(rows.map(r=>r.id))
 const future=rows.filter(r=>Date.parse(r.starts)>Date.now())
 const booked=roster.filter(b=>ids.has(b.session)&&!['Cancelled','Expired','Waitlisted'].includes(b.status))
 const attended=booked.filter(b=>b.status==='Attended').length
 const total=booked.filter(b=>['Attended','No-show'].includes(b.status)).length
 const waiting=new Map<number,number>();for(const b of booked)if(b.status==='Confirmed')waiting.set(b.session,(waiting.get(b.session)||0)+1)
 const unmarked=rows.filter(r=>Date.parse(r.starts)+r.minutes*60000<Date.now()&&waiting.has(r.id)).reverse()
 const pending=requests.filter(r=>r.status==='Pending'&&r.account!==user!.id&&Date.parse(r.starts)>Date.now())
 const popular=Object.entries(rows.reduce<Record<string,number>>((a,r)=>({...a,[r.name]:(a[r.name]||0)+r.capacity-r.spots}),{})).sort((a,b)=>b[1]-a[1]).slice(0,4)
 const stats: [string,string|number][]=[
 ['Classes today',rows.filter(r=>day(r.starts)===day()).length],['Bookings',booked.length.toLocaleString('en-IN')],['Attendance rate',total?Math.round(attended/total*100)+'%':'—'],
 ['Seats filled',Math.round(rows.reduce((n,r)=>n+r.capacity-r.spots,0)*100/Math.max(1,rows.reduce((n,r)=>n+r.capacity,0)))+'%']]
 if(admin)stats.push(['Members',people.length],['Active plans',people.filter(p=>p.status==='active').length],['New · 30 days',people.filter(p=>day(p.created)>=shift(day(),-29)).length],['Expiring · 7 days',people.filter(p=>p.status==='active'&&day(p.ends)<=shift(day(),7)).length],['Repeat purchases',sales.length-new Set(sales.map(s=>s.account)).size],['Simulated sales',money(sales.reduce((n,r)=>n+r.amount,0))])
 return <div className="stack"><div className="line"><h2>{admin?'Studio overview':'My classes'}</h2><small>{fmt(day(),{dateStyle:'long'})} · IST</small></div>
 {(unmarked.length>0||pending.length>0)&&<div className="panel stack todo"><h3>Needs your attention</h3>{pending.length>0&&<div className="line"><span>{plural(pending.length,'request')} waiting for a reply</span><Link className="outline" to="/dashboard?tab=Requests">Review</Link></div>}{unmarked.slice(0,3).map(r=><div className="line" key={r.id}><span>{r.name} · {fmt(r.starts)}, {time(r.starts)}<small>{plural(waiting.get(r.id)!,'member')} without attendance</small></span><Link className="outline" to={'/dashboard?tab=Schedule&date='+day(r.starts)+'&class='+r.id}>Mark attendance</Link></div>)}{unmarked.length>3&&<small>and {plural(unmarked.length-3,'more class')}</small>}</div>}
 <div className="metrics">{stats.map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 <small>Bookings, attendance and seats cover the last 30 days and all scheduled classes.{admin&&' Sales include all simulated purchases.'}</small>
 <Activity/><div className="formGrid"><div className="panel"><h3>Coming up</h3>{!future.length&&<p>No classes scheduled.</p>}{future.slice(0,4).map(s=><Link to={'/dashboard?tab=Schedule&date='+day(s.starts)+'&class='+s.id} key={s.id} className="mini"><img src={photo(s.image)} alt=""/><div><b>{s.name}</b><small>{fmt(s.starts)} · {time(s.starts)} · {s.room}</small></div></Link>)}</div><div className="panel"><h3>Most booked</h3>{popular.map(([name,n])=><div key={name} className="line entry">{name}<b>{n}</b></div>)}</div></div>
 {admin&&<><Table title="Coach utilisation" rows={coaches.filter(c=>!c.archived).map(c=>{const assigned=rows.filter(s=>s.coach===c.id);return {id:c.id,name:c.name,sessions:assigned.length,hours:Math.round(assigned.reduce((n,s)=>n+s.minutes,0)/60),bookings:assigned.reduce((n,s)=>n+s.capacity-s.spots,0)}})} columns={['name','sessions','hours','bookings']}/><div className="panel"><h3>Recent admin activity</h3>{!audit.length&&<p>Changes made by admins will appear here.</p>}{audit.slice(0,5).map(e=><div className="entry" key={e.id}>{e.name} · {e.action} {e.detail&&'· '+e.detail}<small>{fmt(e.created)}</small></div>)}</div></>}
 </div>
}
function Saved(){
 const {user,programmes,coaches}=useStudio()
 return <div className="stack"><h2>Favourites</h2>{[programmes,coaches].map((list,i)=>{const picked=list.filter(p=>!p.archived&&user!.preferences[i?'trainers':'classes'].includes(p.id));return <div className="panel" key={i}><h3>{i?'Coaches':'Classes'}</h3>{!picked.length&&<p>Nothing saved yet. Open a {i?'coach':'class'} page and choose “Save favourite”.</p>}{picked.map(r=><Link key={r.id} className="mini" to={(i?'/trainers/':'/classes/')+slug(r.name)}><img src={photo(r.image)} alt=""/>{r.name}</Link>)}<Link className="textLink" to={i?'/trainers':'/classes'}>Browse {i?'coaches':'classes'} ↗</Link></div>})}</div>
}
function Rewards(){
 const {points,active}=useStudio(),paid=active&&active.plan>0
 const options:[keyof typeof rewardCosts,string,boolean][]=[['class','1 extra class credit',!!paid&&active!.left!=null],['private','1 private session',!!paid]]
 return <div className="panel stack"><div className="line"><div><small>Reward points</small><strong className="planName">{points}</strong></div><Gift/></div><p>Earn 10 for each class you attend, 50 when a friend joins and 100 for each finished challenge. Rewards are added to your current 30-day cycle.</p>
 {options.map(([kind,label,allowed])=><div className="line entry" key={kind}><div><b>{label}</b><small>{rewardCosts[kind]} points{!paid?' · needs an active paid plan':!allowed?' · your plan already has unlimited classes':points<rewardCosts[kind]?' · '+(rewardCosts[kind]-points)+' more to go':''}</small></div>{allowed&&points>=rewardCosts[kind]&&<Confirm label="Use points" title={'Swap '+rewardCosts[kind]+' points?'} yes="Swap points" run={()=>save('redeem',{kind},'Reward added')}>You’ll get {label}. Use it before this 30-day cycle ends.</Confirm>}</div>)}</div>
}
function Note({s}:{s:Row}){
 const [text,write]=useState<string>(),open=text!==undefined
 return <div className="entry"><div className="line"><div><b>{s.name}</b><small>{fmt(s.starts)}</small></div>{!open&&<button className="outline" onClick={()=>write(s.note||'')}>{s.note?'Edit note':'Add note'}</button>}</div>{open?<div className="stack tight"><Field label="Note" multi value={text} set={write}/><div className="row"><button className="btn" onClick={async()=>{if(await save('note',{id:s.id,note:text},'Note saved'))write(undefined)}}>Save note</button><button className="outline" onClick={()=>write(undefined)}>Cancel</button></div></div>:s.note&&<p>{s.note}</p>}</div>
}
function Progress(){
 const {user,sessions,leaders,challenges,ledger,settings}=useStudio()
 const history=sessions.filter(r=>r.status==='Attended')
 const dates=new Set(history.map(r=>day(r.starts)))
 const monday=shift(day(),-((new Date(day()).getUTCDay()+6)%7)-28),days=Array.from({length:35},(_,i)=>shift(monday,i))
 let streak=0
 for(let i=0;i<52;i++){if(![...dates].some(d=>d>=shift(day(),-i*7-6)&&d<=shift(day(),-i*7)))break;streak++}
 const [all,more]=useState(false),list=history.slice().reverse()
 return <div className="stack"><h2>Progress and rewards</h2><div className="metrics"><div><small>Classes attended</small><strong>{history.length}</strong></div><div><small>Weekly streak</small><strong>{plural(streak,'week')}</strong></div><div><small>Minutes trained</small><strong>{history.reduce((n,r)=>n+r.minutes,0).toLocaleString('en-IN')}</strong></div></div>
 <div className="formGrid"><Rewards/><div className="panel stack"><h3>Training days</h3><div className="heatmap">{'MTWTFSS'.split('').map((l,i)=><small key={i} aria-hidden>{l}</small>)}{days.map(d=><span key={d} aria-label={fmt(d,{day:'numeric',month:'long'})+(dates.has(d)?', trained':'')} className={(dates.has(d)?'trained ':'')+(d>day()?'dim':'')}>{Number(d.slice(8))}</span>)}</div><small>Last five weeks. Blue marks a day you trained.</small></div></div>
 {challenges.filter(c=>c.progress>=c.goal).map(c=><div className="panel earned" key={c.goal}>★ {settings.badges[c.goal]||plural(c.goal,'class')} · 100 points</div>)}<Activity/>
 {user!.preferences.publicScore?<Table rows={leaders} columns={['name','classes']} title="Community leaderboard"/>:<p className="panel">Want to compare progress? <Link className="orange" to="/dashboard?tab=Account">Join the community leaderboard</Link> in your account settings.</p>}
 <div className="panel"><h3>Workout notes</h3><p>Only you can see these.</p>{!history.length&&<p>Classes you attend will appear here.</p>}{(all?list:list.slice(0,4)).map(s=><Note key={s.id} s={s}/>)}{list.length>4&&!all&&<button className="outline" onClick={()=>more(true)}>Show all {list.length}</button>}</div>
 <Table rows={ledger.map(l=>({...l,date:fmt(l.created),change:l.delta>0?'+'+l.delta:l.delta,reason:l.booking?(l.delta>0?'Returned · ':'Booked · ')+'FA-'+l.booking:l.reason||'Staff adjustment'}))} title="Credit history" columns={['date','change','reason']}/></div>
}
function Notices(){
 const {events,notices}=useStudio()
 return <div className="stack"><div className="line"><h2>Notifications</h2>{events.some(e=>!e.seen)&&<button className="outline" onClick={()=>save('seen',{},'Marked as read')}>Mark all read</button>}</div><div className="panel">{notices.map(n=><div className="entry" key={n}><b>{n}</b><small>Reminder</small></div>)}{events.map(r=><div className={'entry '+(r.seen?'':'unread')} key={r.id}>{r.message}<small>{fmt(r.created)} · {time(r.created)}</small></div>)}{!events.length&&!notices.length&&<p>You’re up to date.</p>}</div></div>
}
export function Portal({children}:{children:React.ReactNode}){
 const {user:u,audit,events,notices}=useStudio(),nav=useNavigate(),[params,search]=useSearchParams(),rail=useRef<HTMLDivElement>(null)
 const member=u?.role==='member',admin=u?.role==='admin'
 const pages:Page[]=member?['Overview','Progress','Private training','Favourites','Notifications','Account']:admin?['Overview','Schedule','Bookings','Members','Staff','Requests','Inbox','Programmes','Coaches','Plans','Notifications','Settings','Audit','Account']:['Overview','Schedule','Requests','Inbox','Notifications','Account']
 const page=pages.find(p=>p===params.get('tab'))||'Overview'
 const go=(p:Page)=>search(p==='Overview'?{}:{tab:p})
 useEffect(()=>{window.scrollTo({top:0,behavior:'instant'});const el=rail.current?.querySelector<HTMLElement>('[aria-pressed=true]');if(el&&rail.current)rail.current.scrollLeft=el.offsetLeft-rail.current.offsetLeft-40},[page])
 useEffect(()=>{if(u)document.documentElement.style.setProperty('--ring',localStorage.getItem('forge-accent-'+u.id)||'#ff4d00')},[u?.id])
 if(!u)return null
 const views:Partial<Record<Page,()=>React.ReactNode>>={Overview:()=>member?children:<Overview/>,Progress:()=><Progress/>,Schedule:()=><Scheduler/>,Members:()=><Members/>,Staff:()=><Staff/>,Bookings:()=><Bookings/>,Programmes:()=><Catalogue key="p" kind="programmes"/>,Coaches:()=><Catalogue key="c" kind="coaches"/>,Plans:()=><Catalogue key="m" kind="plans"/>,Requests:()=><Requests/>,'Private training':()=><Requests/>,Account:()=><Profile/>,Settings:()=><Settings/>,Inbox:()=><Messages/>,Audit:()=><Table title="Audit log" rows={audit.map(r=>({...r,when:fmt(r.created)+' '+time(r.created)}))} columns={['when','name','action','subject','detail']}/>,Favourites:()=><Saved/>,Notifications:()=><Notices/>}
 return <div className="portal"><aside><div className="identity"><img src={photo(u.preferences.avatar)} alt=""/><b>{u.name}<small>{u.role}{u.space!=='studio'&&' · Demo'}</small></b></div><div className="rail" ref={rail}>{pages.map(p=>{const Icon=icons[p],unread=p==='Notifications'?events.filter(e=>!e.seen).length:0;return <button key={p} aria-pressed={page===p} onClick={()=>go(p)}><Icon size={18}/>{p}{unread>0&&<i className="count" aria-label={unread+' unread'}>{unread}</i>}</button>})}</div></aside>
 <section className="desk"><div className="line deskHead"><h1 className="tag">{u.role} dashboard</h1><div className="row">{u.space!=='studio'&&<button onClick={async()=>{if(await save('auth/demo',{role:u.role},'Demo reset'))go('Overview')}}><RotateCcw size={15}/> Reset demo</button>}<button onClick={async()=>{if(await save('auth/logout',{},'Signed out'))nav('/')}}><LogOut size={15}/> Sign out</button></div></div>
 {u.space==='studio'&&!u.verified&&<div className="panel line notice"><span>Please verify {u.email}. Open the link we sent when you signed up.</span><button className="outline" onClick={()=>save('auth/resend',{},'A new link is on its way')}>Send again</button></div>}
 <div key={u.id+page} className="stack">{member&&page==='Overview'&&<><h2>Welcome, {u.name.split(' ')[0]}</h2>{notices.map(s=><div className="panel notice" key={s}>{s}</div>)}</>}{views[page]!()}</div></section></div>
}
