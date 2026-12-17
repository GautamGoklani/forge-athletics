import {createServer,request} from 'node:http'
import {gzipSync} from 'node:zlib'
import {readFileSync,readdirSync} from 'node:fs'
import {extname} from 'node:path'
const root='apps/web/dist/'
const files=new Map()
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.xml':'application/xml','.txt':'text/plain'}
for(const file of readdirSync(root,{recursive:true})){
 const type=types[extname(file)]
 if(!type)continue
 const bytes=readFileSync(root+file)
 files.set('/'+file.replaceAll('\\','/'),{type,bytes,gzip:type==='image/webp'?null:gzipSync(bytes)})
}
createServer((req,res)=>{
 const url=req.url.split('?')[0]
 if(url.startsWith('/api/')){
 const upstream=request({hostname:'127.0.0.1',port:Number(process.env.API_PORT||8789),path:req.url,method:req.method,headers:req.headers},reply=>{
 res.writeHead(reply.statusCode,reply.headers);reply.pipe(res)
 })
 upstream.on('error',()=>{res.writeHead(502);res.end()})
 req.pipe(upstream);return
 }
 const file=files.get(url)||(!extname(url)&&files.get('/index.html'))
 if(!file){res.writeHead(404);res.end();return}
 const compressed=file.gzip&&req.headers['accept-encoding']?.includes('gzip')
 const content=compressed?file.gzip:file.bytes
 res.setHeader('Content-Type',file.type)
 res.setHeader('Vary','Accept-Encoding')
 if(compressed)res.setHeader('Content-Encoding','gzip')
 res.setHeader('Content-Length',content.length)
 res.setHeader('Cache-Control',url.startsWith('/assets/')?'public, max-age=31536000, immutable':file.type.startsWith('image/')?'public, max-age=86400':'no-cache')
 res.end(content)
}).listen(Number(process.env.WEB_PORT||5175),'127.0.0.1')
