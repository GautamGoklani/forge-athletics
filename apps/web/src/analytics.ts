/** Vercel Web Analytics. The script follows page changes by itself and is only served on the hosted site. */
type Event={type:string,url:string}
/** Reset, verification, invite and check-in links contain codes that open accounts or bookings, so they never leave the site. */
export function clean(event:Event):Event{
 const url=new URL(event.url)
 return {...event,url:url.origin+url.pathname.replace(/^\/check-in\/.+/,'/check-in/pass')}
}
export function analytics(){
 if(['localhost','127.0.0.1'].includes(location.hostname))return
 const w=window as any
 w.va=w.va||((...args:unknown[])=>{(w.vaq=w.vaq||[]).push(args)})
 w.va('beforeSend',clean)
 const script=document.createElement('script')
 script.src='/_vercel/insights/script.js'
 script.defer=true
 document.head.append(script)
}
