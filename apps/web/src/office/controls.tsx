import React,{useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {CalendarDays,ChevronLeft,ChevronRight,Download,Search} from 'lucide-react'
import {Row,Pick,Calendar,day,shift,fmt,time,download,save,useStudio,Confirm,Go,plural} from '../ui'
export {Confirm}

export function Tabs({items,value,on}:{items:string[],value:string,on:(v:string)=>void}){
 return <div className="tabs">{items.map(t=><button key={t} type="button" aria-pressed={value===t} onClick={()=>on(t)}>{t}</button>)}</div>
}
export function Day({date,set,label='Date'}:{date:string,set:(v:string)=>void,label?:string}){
 const [open,show]=useState(false)
 return <div className="pick"><button type="button" onClick={()=>show(true)}><span><small>{label}</small>{fmt(date,{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</span><CalendarDays size={16}/></button>{open&&<Calendar value={date} change={set} close={()=>show(false)}/>}</div>
}
export const ist=(d:string,h:string)=>new Date(d+'T'+h+':00+05:30').toISOString()
export const slot=(r:Row)=>fmt(r.starts)+' · '+time(r.starts)+' · '+r.name+' #'+r.id
const quarter=(i:number)=>String(Math.floor(i/4)).padStart(2,'0')+':'+['00','15','30','45'][i%4]
export const hours=Array.from({length:63},(_,i)=>quarter(i+20))
export const clocks=Array.from({length:37},(_,i)=>quarter(i*2+20))
export function Field({label,value,set,multi=false,numeric=false}:{label:string,value:any,set:(v:string)=>void,multi?:boolean,numeric?:boolean}){
 return <label>{label}{multi?<textarea rows={3} value={value??''} onChange={e=>set(e.target.value)}/>:<input inputMode={numeric?'numeric':'text'} value={value??''} onChange={e=>set(e.target.value)}/>}</label>
}
export function Choice({label,items,value,on}:{label:string,items:Row[],value:any,on:(id:number)=>void}){
 return <Pick label={label} value={items.find(r=>r.id===value)?.name||'Choose'} options={items.map(r=>r.name)} change={v=>on(items.find(r=>r.name===v)!.id)}/>
}
export function Table({rows,columns,title,actions,filters=[],empty='Nothing here yet.'}:{rows:Row[],columns:string[],title:string,actions?:(r:Row)=>React.ReactNode,filters?:string[],empty?:string}){
 const [q,search]=useState(''),[filter,choose]=useState('All'),[page,go]=useState(0)
 const visible=rows.filter(r=>(filter==='All'||r.status===filter)&&columns.some(k=>String(r[k]??'').toLowerCase().includes(q.toLowerCase())))
 const last=Math.max(0,Math.ceil(visible.length/10)-1),n=Math.min(page,last)
 function exportRows(){
 const quote=(v:any)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 download(title+'.csv','﻿'+[columns,...visible.map(r=>columns.map(k=>r[k]))].map(arr=>arr.map(quote).join(',')).join('\r\n'))
 }
 return <div className="dataTable"><div className="line"><h3>{title} <span className="total">{visible.length}</span></h3>{rows.length>0&&<button className="outline" onClick={exportRows}><Download size={16}/> Export CSV</button>}</div>
 {!rows.length?<p>{empty}</p>:<>{(rows.length>10||!!filters.length)&&<div className="row tools"><label className="row"><Search size={17}/><input aria-label={'Search '+title} placeholder={'Search '+title.toLowerCase()} value={q} onChange={e=>{search(e.target.value);go(0)}}/></label>{!!filters.length&&<Pick label="Status" options={['All',...filters]} value={filter} change={v=>{choose(v);go(0)}}/>}</div>}
 <div className="tableScroll" tabIndex={0} role="region" aria-label={title+' table'}><table className={actions?'withActions':''}><thead><tr>{columns.map(k=><th key={k}>{k}</th>)}{actions&&<th>Actions</th>}</tr></thead><tbody>
 {visible.slice(n*10,n*10+10).map((r,i)=><tr key={r.id??i}>{columns.map(k=><td key={k}>{k==='status'?<span className={'badge '+(['Active','Attended','Confirmed','Resolved'].includes(r[k])?'good':['Disabled','No-show'].includes(r[k])?'bad':'')}>{r[k]}</span>:r[k]??'—'}</td>)}{actions&&<td>{actions(r)}</td>}</tr>)}
 </tbody></table></div>{!visible.length?<p>No matches. Try a different search or filter.</p>:last>0&&<div className="row pager"><button className="icon" aria-label="Previous page" disabled={!n} onClick={()=>go(n-1)}><ChevronLeft/></button>Page {n+1} of {last+1}<button className="icon" aria-label="Next page" disabled={n===last} onClick={()=>go(n+1)}><ChevronRight/></button></div>}</>}</div>
}
export function Requests(){
 const {requests,user,coaches,sessions,active,settings}=useStudio(),u=user!,member=u.role==='member',trainer=u.role==='trainer',[params]=useSearchParams()
 const listed=coaches.filter(c=>!c.archived),asked=Number(params.get('coach')??-1)
 const [date,set]=useState(shift(day(),1)),[hour,at]=useState('09:00'),[coach,assign]=useState(listed.find(c=>c.id===asked)?.id??listed[0]?.id),[kind,choose]=useState(member?'Private training':'Availability'),[message,write]=useState(''),[minutes,length]=useState('60'),[session,pick]=useState('')
 const own=sessions.filter(s=>!s.cancelled&&s.coach===u.coach&&Date.parse(s.starts)>Date.now())
 const mins=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3)),times=member?hours.filter(h=>h>=settings.opens&&mins(h)+60<=mins(settings.closes)):hours
 const eligible=!member||active&&(active.pt>0||active.privateLeft>0)
 const status=(r:Row)=>r.status==='Approved'&&Date.parse(r.starts)<Date.now()?'Completed':r.status
 const open=requests.filter(r=>['Pending','Approved'].includes(r.status)&&Date.parse(r.starts)>Date.now()).sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts)),past=requests.filter(r=>!open.includes(r))
 const card=(r:Row)=>{const mine=r.account===u.id,live=Date.parse(r.starts)>Date.now(),original=r.session&&sessions.find(s=>s.id===r.session);return <div className="panel stack tight" key={r.id}><div className="line"><strong>{r.kind}</strong><span className={'badge '+(r.status==='Approved'?'good':r.status==='Declined'?'bad':'')}>{status(r)}</span></div><div>{!mine&&<>{r.name}<br/></>}{original&&<>Move {original.name} from {fmt(original.starts)}, {time(original.starts)}<br/>to </>}{fmt(r.starts)} · {time(r.starts)}{!original&&' – '+time(r.ends)} · {coaches.find(c=>c.id===r.coach)?.name}</div>{r.message&&<p>“{r.message}”</p>}
 {live&&<div className="row">{r.status==='Pending'&&!mine&&<><button className="btn" onClick={()=>save('respond',{id:r.id,status:'Approved'},'Request approved')}>Approve</button><Confirm danger label="Decline" title="Decline this request?" yes="Decline" run={()=>save('respond',{id:r.id,status:'Declined'},'Request declined')}>{r.name} will be notified.</Confirm></>}{(mine&&['Pending','Approved'].includes(r.status)||!mine&&r.status==='Approved'&&r.kind==='Private training')&&<Confirm danger label={mine&&r.status==='Pending'?'Withdraw request':'Cancel session'} title={mine&&r.status==='Pending'?'Withdraw this request?':'Cancel this session?'} yes={mine&&r.status==='Pending'?'Withdraw':'Cancel session'} run={()=>save('respond',{id:r.id,status:'Cancelled'},'Cancelled')}>{r.kind==='Private training'?(mine?'Your private session credit is returned.':r.name+' will be notified and gets the private session credit back.'):'The studio will be notified.'}</Confirm>}</div>}</div>}
 return <div className="stack"><h2>{member?'Private training':'Requests'}</h2>{(member||trainer)&&(eligible?<div className="panel stack"><h3>{member?'Request a session':'Tell the studio'}</h3>
 {member?<p>{plural(active?.privateLeft||0,'private session')} left this cycle. Each request holds one 60-minute session, and you get it back if the request is declined or cancelled.</p>:<><Tabs items={['Availability','Change request']} value={kind} on={choose}/><p>{kind==='Availability'?'Share extra hours you can teach.':'Ask to move one of your classes. Pick the class and the new time.'}</p></>}
 <div className="formGrid">{member&&<Choice label="Coach" items={listed} value={coach} on={assign}/>}{kind==='Change request'&&<Pick label="Class to move" value={session||'Choose a class'} options={own.map(slot)} change={pick}/>}<Day label={kind==='Change request'?'New date':'Date'} date={date} set={set}/><Pick label={(kind==='Change request'?'New time':'Time')+' · IST'} options={times} value={hour} change={at}/>{kind==='Availability'&&<Field label="Length in minutes" value={minutes} set={length} numeric/>}</div>
 <Field label={member?'What would you like to work on? (optional)':'Message (optional)'} value={message} set={write}/><button className="btn" disabled={kind==='Change request'&&!session||member&&!active?.privateLeft&&!active?.pt} onClick={async()=>{if(await save('request',{kind,coach,id:own.find(s=>slot(s)===session)?.id,starts:ist(date,hour),minutes,message},'Request sent')){write('');pick('')}}}>Send request</button></div>:<div className="panel stack"><h3>Train one to one with a coach</h3><p>{active?'Your '+active.name+' plan covers group classes only.':'You need an active membership for private training.'} The Elite plan includes 2 private sessions every 30 days. You can also swap reward points for a session.</p><div className="row"><Go to="/memberships?plan=4">See the Elite plan</Go>{active&&<Go ghost to="/dashboard?tab=Progress">Use reward points</Go>}</div></div>)}
 <h3>{member?'Your sessions':'Open requests'}</h3>{!open.length&&<p className="panel">{member?'No private sessions planned.':'No open requests.'}</p>}{open.map(card)}{past.length>0&&<details className="stack"><summary>Past and closed · {past.length}</summary><div className="stack">{past.map(card)}</div></details>}</div>
}
