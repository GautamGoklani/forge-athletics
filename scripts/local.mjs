import fs from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import net from 'node:net'
import postgres from 'postgres'
import {setTimeout as wait} from 'node:timers/promises'
fs.mkdirSync('.local',{recursive:true})
const file='.local/forge-pids.json'
const ids=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{}
const save=()=>fs.writeFileSync(file,JSON.stringify(ids))
const stop=process.argv.includes('--stop')
const bin='.local/@embedded-postgres/windows-x64/native/bin/'
function start(name,cmd,args){
 const fd=fs.openSync('.local/'+name+'.log','a')
 const p=spawn(cmd,args,{windowsHide:true,detached:true,stdio:['ignore',fd,fd]})
 p.unref();ids[name]=p.pid;save()
}
function check(port){return new Promise(resolve=>{
 const s=net.connect(port,'127.0.0.1',()=>{s.end();resolve(true)})
 s.on('error',()=>resolve(false))
})}
async function ready(port,path,test){
 for(let i=0;i<100;i++){
 try{if(test(await (await fetch('http://127.0.0.1:'+port+path)).text()))return}catch{}
 await wait(300)
 }
 throw Error('Could not verify FORGE on port '+port+'. Check .local logs.')
}
if(stop){
 for(const key of ['web','api','db']){
 if(!ids[key])continue
 if(key==='db'){
 if(fs.existsSync('.local/data/postmaster.pid')&&parseInt(fs.readFileSync('.local/data/postmaster.pid','utf8'))===ids.db){
 const p=spawn(bin+'pg_ctl.exe',['stop','-m','fast','-D','.local/data'],{windowsHide:true,stdio:'inherit'})
 await new Promise(resolve=>p.on('exit',resolve))
 }
 }else{
 const url=key==='api'?'http://127.0.0.1:8789/api/health':'http://127.0.0.1:5175/'
 const body=await fetch(url).then(r=>r.text()).catch(()=>'')
 if(body.includes(key==='api'?'"service":"forge"':'FORGE Athletics'))try{process.kill(ids[key])}catch{}
 }
 delete ids[key];save()
 }
 process.exit()
}
if(!fs.existsSync('.env'))throw Error('Set DATABASE_URL in .env first')
process.loadEnvFile()
const url=new URL(process.env.DATABASE_URL)
if(url.hostname==='127.0.0.1'&&url.port==='5440'&&!await check(5440)){
 if(!fs.existsSync(bin+'postgres.exe')||!fs.existsSync('.local/data/PG_VERSION'))throw Error('Start your PostgreSQL instance or configure DATABASE_URL.')
 start('db',bin+'postgres.exe',['-D','.local/data','-p','5440','-h','127.0.0.1'])
 for(let n=0;n<80&&!await check(5440);n++)await wait(300)
}
const db=postgres(process.env.DATABASE_URL)
for(let i=0;i<120;i++){
 try{await db`select 1`;break}catch(e){if(i===119||!['57P03','ECONNREFUSED'].includes(e.code))throw e;await wait(500)}
}
await db.end()
if(!await check(8789))start('api',process.execPath,['--env-file=.env','--import','tsx','apps/api/index.ts'])
await ready(8789,'/api/health',s=>s.includes('"service":"forge"'))
if(!await check(5175)){
 if(process.argv.includes('--dev'))start('web',process.execPath,['node_modules/vite/bin/vite.js','apps/web'])
 else{
 const inputs=['apps/web/index.html','apps/web/vite.config.ts','package.json',...['apps/web/src','apps/web/public','packages/shared'].flatMap(root=>fs.readdirSync(root,{recursive:true}).map(name=>root+'/'+name))]
 const output='apps/web/dist/index.html'
 if(!fs.existsSync(output)||inputs.some(f=>fs.statSync(f).mtimeMs>fs.statSync(output).mtimeMs)){
 const build=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build','apps/web'],{windowsHide:true,encoding:'utf8',maxBuffer:4000000})
 fs.writeFileSync('.local/build.log',build.stdout+build.stderr)
 if(build.status!==0)throw Error('Web build failed. See .local/build.log')
 }
 start('web',process.execPath,['scripts/preview.mjs'])
 }
}
await ready(5175,'/',s=>s.includes('FORGE Athletics'))
console.log('FORGE Athletics http://127.0.0.1:5175/ · API http://127.0.0.1:8789/api/health')
