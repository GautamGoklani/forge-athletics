import {it,expect} from 'vitest'
import {day,shift,time,slug} from '../apps/web/src/ui'
import {requireRule} from '../apps/api/booking'
it('changes training day at midnight in India',()=>{
 expect(day('2026-12-31T18:29:59Z')).toBe('2026-12-31')
 expect(day('2026-12-31T18:30:00Z')).toBe('2027-01-01')
 expect(time('2026-12-31T18:30:00Z')).toBe('00:00')
})
it('handles leap years',()=>expect(shift('2028-03-01',-1)).toBe('2028-02-29'))
it('creates class paths',()=>expect(slug('Strength & Conditioning')).toBe('strength-conditioning'))
it('rejects invalid operations',()=>expect(()=>requireRule(false,'Denied')).toThrow('Denied'))
it('account links are emailed, and never printed on a public address',async()=>{
 const {mailer}=await import('../apps/api/mail'),mail={to:'a@example.com',subject:'Hi',text:'Text',link:'https://forge.example/reset?code=secret'}
 const sent:any[]=[],lines:string[]=[],real={fetch:globalThis.fetch,log:console.log,error:console.error}
 globalThis.fetch=(async(url:any,init:any)=>{sent.push([url,init]);return new Response('{}',{status:sent.length>1?500:200})}) as typeof fetch
 console.log=console.error=(...a:any[])=>{lines.push(a.join(' '))}
 try{
 await mailer({})(mail)
 expect(sent).toHaveLength(0)
 expect(lines.join()).not.toContain('secret')
 const send=mailer({RESEND_API_KEY:'key',MAIL_FROM:'Forge <hi@example.com>'})
 await send(mail)
 expect(JSON.parse(sent[0][1].body)).toEqual({from:'Forge <hi@example.com>',to:['a@example.com'],subject:'Hi',text:'Text'})
 await expect(send(mail)).rejects.toThrow('500')
 }finally{globalThis.fetch=real.fetch;console.log=real.log;console.error=real.error}
})
