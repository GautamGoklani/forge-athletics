import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try{
for(const w of [1440,390]){
const p=await browser.newPage({viewport:{width:w,height:840}})
await p.addInitScript(()=>{new PerformanceObserver(l=>window.lcp=l.getEntries().at(-1).startTime).observe({type:'largest-contentful-paint',buffered:true})})
await p.goto('http://127.0.0.1:'+(process.env.WEB_PORT||5175)+'/',{timeout:90000})
await p.locator('h1').waitFor()
await p.waitForTimeout(1600)
console.log(w,await p.evaluate(()=>{const r=performance.getEntriesByType('resource')
return {requests:r.length,kb:Math.round(r.reduce((n,x)=>n+x.transferSize,0)/1024),lcp:Math.round(window.lcp),fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),hero:r.filter(x=>x.name.includes('/images/run')).map(x=>[x.startTime,x.responseEnd,x.transferSize]),api:r.filter(x=>x.name.includes('/api/')).map(x=>[x.startTime,x.responseEnd,x.transferSize])}}))
await p.close()
}
}finally{await browser.close()}
