import {timingSafeEqual} from 'node:crypto'
import postgres from 'postgres'
import {createApi} from './app'
import {tidy} from './db'
import {socket} from './socket'
import {mailer} from './mail'
import {provide,runtime} from './runtime'
type Stub={fetch:(request:Request|string)=>Promise<Response>}
export type Env={
 HYPERDRIVE:{connectionString:string},
 STUDIO:{idFromName:(name:string)=>unknown,get:(id:unknown,options?:{locationHint:string})=>Stub},
 DB_REGION?:string,WEB_ORIGIN?:string,PROXY_KEY?:string,RESEND_API_KEY?:string,MAIL_FROM?:string
}
/** The site on Vercel forwards /api here, so every visitor arrives from a Vercel address. The shared key proves that the
 request came through it, and only then is the visitor address it reports used for throttling. In tests
 visitors could sometimes fake X-Forwarded-For and X-Vercel-Forwarded-For through Vercel, but never X-Vercel-Proxied-For. */
let proxyKey:string|undefined
const proxied=(key?:string)=>{
 if(!proxyKey||!key)return false
 const a=Buffer.from(key),b=Buffer.from(proxyKey)
 return a.length===b.length&&timingSafeEqual(a,b)
}
const api=createApi(c=>(proxied(c.req.header('X-Proxy-Key'))&&c.req.header('X-Vercel-Proxied-For'))||c.req.header('CF-Connecting-IP')||'local')
/**
 * The API runs in one Durable Object, because a plain Worker must reconnect to the database on every request
 * and connecting alone can use up the free plan's 10 ms. Idle connections close after a minute so it can sleep.
 */
export class Studio{
 constructor(_:unknown,private env:Env){
 proxyKey=env.PROXY_KEY
 provide({sql:postgres(env.HYPERDRIVE.connectionString,{max:3,idle_timeout:60,fetch_types:false,socket} as postgres.Options<{}>),origin:env.WEB_ORIGIN||'http://127.0.0.1',send:mailer(env)})
 }
 async fetch(request:Request){
 const url=new URL(request.url)
 if(url.pathname==='/tidy'){await tidy();return new Response('ok')}
 if(!this.env.WEB_ORIGIN)runtime().origin=url.origin
 return api.fetch(request)
 }
}
const studio=(env:Env)=>env.STUDIO.get(env.STUDIO.idFromName('studio'),{locationHint:env.DB_REGION||'apac'})
export default {
 fetch:async(request:Request,env:Env)=>new URL(request.url).pathname.startsWith('/api/')?studio(env).fetch(request):new Response('Not found',{status:404}),
 /** Adds the next day to the schedule and removes finished demos. */
 scheduled:async(_:unknown,env:Env)=>{const r=await studio(env).fetch('http://studio/tidy');if(!r.ok)throw Error('Scheduled job failed')}
}
