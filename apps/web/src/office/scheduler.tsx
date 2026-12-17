import React,{useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {ChevronLeft,ChevronRight,Plus} from 'lucide-react'
import {useStudio,day,shift,fmt,time,Modal,save,Row,Pick,Confirm,plural} from '../ui'
import {rooms} from '../../../../packages/shared/rules'
import {Choice,Day,hours,ist,Field,Table,Tabs,slot} from './controls'
function Editor({date,item,close}:Row){
 const {programmes,coaches}=useStudio(),p=programmes.filter(r=>!r.archived)
 const [d,set]=useState<string>(date<day()?day():date),[h,at]=useState(item?.starts?time(item.starts):'09:00'),[data,update]=useState<Row>({programme:p[0]?.id,coach:p[0]?.coach,room:rooms[0],capacity:p[0]?.capacity,repeat:'1',interval:'Weekly',cutoff:'5',horizon:'60',minutes:'60',reason:'',...item})
 const [mode,choose]=useState('Class')
 const prop=(k:string)=>(v:any)=>update({...data,[k]:v})
 const field=(k:string,label:string)=><Field key={k} label={label} value={data[k]} set={prop(k)} numeric={k!=='reason'}/>
 return <Modal close={close} title={item?.id?'Edit class':mode==='Class'?'Add a class':mode==='Block coach'?'Block a coach’s time':'Block a room'}>
 {!item?.id&&<Tabs items={['Class','Block coach','Block room']} value={mode} on={choose}/>}
 <div className="formGrid">{mode==='Class'&&!item?.id&&<Choice label="Programme" items={p} value={data.programme} on={id=>{const r=p.find(x=>x.id===id)!;update({...data,programme:id,coach:r.coach,capacity:r.capacity})}}/>}
 {mode!=='Block room'&&<Choice label="Coach" items={coaches.filter(c=>!c.archived)} value={data.coach} on={prop('coach')}/>}
 {mode!=='Block coach'&&<Pick label="Room" options={[...rooms]} value={data.room} change={prop('room')}/>}
 <Day date={d} set={set}/><Pick label="Start · IST" options={hours} value={h} change={at}/>
 {mode==='Class'?<>{field('capacity','Places')}{!item?.id&&<>{field('repeat','Number of classes · 1–12')}{Number(data.repeat)>1&&<Pick label="Repeat every" value={data.interval==='Daily'?'Day':'Week'} change={v=>prop('interval')(v==='Day'?'Daily':'Weekly')} options={['Week','Day']}/>}</>}{field('cutoff','Booking closes · minutes before')}{field('horizon','Booking opens · days before')}</>:<>{field('minutes','Length in minutes')}{field('reason','Reason')}</>}</div>
 {item?.id&&<small>Booked members are told about changes.</small>}
 <button className="btn" onClick={async()=>{if(await save(mode==='Class'?item?.id?'edit':'create':'block',{...data,room:mode==='Block coach'?null:data.room,starts:ist(d,h)},mode==='Class'?'Class saved':'Time blocked'))close()}}>{mode==='Class'?item?.id?'Save changes':'Add to schedule':'Block time'}</button></Modal>
}
export function Scheduler(){
 const {user,sessions,roster,blocks,coaches,requests}=useStudio(),admin=user!.role==='admin',[params,search]=useSearchParams()
 const [d,set]=useState(/^\d{4}-\d\d-\d\d$/.test(params.get('date')||'')?params.get('date')!:day()),[view,toggle]=useState('Day'),[editor,edit]=useState<Row>(),[details,open]=useState<number|undefined>(Number(params.get('class'))||undefined)
 const length=view==='Day'?1:7,within=(r:Row)=>day(r.starts)<shift(d,length)&&day(r.ends||r.starts)>=d
 const rows=sessions.filter(s=>!s.cancelled&&(admin||s.coach===user!.coach)&&within(s))
 const current=sessions.find(s=>s.id===details&&!s.cancelled),people=roster.filter(b=>b.session===details&&!['Cancelled','Expired'].includes(b.status)),waiting=people.filter(b=>b.status==='Waitlisted'),going=people.filter(b=>b.status!=='Waitlisted')
 const marking=current&&Date.parse(current.starts)<Date.now()+900000
 const visits=requests.filter(r=>r.kind==='Private training'&&r.status==='Approved'&&within(r)&&(admin||r.coach===user!.coach))
 const close=()=>{open(undefined);if(params.get('class'))search({tab:'Schedule'},{replace:true})}
 const entries=[...rows.map(r=>({at:r.starts,r,private:false})),...visits.map(r=>({at:r.starts,r,private:true}))].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))
 return <div className="stack"><div className="line"><h2>Schedule</h2>{admin&&<button className="btn" onClick={()=>edit({})}><Plus size={17}/>Add class or block</button>}</div>
 <div className="line schedBar"><div className="row"><button aria-label="Previous period" className="icon" onClick={()=>set(shift(d,-length))}><ChevronLeft/></button><Day label={view==='Day'?'Day':'Week from'} date={d} set={set}/><button className="icon" aria-label="Next period" onClick={()=>set(shift(d,length))}><ChevronRight/></button><button className="textLink" onClick={()=>set(day())}>Today</button></div><Tabs value={view} on={toggle} items={['Day','Week']}/></div>
 {editor&&<Editor item={editor} date={editor.starts?day(editor.starts):d} close={()=>edit(undefined)}/>}
 {current&&<Modal title={current.name} close={close}><div>{fmt(current.starts,{weekday:'long',day:'numeric',month:'long'})} · {time(current.starts)}<br/>{current.trainer} · {current.room} · {current.capacity-current.spots} of {current.capacity} places booked</div>
 {admin&&Date.parse(current.starts)>Date.now()&&<div className="row"><button className="outline" onClick={()=>{edit(current);close()}}>Edit class</button><Confirm danger label="Cancel class" yes="Cancel class" title="Cancel this class?" run={()=>save('close',{id:current.id},'Class cancelled')}>{people.length?plural(people.length,'member')+' will be notified, and booked credits are returned.':'Nobody is booked yet.'}</Confirm></div>}
 <div className="group"><h3>Attendance</h3>{!marking&&<p>You can mark attendance from 15 minutes before class.</p>}{!going.length&&<p>No bookings yet.</p>}{going.map(b=><div className="line entry" key={b.id}><span>{b.name}<small>{b.status==='Confirmed'?(marking?'Not marked':'Booked'):b.status==='No-show'?'Missed':'Attended'}</small></span>{marking&&<Tabs value={b.status==='No-show'?'Missed':b.status} items={['Attended','Missed']} on={v=>save('attend',{id:current.id,booking:b.id,status:v==='Missed'?'No-show':'Attended'},'Attendance saved')}/>}</div>)}</div>
 {waiting.length>0&&<div className="group"><h3>Waitlist</h3>{waiting.map((b,i)=><div className="entry" key={b.id}>{i+1}. {b.name}</div>)}</div>}</Modal>}
 {!entries.length&&<p className="panel">Nothing scheduled in this period.</p>}
 {entries.map(({r,private:solo},i)=><React.Fragment key={(solo?'p':'s')+r.id}>{view==='Week'&&(!i||day(entries[i-1].at)!==day(r.starts))&&<h3 className="dayHead">{fmt(r.starts,{weekday:'long',day:'numeric',month:'long'})}</h3>}{solo?<div className="calRow solo"><span>{time(r.starts)}<small>60 min</small></span><div><strong>Private training</strong><small>{r.name} with {coaches.find(c=>c.id===r.coach)?.name}</small></div><span className="badge good">Private</span></div>:<button className="calRow" onClick={()=>open(r.id)}><span>{time(r.starts)}<small>{r.minutes} min</small></span><div><strong>{r.name}</strong><small>{r.trainer} · {r.room}{r.series?' · Series':''}</small></div><span>{r.capacity-r.spots}/{r.capacity}<small>Booked</small></span><ChevronRight size={18}/></button>}</React.Fragment>)}
 {blocks.filter(within).map(r=><div key={r.id} className="line panel"><span><b>Blocked · {r.room||coaches.find(c=>c.id===r.coach)?.name}</b><small>{fmt(r.starts)} {time(r.starts)} – {time(r.ends)}{r.reason&&' · '+r.reason}</small></span>{admin&&<Confirm label="Remove block" title="Remove this block?" yes="Remove" run={()=>save('unblock',{id:r.id},'Block removed')}>Classes can be scheduled in this time again.</Confirm>}</div>)}</div>
}
export function Bookings(){
 const {sessions,roster,people}=useStudio()
 const [edit,set]=useState<Row>(),[member,pick]=useState(''),[session,choose]=useState('')
 const members=people.filter(p=>p.enabled).map(p=>p.name+' · '+p.email)
 const rows=roster.map(b=>({...b,reference:'FA-'+b.id,training:sessions.find(s=>s.id===b.session)})).filter(r=>r.training).map((r:Row)=>({...r,class:r.training.name,when:fmt(r.training.starts)+' '+time(r.training.starts)})).reverse()
 const options=sessions.filter(r=>!r.cancelled&&!r.archived&&Date.parse(r.starts)>Date.now()&&(!edit?.id||r.programme===edit.training.programme&&r.id!==edit.session&&r.spots))
 const [filter,find]=useState(''),matches=options.filter(r=>slot(r).toLowerCase().includes(filter.toLowerCase())),chosen=options.find(r=>slot(r)===session)
 return <div className="stack"><div className="line"><h2>Bookings</h2><button className="btn" onClick={()=>{set({});pick('');choose('');find('')}}>Book for a member</button></div>
 <Table title="All bookings" rows={rows} columns={['reference','name','class','when','status']} filters={['Confirmed','Waitlisted','Attended','No-show','Cancelled','Expired']} actions={r=>['Confirmed','Waitlisted'].includes(r.status)&&Date.parse(r.training.starts)>Date.now()?<div className="row"><button onClick={()=>{set(r);choose('');find('')}}>Move</button><Confirm danger title="Cancel this booking?" label="Cancel" yes="Cancel booking" run={()=>save('cancel',{id:r.session,account:r.account},'Booking cancelled')}>{r.name} · {r.class} · {r.when}. {Date.parse(r.training.starts)-Date.now()<7200000?'Class is less than 2 hours away, so the credit is not returned.':'Any credit used is returned.'}</Confirm></div>:'—'}/>
 {edit&&<Modal close={()=>set(undefined)} title={edit.id?'Move '+edit.name:'Book for a member'}>{edit.id?<p>Currently {edit.class}, {edit.when}</p>:<Pick label="Member" options={members} value={member||'Choose a member'} change={pick}/>}<Field label="Find a class by name or date" value={filter} set={find}/>{matches.length?<Pick label={plural(matches.length,'class')+' available'} options={matches.map(slot)} value={session||'Choose a class'} change={choose}/>:<p>No classes match.</p>}{chosen&&!chosen.spots&&<p className="note">This class is full. The member joins the waitlist.</p>}<button className="btn" disabled={!chosen||!edit.id&&!member} onClick={async()=>{if(await save('book',{account:edit.account||people.find(p=>p.name+' · '+p.email===member)?.id,id:chosen?.id,from:edit.session},edit.id?'Booking moved':'Booking saved'))set(undefined)}}>{edit.id?'Move booking':'Book class'}</button></Modal>}</div>
}
