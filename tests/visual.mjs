import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 p.setDefaultNavigationTimeout(90000);p.on('pageerror',console.error);p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250))})
 await p.goto('http://127.0.0.1:'+(process.env.WEB_PORT||5175)+'/')
 await p.locator('h1').waitFor({timeout:15000})
 await p.locator('.next').waitFor();await p.waitForTimeout(500)
 for(const [w,h,file] of [[1440,900,'home'],[390,844,'mobile']]){
 await p.setViewportSize({width:w,height:h})
 await p.screenshot({path:'docs/'+file+'.png'})
 }
 for(const route of ['schedule','memberships','demo','classes/strength-conditioning','trainers','studio','signup']){
 await p.goto('http://127.0.0.1:'+(process.env.WEB_PORT||5175)+'/'+route)
 await p.locator('h1').first().waitFor()
 console.log(route,await p.evaluate(()=>document.body.scrollWidth))
 if(route==='schedule'){
 await p.locator('.pick>button').first().click()
 await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter')
 await p.locator('.toolbar button.row').click()
 await p.screenshot({path:'docs/calendar.png'})
 await p.keyboard.press('Escape')
 }
 }
}finally{await browser.close()}

