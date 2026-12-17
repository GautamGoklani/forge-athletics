import {EventEmitter} from 'node:events'
// @ts-ignore Provided by the Cloudflare runtime.
import {connect} from 'cloudflare:sockets'
/**
 * A socket for the PostgreSQL driver on Cloudflare. The driver's own socket receives 4 KB at a time, and handling
 * each piece is most of the CPU used by a large reply. This one reads into a 128 KB buffer instead.
 */
export async function socket({host,port}:{host:string[],port:number[]}){
 const raw=connect({hostname:host[0],port:port[0]}),writer=raw.writable.getWriter(),reader=raw.readable.getReader({mode:'byob'})
 await raw.opened
 const out=Object.assign(new EventEmitter(),{
 readyState:'open',
 write:(data:Uint8Array,done?:()=>void)=>{writer.write(data).then(done,fail);return true},
 end:(data?:Uint8Array)=>{(data?writer.write(data):Promise.resolve()).then(()=>raw.close()).catch(()=>{}).finally(closed)},
 destroy:()=>{raw.close().catch(()=>{});closed()},
 setKeepAlive(){},pause(){},resume(){}
 })
 function closed(){if(out.readyState==='closed')return;out.readyState='closed';out.emit('close')}
 function fail(e:unknown){if(out.readyState==='closed')return;out.emit('error',e);closed()}
 async function read(){
 let buffer=new ArrayBuffer(131072)
 try{for(;;){
 const {value,done}=await reader.read(new Uint8Array(buffer))
 if(done)return closed()
 out.emit('data',Buffer.from(value))
 buffer=value.buffer
 }}catch(e){fail(e)}
 }
 // Start after the driver has attached its listeners.
 setTimeout(read)
 return out
}
