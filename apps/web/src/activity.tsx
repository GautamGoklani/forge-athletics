import React,{useState} from 'react'
import {useStudio,day,shift,fmt,money,plural} from './ui'
export function Activity(){
 const {user,sessions,roster,people,programmes:every}=useStudio(),programmes=every.filter(p=>!p.archived)
 const [view,set]=useState('Week')
 const staff=user!.role!=='member'
 const counts=new Map<number,number>()
 for(const r of roster)if(r.status==='Attended')counts.set(r.session,(counts.get(r.session)||0)+1)
 const records=sessions.filter(s=>Date.parse(s.starts)<=Date.now()&&!s.cancelled).map(s=>({...s,n:staff?counts.get(s.id)||0:Number(s.status==='Attended'),d:day(s.starts),programme:s.programme}))
 const days=Array.from({length:30},(_,i)=>shift(day(),i-29))
 const rows=view==='Programme'?programmes.map(p=>({label:p.name,n:records.filter(s=>s.programme===p.id&&s.d>=days[0]).reduce((n,s)=>n+s.n,0)})):days.slice(view==='Week'?-7:0).map(d=>({label:fmt(d),n:records.filter(s=>s.d===d).reduce((n,s)=>n+s.n,0)}))
 const max=Math.max(1,...rows.map(r=>r.n))
 const [index,focus]=useState(6)
 const selected=rows[index]||rows[0]
 return <section className="panel">
 <div className="line"><h3>Attendance</h3><div className="tabs">{['Week','30 days','Programme'].map(v=><button key={v} aria-pressed={view===v} onClick={()=>{focus(v==='Week'?6:v==='Programme'?0:29);set(v)}}>{v}</button>)}</div></div>
 <p aria-live="polite">{selected.label} · {plural(selected.n,staff?'check-in':'class')} {view==='Programme'?'in 30 days':''}</p>
 <div className="histogram">{rows.map(({label,n},i)=><button key={label} title={label+' · '+n} aria-label={label+' · '+n} aria-pressed={index===i} onMouseEnter={()=>focus(i)} onFocus={()=>focus(i)} onClick={()=>focus(i)}><span style={{height:Math.max(3,n*100/max)+'%'}}/></button>)}</div>
 {view!=='Programme'&&<div className="line"><small>{rows[0].label}</small><small>{rows.at(-1)?.label}</small></div>}
 {user!.role==='admin'&&<p>{money(people.reduce((sum,p)=>sum+(p.amount||0),0))} in simulated purchases on current plans · {people.filter(p=>p.status==='active').length} active memberships</p>}
 </section>
}
