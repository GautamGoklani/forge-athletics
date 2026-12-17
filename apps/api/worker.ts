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
 DB_REGION?:string,WEB_ORIGIN?:string,RESEND_API_KEY?:string,MAIL_FROM?:string
}
const api=createApi(c=>c.req.header('CF-Connecting-IP')||'local')
/**
 * The API runs in one Durable Object, because a plain Worker must reconnect to the database on every request
 * and connecting alone can use up the free plan's 10 ms. Idle connections close after a minute so it can sleep.
 */
export class Studio{
 constructor(_:unknown,private env:Env){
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
