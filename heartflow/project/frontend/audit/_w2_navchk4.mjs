import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu'] })
const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
const pg = await ctx.newPage()
await pg.setViewport({ width: 1440, height: 1000 })
await pg.goto('http://localhost:1025/#/', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise(x=>setTimeout(x,1500))
const tag = await pg.addStyleTag({ content: '.nav-bar{opacity:1 !important;}' })
await new Promise(x=>setTimeout(x,700))
const o = await pg.evaluate(() => {
  const nb = document.querySelector('.nav-bar')
  return {
    styleTags: document.querySelectorAll('style').length,
    lastStyleText: Array.from(document.querySelectorAll('style')).slice(-2).map(s=>s.textContent.slice(0,80)),
    inlinePrio: nb.style.getPropertyPriority('opacity'),
    inlineVal: nb.style.getPropertyValue('opacity'),
    computed: getComputedStyle(nb).opacity,
    matched: Array.from(document.styleSheets).flatMap(ss=>{ try { return Array.from(ss.cssRules) } catch(e){ return [] } })
      .filter(r=>r.selectorText && r.selectorText.includes('nav-bar') && r.style && r.style.getPropertyValue('opacity')!=='')
      .slice(0,6).map(r=>({sel:r.selectorText, op:r.style.getPropertyValue('opacity'), prio:r.style.getPropertyPriority('opacity')})),
  }
})
console.log(JSON.stringify(o,null,2))
await b.close()
