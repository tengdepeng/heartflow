import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath:'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless:true, args:['--no-sandbox','--disable-gpu'] })
const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
const pg = await ctx.newPage(); await pg.setViewport({width:1440,height:1000})
await pg.goto('http://localhost:1025/#/goals',{waitUntil:'networkidle0',timeout:45000})
await new Promise(r=>setTimeout(r,1800))
console.log(JSON.stringify(await pg.evaluate(()=>{
  const out=[]
  for (const el of document.querySelectorAll('.checkin-panel')) {
    const st=getComputedStyle(el)
    out.push({ cls:el.className, bg:st.backgroundColor, glassVar:getComputedStyle(document.documentElement).getPropertyValue('--glass-bg') })
  }
  const sub=Array.from(document.querySelectorAll('.panel-subtitle')).slice(0,4).map(e=>{
    const anc=[]; let n=e.parentElement
    while(n && anc.length<4){ anc.push(n.className||n.tagName); n=n.parentElement }
    return { txt:(e.textContent||'').slice(0,12), color:getComputedStyle(e).color, anc:anc.map(String).join(' < ') }
  })
  return { panels: out, subtitles: sub, count: document.querySelectorAll('.checkin-panel').length }
}),null,1))
await b.close()
