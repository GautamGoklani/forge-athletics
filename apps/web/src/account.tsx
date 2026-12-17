import {Portal} from './office/portal'
import React,{useEffect,useState} from 'react'
import {Link,useNavigate,useSearchParams,useLocation,Navigate} from 'react-router-dom'
import {useForm} from 'react-hook-form'
import {Eye,EyeOff,ArrowUpRight} from 'lucide-react'
import {useStudio,save,day,shift,fmt,time,Toggle,Title,Go,Row,photo,money,download,Confirm,plural} from './ui'
import {Sessions} from './schedule'
const labels:Record<string,string>={signup:'Create account',login:'Sign in',forgot:'Reset password',reset:'Set password',verify:'Verify email'}
const actions:Record<string,string>={...labels,forgot:'Send reset link'}
/** Only follow links that stay on this site. */
const inside=(to:string|null)=>to&&/^\/(?![\/\\])/.test(to)?to:''
export function Auth({mode}:{mode:string}){
 const {user}=useStudio(),[already]=useState(!!user)
 const [show,toggle]=useState(false),[remember,set]=useState(false),[done,finish]=useState(false)
 const {register,handleSubmit,watch,formState:{errors,isSubmitting}}=useForm()
 const [params]=useSearchParams(),nav=useNavigate(),code=params.get('code'),next=inside(params.get('next'))
 const password=watch('password')||'',query=params.toString()&&!code?'?'+params:''
 if(already&&['login','signup','forgot'].includes(mode))return <Navigate to={next||'/dashboard'} replace/>
 const broken=['reset','verify'].includes(mode)&&!code
 const problem=(key:string,text:string)=>errors[key]&&<span className="error" role="alert">{text}</span>
 return <section className="wrap split"><img className="square" src={photo(1)} alt=""/>
 <form className="stack" noValidate onSubmit={handleSubmit(async data=>{
 const notes:Record<string,string>={login:'Welcome back',signup:'Account created',reset:'Password saved. Sign in to continue.',verify:'Email verified',forgot:''}
 if(!await save('auth/'+mode,{...data,remember,code},notes[mode]))return
 if(mode==='forgot')return finish(true)
 if(mode==='verify')return nav(user?'/dashboard':'/login')
 if(mode==='reset')return nav('/login')
 if(mode==='signup'&&params.get('ref'))await save('referral',{code:params.get('ref')},'Referral bonus added')
 if(mode==='signup'&&!Number(params.get('plan')))await save('plan',{plan:0},'Free trial started. Book one class within 7 days.')
 else if(params.get('plan'))return nav('/memberships?'+params)
 nav(next||'/dashboard')
 })}>
 <Title main tag="Forge ID">{params.get('invite')?'Welcome to Forge':labels[mode]}</Title>
 {mode==='signup'&&!Number(params.get('plan'))&&<p>Your account includes one free class to use within seven days.</p>}
 {mode==='forgot'&&!done&&<p>Enter your email and we’ll send a link to choose a new password.</p>}
 {broken?<p role="alert">This link is incomplete. Open the full link from your email, or ask for a new one.</p>:<>
 {mode==='signup'&&<label>Full name<input autoComplete="name" aria-invalid={!!errors.name} {...register('name',{required:true,minLength:2})}/>{problem('name','Enter your name')}</label>}
 {!['reset','verify'].includes(mode)&&!done&&<label>Email<input type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email',{required:true,pattern:/^\S+@\S+\.\S+$/})}/>{problem('email','Enter a valid email address')}</label>}
 {!['forgot','verify'].includes(mode)&&<div><label>Password{mode!=='login'&&' · at least 8 characters'}<div className="pass"><input type={show?'text':'password'} aria-invalid={!!errors.password} autoComplete={mode==='login'?'current-password':'new-password'} {...register('password',mode==='login'?{required:true}:{minLength:8,required:true})}/><button aria-label={show?'Hide password':'Show password'} type="button" onClick={()=>toggle(!show)}>{show?<EyeOff/>:<Eye/>}</button></div>{problem('password',mode==='login'?'Enter your password':'Use at least 8 characters')}</label>
 {mode!=='login'&&password.length>=8&&<small>{password.length>=12&&/\d/.test(password)?'Strong password':'Good. Longer passwords with numbers are stronger.'}</small>}</div>}
 {mode==='login'&&<div className="line"><Toggle label="Remember me" on={remember} change={set}/><Link to="/forgot">Forgot password?</Link></div>}
 {done?<p role="status">If that email has an account, a reset link is on its way. It works for 30 minutes.</p>:<button className="btn" disabled={isSubmitting}>{actions[mode]} <ArrowUpRight/></button>}</>}
 <Link to={(mode==='login'?'/signup':'/login')+query}>{mode==='login'?'New here? Create an account':'Back to sign in'}</Link><Link className="orange" to="/demo">Explore demo dashboards ↗</Link>
 </form></section>
}
const roles=[['member','Book classes, track progress and use rewards.'],['trainer','See assigned classes, mark attendance and reply to requests.'],['admin','Run the schedule, members, staff, plans and settings.']]
export function Demo(){
 const nav=useNavigate()
 return <section className="wrap"><Title main tag="Portfolio · sample data">Explore Forge</Title><p>Pick a role to open a private workspace for two hours. It replaces your current sign-in, and nothing you do affects the real studio.</p><div className="gridCards three">{roles.map(([role,text],i)=><button className="tile" key={role} onClick={async()=>{if(await save('auth/demo',{role},'Demo ready'))nav('/dashboard')}}><img src={photo([2,8,14][i])} alt=""/><ArrowUpRight/><div><h3>{role.charAt(0).toUpperCase()+role.slice(1)}</h3><small>{text}</small></div></button>)}</div></section>
}
function Past({rows}:{rows:Row[]}){
 const label=(s:Row)=>({Attended:'Attended','No-show':'Missed',Confirmed:'Awaiting check-in',Waitlisted:'Waitlist closed'} as Row)[s.status]
 if(!rows.length)return <p className="panel">Classes you’ve taken will appear here.</p>
 return <>{rows.map(s=><div className="line entry" key={s.id}><div><strong>{s.name}</strong><small>{fmt(s.starts)} · {time(s.starts)} · {s.trainer}</small></div><span className={'badge '+(s.status==='Attended'?'good':s.status==='No-show'?'bad':'')}>{label(s)}</span>{s.status==='Attended'&&<div className="row stars" role="group" aria-label={'Rate '+s.name}>{[1,2,3,4,5].map(n=><button key={n} aria-label={plural(n,'star')} aria-pressed={n<=s.rating} onClick={()=>save('rate',{id:s.id,rating:n},'Thanks for rating this class')}>★</button>)}</div>}</div>)}{rows.some(s=>s.status==='Confirmed')&&<small>“Awaiting check-in” means your coach hasn’t marked attendance yet.</small>}</>
}
function Member(){
 const {user:u,active,history,sessions,requests,coaches,events,challenges,settings}=useStudio(),[tab,set]=useState('Upcoming'),[all,expand]=useState(false)
 const m=history[0],frozen=m?.status==='frozen',now=Date.now(),future=(s:Row)=>Date.parse(s.starts)>now
 const attended=sessions.filter(s=>s.status==='Attended'),count=attended.filter(s=>day(s.starts)>=shift(day(),-29)).length
 const mine=sessions.filter(s=>s.status),lists:Record<string,Row[]>={
 Upcoming:mine.filter(s=>s.status==='Confirmed'&&future(s)&&!s.cancelled),Waitlisted:mine.filter(s=>s.status==='Waitlisted'&&future(s)&&!s.cancelled),
 Past:mine.filter(s=>!future(s)&&['Attended','No-show','Confirmed','Waitlisted'].includes(s.status)).reverse(),Cancelled:mine.filter(s=>['Cancelled','Expired'].includes(s.status)).reverse()}
 const visits=requests.filter(r=>r.kind==='Private training'&&['Pending','Approved'].includes(r.status)&&future(r)).sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts))
 const rows=lists[tab],held=lists.Upcoming.length+lists.Waitlisted.length+visits.length
 return <><div className="gridCards"><div className="panel stack digital"><small>Membership · FA-{u!.id}</small><div><strong className="planName">{active?.name||(frozen?m.name+' · Frozen':m?'No active plan':'No plan yet')}</strong>
 <p>{active?(active.left==null?'Unlimited classes':plural(active.left,'class credit')+' left')+(active.privateLeft?' · '+plural(active.privateLeft,'private session'):'')+' · Ends '+fmt(active.ends,{day:'numeric',month:'short',year:'numeric'}):frozen?'Time is paused. Resume to book classes again.':m?'Your '+m.name+' plan has ended. Choose a plan to keep training.':'Start with a free class or choose a plan.'}</p></div>
 <div className="row">{frozen?<button className="btn" onClick={()=>save('resume',{},'Membership resumed')}>Resume membership</button>:<Go to="/memberships">{active?'Change plan':'Choose a plan'}</Go>}{active&&<Confirm label="Freeze" title="Freeze your membership?" yes="Freeze" run={()=>save('freeze',{},'Membership frozen')}>You can’t make new bookings while frozen. The time is added back when you resume. Classes you’ve already booked stay booked.</Confirm>}{(active||frozen)&&<Confirm danger label="End plan" title="End your membership?" yes="End membership" run={()=>save('end',{},'Membership ended')}>{held?'This also cancels your '+plural(held,'upcoming booking')+'. ':''}Your plan stops today and unused credits are lost. This can’t be undone.</Confirm>}</div></div>
 <div className="panel stack"><div className="line"><small>30-day goal</small><Link className="textLink flat" to="/dashboard?tab=Account">Change goal</Link></div><div><strong className="planName">{count} of {plural(u!.goal,'class')}</strong><div className="meter" role="img" aria-label={count+' of '+u!.goal+' classes'}><i style={{width:Math.min(count/u!.goal*100,100)+'%'}}/></div></div><p>{count>=u!.goal?'Goal reached. Nice work.':plural(u!.goal-count,'more class')+' to reach your goal.'} {attended.reduce((n,r)=>n+r.minutes,0)} minutes trained so far.</p><div><Link className="textLink flat" to="/dashboard?tab=Progress">See progress and rewards ↗</Link></div></div></div>
 <div className="line"><h2>My classes</h2><Link className="btn" to="/schedule">Book class <ArrowUpRight size={17}/></Link></div>
 <div className="panel stack tight"><div className="tabs">{Object.keys(lists).map(t=><button aria-pressed={tab===t} key={t} onClick={()=>{set(t);expand(false)}}>{t}{lists[t].length>0&&' · '+(lists[t].length+(t==='Upcoming'?visits.length:0))}</button>)}</div>
 {tab==='Upcoming'&&visits.map(r=><div className="line entry" key={'r'+r.id}><div><strong>Private training</strong><small>{fmt(r.starts)} · {time(r.starts)} · {coaches.find(c=>c.id===r.coach)?.name}</small></div><span className={'badge '+(r.status==='Approved'?'good':'')}>{r.status==='Approved'?'Confirmed':'Awaiting approval'}</span><Link className="textLink flat" to="/dashboard?tab=Private+training">Manage</Link></div>)}
 {tab==='Past'?<Past rows={all?rows:rows.slice(0,5)}/>:tab==='Cancelled'?rows.length?(all?rows:rows.slice(0,5)).map(s=><div className="line entry" key={s.id}><div><strong>{s.name}</strong><small>{fmt(s.starts)} · {time(s.starts)}</small></div><span className="badge">{s.status==='Expired'?'Waitlist ended':s.cancelled?'Cancelled by studio':'Cancelled'}</span></div>):<p>No cancelled classes.</p>:(rows.length>0||tab!=='Upcoming'||!visits.length)&&<Sessions rows={rows} empty={tab==='Upcoming'?'You have no classes booked. Find one on the schedule.':'You’re not on any waitlists.'}/>}
 {['Past','Cancelled'].includes(tab)&&rows.length>5&&!all&&<button className="outline" onClick={()=>expand(true)}>Show all {rows.length}</button>}</div>
 <h2>Challenges</h2><div className="challengeList">{Object.keys(settings.badges).map(Number).map(goal=>{
 const c=challenges.find(x=>x.goal===goal)
 return <div key={goal} className="panel stack"><div><strong>{settings.badges[goal]}</strong><small>Attend {plural(goal,'class')} · 100 points</small></div>{c?<><span>{c.progress>=goal?'★ Completed':c.progress+' / '+goal+' since joining'}</span><div className="meter"><i style={{width:Math.min(100,c.progress*100/goal)+'%'}}/></div></>:<button className="outline" onClick={()=>save('challenge',{goal},'Challenge started')}>Join challenge</button>}</div>
 })}</div>
 <div className="formGrid"><div className="panel"><h3>Recent activity</h3>{!events.length&&<p>Nothing yet.</p>}{events.slice(0,5).map(e=><div className="entry" key={e.id}>{e.message}<small>{fmt(e.created)}</small></div>)}{events.length>5&&<Link className="textLink" to="/dashboard?tab=Notifications">See all ↗</Link>}</div><div className="panel"><h3>Plan history</h3>{!history.length&&<p>No plans yet.</p>}{history.map(h=><div className="line entry" key={h.id}><div>{h.name}<small>{fmt(h.starts,{day:'numeric',month:'short',year:'numeric'})} · {h.display_status} · {h.amount?money(h.amount):'Free'}</small></div>{h.amount>0&&<button className="textLink flat" onClick={()=>download('invoice-'+h.id+'.txt',['FORGE Athletics · Sample invoice',h.id,u!.name,h.name,fmt(h.starts),money(h.amount),'Simulation only'].join('\n'))}>Invoice ↓</button>}</div>)}</div></div></>
}
export function Dashboard(){
 const {user}=useStudio(),{search}=useLocation(),[was]=useState(!!user)
 useEffect(()=>{if(!user&&was)scrollTo(0,0)},[user])
 if(!user)return <Navigate to={was?'/':'/login?next='+encodeURIComponent('/dashboard'+search)} replace/>
 return <Portal key={user.id}>{user.role==='member'&&<Member/>}</Portal>
}
