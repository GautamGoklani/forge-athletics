import {Finder} from './club'
import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Link,NavLink,Routes,Route,useLocation,useParams} from 'react-router-dom'
import {QueryClientProvider,useQuery} from '@tanstack/react-query'
import {Toaster} from 'sonner'
import {Menu,X,ArrowUpRight} from 'lucide-react'

import {client,Context,load,Go,save,slug,Title,fmt,time,Theme,useDark,useStudio} from './ui'
import {Home,Plans,Detail,Catalog,FAQ,Studio} from './public'
const Account=React.lazy(()=>import('./account').then(m=>({default:m.Auth})))
const Dashboard=React.lazy(()=>import('./account').then(m=>({default:m.Dashboard})))
const Demo=React.lazy(()=>import('./account').then(m=>({default:m.Demo})))
import {Schedule} from './schedule'
import {analytics} from './analytics'
import './club.css'
import './responsive.css'
import './theme.css'
function Brand(){return <Link to="/" aria-label="Forge Athletics home" className="brand"><img width="44" height="40" alt="" src="/forge.svg"/><div>FORGE<small>ATHLETICS</small></div></Link>}
const links=[['/','Home'],['/classes','Classes'],['/schedule','Schedule'],['/trainers','Trainers'],['/memberships','Memberships'],['/studio','Studio']]
const titles:Record<string,string>={classes:'Classes',schedule:'Class schedule',trainers:'Coaches',memberships:'Memberships',studio:'The studio',login:'Sign in',signup:'Create account',forgot:'Reset password',reset:'Set password',verify:'Verify email',demo:'Demo dashboards',dashboard:'Dashboard','check-in':'Coach check-in'}
function CheckIn(){
 const {user,programmes}=useStudio(),{pass}=useParams(),staff=user?.role==='trainer'||user?.role==='admin'
 const {data,error,refetch}=useQuery({queryKey:['pass',pass,user?.id],enabled:staff,retry:false,queryFn:async()=>{const r=await fetch('/api/checkin/'+pass),b=await r.json();if(!r.ok)throw Error(b.error);return b}})
 return <section className="wrap narrow stack"><Title main tag="Staff">Coach check-in</Title>
 {!staff?<><p>{user?'Only trainers and admins can check members in.':'Sign in with a staff account to check this member in.'}</p>{!user&&<div><Go to={'/login?next='+encodeURIComponent('/check-in/'+pass)}>Sign in</Go></div>}</>:error?<p role="alert">{(error as Error).message}</p>:!data?<p>Loading pass…</p>:
 <div className="panel stack"><small>Member</small><strong>{data.name}</strong><div>{programmes.find(p=>p.id===data.programme)?.name}<br/>{fmt(data.starts)} · {time(data.starts)} · {data.room}</div>
 {data.cancelled||data.status==='Cancelled'?<p>This booking was cancelled.</p>:data.status==='Attended'?<p className="green">✓ Checked in</p>:data.status==='Confirmed'?<><p>Check-in opens 15 minutes before class and closes 1 hour after it starts.</p><button className="btn" onClick={async()=>{if(await save('checkin',{pass},data.name+' is checked in'))refetch()}}>Confirm attendance</button></>:<p>Booking status: {data.status}</p>}</div>}</section>
}
function App(){
 const [page]=useState(document.title),dark=useDark()
 const {pathname}=useLocation(),[open,set]=useState(false),[scroll,scrolled]=useState(false)
 const {data,isError,refetch}=useQuery({queryKey:['studio'],queryFn:load,staleTime:15000,refetchInterval:['/schedule','/dashboard','/'].includes(pathname)?30000:false,retry:1})
 useEffect(()=>{window.scrollTo(0,0);set(false)},[pathname])
 const [,area,item]=pathname.split('/')
 const named=item&&[...(data?.programmes||[]),...(data?.coaches||[])].find(r=>slug(r.name)===item)?.name
 useEffect(()=>{document.title=pathname==='/'?page:(named||titles[area]||'Page not found')+' | FORGE Athletics'},[pathname,named])
 useEffect(()=>{const change=()=>scrolled(scrollY>35);addEventListener('scroll',change);return()=>removeEventListener('scroll',change)},[])
 if(!data&&(isError||pathname!=='/'))return <section className="wrap"><Brand/>{isError?<div className="stack narrow"><h1 className="title">We can’t reach the studio</h1><p>Check your connection, then try again.</p><div><button className="btn" onClick={()=>refetch()}>Try again</button></div></div>:<div className="loading"/>}</section>
 const role=data?.user?.role,cta=!role?['/memberships','Join now']:role==='member'?['/schedule','Book a class']:null
 return <Context.Provider value={data??({coaches:[],programmes:[]} as unknown as React.ContextType<typeof Context>)}><header className={pathname!=='/'||scroll||open?'solid':''} onKeyDown={e=>{if(e.key==='Escape')set(false)}}><Brand/><nav className={open?'visibleNav':''}>{links.map(([url,name])=><NavLink onClick={()=>set(false)} key={url} to={url}>{name}</NavLink>)}{cta&&<Link className="mobileOnly" to={cta[0]} onClick={()=>set(false)}>{cta[1]}</Link>}{!role&&<Link className="mobileOnly" to="/demo">Demo</Link>}<Theme className="mobileOnly themeRow" label/></nav>
 <div className="row"><Finder/><Theme className="themeTop"/><Link to={role?'/dashboard':'/login'}>{role?'Dashboard':'Sign in'}</Link>{cta&&<Link className="btn" to={cta[0]}>{cta[1]} <ArrowUpRight size={17}/></Link>}<button className="mobileOnly" aria-label="Menu" aria-expanded={open} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button></div></header>
 {data?.settings.announcement&&<div className="announcement">{data.settings.announcement}</div>}<main className={pathname!=='/'?'internal':''}><React.Suspense fallback={<div className="wrap">Loading…</div>}><Routes>
 <Route path="/" element={<Home ready={!!data}/>}/><Route path="/classes" element={<Catalog key="c"/>}/><Route path="/classes/:slug" element={<Detail key="c"/>}/><Route path="/trainers" element={<Catalog key="t" trainers/>}/><Route path="/trainers/:slug" element={<Detail key="t" trainer/>}/><Route path="/schedule" element={<Schedule/>}/><Route path="/memberships" element={<><Plans main/><FAQ/></>}/><Route path="/studio" element={<><Studio main/><FAQ/></>}/><Route path="/check-in/:pass" element={<CheckIn/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="/demo" element={<Demo/>}/>
 {['login','signup','forgot','reset','verify'].map(mode=><Route key={mode} path={'/'+mode} element={<Account key={mode} mode={mode}/>}/>)}
 <Route path="*" element={<section className="wrap"><Title main tag="404">Page not found</Title><p>The page may have moved, or the link may be wrong.</p><div className="row"><Go to="/">Back home</Go><Go to="/schedule" ghost>See the schedule</Go></div></section>}/></Routes></React.Suspense></main>
 <footer className="wrap"><div className="line"><Brand/><Go to="/demo" ghost>Explore demo dashboards</Go></div><div className="line">{links.slice(1).map(([url,name])=><Link key={url} to={url}>{name}</Link>)}<small>© 2026 Forge Athletics · Fictional portfolio studio</small></div></footer>
 <div id="toasts" popover="manual"><Toaster theme={dark?'dark':'light'} richColors position="bottom-center"/></div></Context.Provider>
}
analytics()
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><App/></BrowserRouter></QueryClientProvider>)
