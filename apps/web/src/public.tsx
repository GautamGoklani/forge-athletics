import {Hero,Next,Favourite,ClubStats} from './club'
import {price,planDays} from '../../../packages/shared/rules'
import React,{useState} from 'react'
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom'
import {ArrowRight,ArrowUpRight,Plus,Minus} from 'lucide-react'

import {useStudio,photo,slug,Title,Go,Modal,Pick,Row,money,save,plural,fmt} from './ui'
import {Schedule,Sessions} from './schedule'
export function Catalog({trainers=false,preview=false}:{trainers?:boolean,preview?:boolean}){
 const studio=useStudio(),programmes=studio.programmes.filter(p=>!p.archived),coaches=studio.coaches.filter(c=>!c.archived)
 const [filter,set]=useState('All')
 const list=trainers?coaches:programmes
 const shown=list.filter(r=>filter==='All'||(trainers?programmes.some(p=>p.coach===r.id&&p.name===filter):r.intensity===filter)).slice(0,preview?4:undefined)
 return <section id={trainers?'coaches':'training'} className={'wrap '+(trainers?'paper':'')}>
 <Title main={!preview} tag={trainers?'The coaching team':'Training programmes'}>{trainers?'Meet the coaches':'Find your class'}</Title>
 {!preview&&<Pick label={trainers?'Specialisation':'Intensity'} options={['All',...new Set(programmes.map(p=>trainers?p.name:p.intensity))]} value={filter} change={set}/>}
 <div className="gridCards">{shown.map(r=><Link className="tile" key={r.id} to={(trainers?'/trainers/':'/classes/')+slug(r.name)}><img loading="lazy" src={photo(r.image)} alt=""/><ArrowUpRight/><div><small>{trainers?programmes.filter(p=>p.coach===r.id).map(p=>p.name).join(', ')||'Private coaching':r.minutes+' min · '+r.intensity+' intensity'}</small><h3>{r.name}</h3></div></Link>)}</div>
 {preview&&<Go to={trainers?'/trainers':'/classes'}>{trainers?'All coaches':'All classes'}</Go>}</section>
}
export function Detail({trainer=false}){
 const {programmes,coaches,sessions,plans,user}=useStudio(),{slug:id}=useParams()
 const item=(trainer?coaches:programmes).find(r=>!r.archived&&slug(r.name)===id)
 if(!item)return <section className="wrap"><Title main tag={trainer?'Coaches':'Classes'}>{trainer?'Coach not found':'Class not found'}</Title><p>This page is no longer listed.</p><Go to={trainer?'/trainers':'/classes'}>{trainer?'See all coaches':'See all classes'}</Go></section>
 const coach=trainer?item:coaches.find(c=>c.id===item.coach)!
 const ask='/dashboard?tab=Private+training&coach='+item.id
 return <><section className="wrap split detail"><img className="square" src={photo(item.image)} alt={item.name}/><div>
 <Title main tag={trainer?'Coach profile':item.minutes+' min · '+item.intensity+' intensity'}>{item.name}</Title><p>{item.bio||item.description}</p>
 {trainer?<><p>{item.experience!=null&&<>{plural(item.experience,'year')} of coaching<br/></>}Private sessions by appointment.</p>{programmes.filter(p=>!p.archived&&p.coach===item.id).map(p=><Link className="textLink" key={p.id} to={'/classes/'+slug(p.name)}>{p.name} ↗</Link>)}</>:<><p>Equipment provided: {item.gear}<br/>{item.level} · {item.minPlan>1?'Included from the '+plans[item.minPlan]?.name+' plan':'Included in every plan'}<br/>Your coach will adapt the first round to your experience.</p><Link className="textLink" to={'/trainers/'+slug(coach.name)}>Coach {coach.name} ↗</Link></>}
 <div className="row actionsRow"><a href="#upcoming" className="btn">See class times <ArrowRight/></a>{trainer&&(!user||user.role==='member')&&<Go ghost to={user?ask:'/login?next='+encodeURIComponent(ask)}>Request a private session</Go>}<Favourite item={item} trainer={trainer}/></div></div></section>
 <section id="upcoming" className="wrap"><Title tag="Bengaluru · IST">Coming up</Title><Sessions rows={sessions.filter(r=>!r.cancelled&&Date.parse(r.starts)>Date.now()&&(trainer?r.coach:r.programme)===item.id).slice(0,6)} empty="No classes are scheduled yet. Check back soon."/><Go to="/schedule">Full schedule</Go></section><FAQ/></>
}
export function Plans({main=false}:{main?:boolean}){
 const [params]=useSearchParams()
 const {plans,user,history,active,settings}=useStudio(),[months,set]=useState([1,3,12].includes(Number(params.get('months')))?Number(params.get('months')):1),[plan,choose]=useState<Row|undefined>(plans.find(p=>String(p.id)===params.get('plan'))),[coupon,code]=useState('')
 const nav=useNavigate()
 const then=params.get('then')?.startsWith('/schedule')?params.get('then')!:'',link='plan='+plan?.id+'&months='+months+'&next=/memberships'+(then&&'&then='+encodeURIComponent(then))
 const discount=settings.offers[coupon]||0,wrong=!!coupon&&!discount
 const total=(p:Row)=>price(p.price,months,discount)
 const each=(p:Row)=>price(p.price,months,0)
 const staff=user&&user.role!=='member',current=active||(history[0]?.status==='frozen'?history[0]:undefined)
 return <section className="wrap"><Title main={main} tag="Memberships">Choose your pace</Title>
 <div className="tabs">{[1,3,12].map((n,i)=><button key={n} aria-pressed={n===months} onClick={()=>set(n)}>{['Monthly','Quarterly · save 10%','Annual · save 20%'][i]}</button>)}</div>
 <div className="gridCards">{plans.slice(1).map(p=>{const mine=current?.plan===p.id;return <div key={p.id} className={'panel stack '+(p.id===2?'featured':'')}><small>{mine?'Your current plan':p.id===2?'Recommended':'Membership'}</small><h3>{p.name}</h3><div><strong>{money(each(p))}</strong><small>for {planDays(months)} days{months>1&&' · save '+money(p.price*months-each(p))}</small></div><span>{p.credits?p.credits+' classes every 30 days':'Unlimited classes'}<br/>{p.pt?plural(p.pt,'private session')+' every 30 days':'Group classes only'}<br/>{p.credits?'About '+money(Math.round(each(p)/(p.credits*months)))+' per class':'Best if you train most days'}</span>{!staff&&<button className="outline" onClick={()=>choose(p)}>{mine?'Renew plan':current?'Switch plan':'Join now'} <ArrowUpRight size={16}/></button>}</div>})}</div>
 <p>Every plan includes all classes, equipment and coaching.</p>
 {staff?<Go to="/dashboard">Open staff dashboard</Go>:!history.length&&<button className="btn" onClick={()=>choose(plans[0])}>Try a free class <ArrowUpRight/></button>}
 {plan&&!staff&&<Modal title={plan.id?plan.name:'Free trial class'} close={()=>{choose(undefined);code('')}}>
 <p>{plan.id?planDays(months)+' days of membership. This is a simulated checkout, so no payment is taken.':'One free class, to use within seven days.'}</p>
 {current&&<p className="note">This replaces your {current.name} plan today. {current.ends&&'It runs until '+fmt(current.ends,{day:'numeric',month:'short',year:'numeric'})+', and '}unused time and credits don’t carry over. Your booked classes stay booked.</p>}
 {!user?<><Go to={'/signup?'+link}>Create account</Go><Go ghost to={'/login?'+link}>Sign in</Go></>:<>
 {!!plan.id&&<label>Offer code<input placeholder="Optional" aria-invalid={wrong} value={coupon} onChange={e=>code(e.target.value.trim().toUpperCase())}/>{wrong?<span className="error" role="alert">This code isn’t valid.</span>:!!discount&&<span className="green">{discount}% off applied</span>}</label>}
 <button className="btn" disabled={wrong} onClick={async()=>{if(await save('plan',{plan:plan.id,months,coupon},plan.id?'Membership active':'Free trial active'))nav(then||'/dashboard')}}>{plan.id?'Activate · '+money(total(plan)):'Start free trial'}</button></>}
 </Modal>}</section>
}
export function FAQ(){
 const [index,set]=useState(-1),{settings}=useStudio()
 const questions=[['Can I try a class first?','Yes. New members can book one class within seven days of starting a free trial.'],['What should I bring?','Bring clean indoor shoes, water and a towel. Mats, gloves and other equipment are provided.'],['When are you open?',(settings?.hours||'')+' at '+(settings?.address||'')+'.'],['How does the waitlist work?','When a place opens, the first eligible member moves into the class automatically and gets a notification. No credit is used until then.'],['Can I cancel a booking?','Yes. Cancel at least two hours before class and your credit is returned. Later than that, the credit is used.'],['Can I pause or end my plan?','Freeze your plan from the dashboard and the lost time is added when you resume. Ending a plan takes effect immediately and cancels your upcoming bookings.']]
 return <section className="wrap"><Title tag="Before you train">Studio FAQ</Title>{questions.map(([q,a],i)=><div className="faq" key={i}><button className="line" aria-expanded={i===index} onClick={()=>set(i===index?-1:i)}>{q}{i===index?<Minus/>:<Plus/>}</button>{i===index&&<p>{a}</p>}</div>)}</section>
}
export function Studio({main=false}:{main?:boolean}){
 const {settings,user}=useStudio();const [img,set]=useState(14)
 const views=['Floor','Group','Spin','Recovery']
 return <section className="wrap paper split"><div><Title main={main} tag="Inside Forge">The studio</Title><p>Two training studios and a strength floor in Indiranagar. Lift in The Yard, then ride, flow or recover in Studio A and Studio B.</p><img loading="lazy" className="strip" src={photo(img)} alt={views[[14,15,4,7].indexOf(img)]+' at the Forge studio'}/><div className="tabs">{[14,15,4,7].map((n,i)=><button key={n} aria-pressed={img===n} onClick={()=>set(n)}>{views[i]}</button>)}</div></div>
 <form className="stack" noValidate onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await save('contact',Object.fromEntries(new FormData(form)),user?'Message sent. Replies appear in your notifications.':'Message sent. We’ll reply by email.'))form.reset()}}><h3>Visit us or ask a question</h3><p>{settings.address}<br/>{settings.hours}</p>{user?<p>Sending as {user.name}</p>:<label>Email<input name="email" type="email" autoComplete="email"/></label>}<label>Message<textarea name="message" rows={4}/></label><button className="btn">Send message <ArrowUpRight/></button></form></section>
}
export function Home({ready}:{ready:boolean}){
 return <><Hero/>{ready?<><Next/><Catalog preview/><ClubStats/><Catalog trainers preview/><Schedule preview/><Studio/><Plans/><section className="wrap paper"><Title tag="Member stories · 10-class challenge">Ten sessions in</Title><p>“I used to skip the weights room. By my tenth session I knew how to set up the rack and had two people to train with.” — Riya, founding member</p><Go to="/memberships">Join the movement</Go></section><FAQ/></>:<div className="loading" aria-label="Loading schedule"/>}</>
}
