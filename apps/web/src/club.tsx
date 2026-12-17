import React,{useState} from 'react'
import {ArrowRight,ArrowLeft,ArrowUpRight,CalendarDays,Heart,Search,MapPin} from 'lucide-react'
import {Link} from 'react-router-dom'
import {photo,fmt,time,day,shift,slug,save,Modal,useStudio,Row,plural} from './ui'

const slides=[
 ['Built through','discipline.','Coach-led strength, conditioning and mobility classes in the heart of Indiranagar.','run'],
 ['Find your','strength.','Build a solid foundation with guided lifts, small groups and a coach who knows your form.','0'],
 ['Move with','purpose.','Explore slower flows, mobility sessions and a dedicated space to recover.','6']
]
export function Hero(){
 const [index,set]=useState(0)
 const [title,accent,copy,image]=slides[index]
 return <section className={'hero frame'+index} aria-label="Training highlights">
 <picture key={image}>{!index&&<source media="(max-width:720px)" srcSet="/images/run-mobile.webp"/>}<img className="cover" src={photo(image)} fetchPriority="high" alt=""/></picture>
 <div className="heroText">
 <div className="kicker"><MapPin size={16}/> Indiranagar, Bengaluru</div>
 <div key={title} aria-live="polite"><h1>{title}<br/><em>{accent}</em></h1><p>{copy}</p></div>
 <div className="row actions"><Link className="btn" to="/memberships">Join the movement <ArrowUpRight size={19}/></Link><Link className="btn ghost" to="/classes">Explore classes <ArrowRight size={18}/></Link></div>
 </div>
 <div className="controls row">{[-1,1].map(d=><button key={d} className="icon" aria-label={d<0?'Previous slide':'Next slide'} onClick={()=>set((index+d+3)%3)}>{d<0?<ArrowLeft size={18}/>:<ArrowRight size={18}/>}</button>)}<span>0{index+1}</span><div className="track"><i style={{transform:'translateX('+index*100+'%)'}}/></div>03</div>
 </section>
}
export function Next(){
 const {sessions}=useStudio()
 const next=sessions.filter(r=>!r.cancelled&&!r.archived&&Date.parse(r.starts)>Date.now()+r.cutoff*60000).slice(0,3)
 return <aside className="next"><div className="row"><div className="calendarMark"><CalendarDays/></div><div><strong>Up next</strong><small>Studio schedule</small></div></div>
 {next.map(s=><Link to={'/schedule?session='+s.id} key={s.id}><span>{day(s.starts)===day()?'Today':day(s.starts)===shift(day(),1)?'Tomorrow':fmt(s.starts)} · {time(s.starts)}</span><b>{s.name}</b><small>{s.spots?plural(s.spots,'spot')+' left':'Waitlist open'} · {s.minutes} min</small></Link>)}
 <Link to="/schedule" className="fullLink">Full schedule <ArrowRight size={17}/></Link></aside>
}
export function Favourite({item,trainer}:Row){
 const {user}=useStudio()
 if(user?.role!=='member')return null
 const k=trainer?'trainers':'classes',values:number[]=user.preferences[k],on=values.includes(item.id)
 return <button aria-pressed={on} className="outline" onClick={()=>save('preferences',{...user.preferences,[k]:on?values.filter(v=>v!==item.id):[...values,item.id]},on?'Removed from favourites':'Saved to favourites')}><Heart size={18} fill={on?'currentColor':'none'}/>{on?'Saved':'Save favourite'}</button>
}
export function Finder(){
 const [open,set]=useState(false),[query,find]=useState('')
 const {coaches,programmes}=useStudio()
 const links=[...programmes.filter(r=>!r.archived).map(r=>[r.name,'/classes/'+slug(r.name)]),...coaches.filter(r=>!r.archived).map(r=>[r.name,'/trainers/'+slug(r.name)]),['Schedule','/schedule'],['Memberships','/memberships'],['Studio','/studio'],['Demo dashboards','/demo']].filter(([n])=>n.toLowerCase().includes(query.trim().toLowerCase()))
 return <><button aria-label="Search" onClick={()=>set(true)}><Search size={20}/></button>{open&&<Modal title="Search Forge" close={()=>set(false)}><input autoFocus aria-label="Search the site" placeholder="Classes, coaches, pages" value={query} onChange={e=>find(e.target.value)}/><div>{!links.length&&<p>No matches. Try another class or coach.</p>}{links.map(([n,to])=><Link className="line entry" to={to} key={to} onClick={()=>set(false)}>{n}<ArrowUpRight size={16}/></Link>)}</div></Modal>}</>
}
export function ClubStats(){
 const {programmes,coaches,sessions}=useStudio()
 const numbers=[[programmes.filter(r=>!r.archived).length,'Ways to train'],[coaches.filter(r=>!r.archived).length,'Expert coaches'],[sessions.filter(r=>!r.cancelled&&!r.archived&&day(r.starts)>=day()&&day(r.starts)<shift(day(),7)).length,'Classes in the next 7 days']]
 return <section className="facts wrap"><div><div className="tag">The Forge approach</div><h2>Small groups.<br/><em>Personal coaching.</em></h2><p>Every session starts with a coach asking how you feel. Learn the movements, choose your pace and build a routine that fits your week.</p></div><div>{numbers.map(([n,l])=><div className="line" key={l}><strong>{n}</strong>{l}</div>)}</div></section>
}
