import postgres from 'postgres'
export type Mail={to:string,subject:string,text:string,link:string}
export type Runtime={sql:postgres.Sql,origin:string,send:(mail:Mail)=>Promise<void>}
// Node reads its settings from the environment at first use. On Cloudflare, worker.ts provides them.
let current:Runtime|undefined
export const provide=(values:Runtime)=>{current=values}
export const printMail=async(mail:Mail)=>console.log('Local mail for',mail.to,mail.link)
export function runtime():Runtime{
 if(current)return current
 const url=process.env.DATABASE_URL
 if(!url?.match(/^postgres(ql)?:\/\//))throw Error('Set a PostgreSQL DATABASE_URL')
 return current={sql:postgres(url,{connection:{timezone:'Asia/Kolkata'}}),origin:process.env.WEB_ORIGIN||'http://127.0.0.1:5175',send:printMail}
}
export const sql=new Proxy(function(){} as unknown as postgres.Sql,{
 apply:(_,__,args)=>(runtime().sql as any)(...args),
 get:(_,key)=>{const client=runtime().sql as any,value=client[key];return typeof value==='function'?value.bind(client):value}
})
