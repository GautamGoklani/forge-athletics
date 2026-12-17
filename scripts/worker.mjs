// Runs the Cloudflare Worker on this computer with the local database: pnpm worker
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
if(!process.env.DATABASE_URL)throw Error('Set DATABASE_URL in .env first')
if(!existsSync('apps/web/dist/index.html'))throw Error('Build the site first: pnpm build')
const port=process.env.WORKER_PORT||'8787'
const child=spawn('npx --yes wrangler@4.172.1 dev --ip 127.0.0.1 --port '+Number(port),{shell:true,stdio:'inherit',env:{...process.env,CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE:process.env.DATABASE_URL}})
child.on('exit',code=>process.exit(code??0))
