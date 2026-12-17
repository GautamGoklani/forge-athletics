import {printMail,type Mail} from './runtime'
const isLocal=(link:string)=>['localhost','127.0.0.1'].includes(new URL(link).hostname)
/** Sends through Resend. Without a key, links are printed on a local address only, because they open accounts. */
export function mailer(env:{RESEND_API_KEY?:string,MAIL_FROM?:string}){
 return async(mail:Mail)=>{
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)return isLocal(mail.link)?printMail(mail):console.error('Email is not set up: add RESEND_API_KEY and MAIL_FROM')
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[mail.to],subject:mail.subject,text:mail.text})})
 if(!r.ok)throw Error('Email provider answered '+r.status)
 }
}
