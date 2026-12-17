import {serve} from '@hono/node-server'
import {getConnInfo} from '@hono/node-server/conninfo'
import {Hono} from 'hono'
import {compress} from 'hono/compress'
import {createApi} from './app'
import {tidy} from './db'
import {setup} from './migrate'
const server=new Hono()
// Hosts such as Cloudflare compress responses themselves, so only the local server does it.
server.use('*',compress())
server.route('/',createApi(c=>getConnInfo(c).remote.address||'local'))
await setup()
setInterval(()=>tidy().catch(console.error),86400000).unref()
serve({fetch:server.fetch,hostname:'127.0.0.1',port:Number(process.env.API_PORT||8789)},()=>console.log('FORGE API ready'))
