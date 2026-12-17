import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 const p=await browser.newPage({reducedMotion:'reduce'})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 p.setDefaultTimeout(60000)
 const root='http://127.0.0.1:'+(process.env.WEB_PORT||5175)+'/'
 async function widths(route){
 for(const width of [320,375,390,768,1024,1280,1440,1920]){
 await p.setViewportSize({width,height:width<700?844:900})
 const bad=await p.evaluate(()=>[document.documentElement.scrollWidth,...Array.from(document.images).filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)])
 if(bad[0]>width||bad.length>1)errors.push([route,width,bad])
 if([320,390,768,1024,1440].includes(width))await p.screenshot({path:'.local/'+route+width+'.png'})
 }
 }
 await p.goto(root)
 await p.locator('.next').waitFor()
 await widths('home')
 for(const path of ['schedule','classes','memberships','studio','login']){
 await p.goto(root+path);await p.locator('h1').first().waitFor();await widths(path)
 }
 for(const role of ['member','trainer','admin']){
 await p.goto(root+'demo');await p.getByRole('button',{name:new RegExp('^'+role,'i')}).click()
 await p.locator('.portal .deskHead').waitFor()
 await widths(role)
 for(const item of await p.locator('.rail button').all()){
 await item.click()
 await p.setViewportSize({width:320,height:800})
 if(await p.evaluate(()=>document.body.scrollWidth>320))errors.push([role,await item.textContent()])
 }
 }
 console.log(JSON.stringify(errors))
}finally{await browser.close()}
