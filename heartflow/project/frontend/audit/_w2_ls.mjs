import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu'] })
const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
const pg = await ctx.newPage()
await pg.setViewport({ width: 1440, height: 1000 })
await pg.goto('http://localhost:1025/#/', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise(r=>setTimeout(r,1500))
const r = await pg.evaluate(() => {
  const ls = {}
  for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(/sidebar|rail|collaps|appear/i.test(k)) ls[k]=localStorage.getItem(k) }
  const shell = document.querySelector('.app-shell')
  return { ls, shellClass: shell ? shell.className : null,
    navClass: (document.querySelector('.nav-bar')||{}).className,
    navOpacity: document.querySelector('.nav-bar') ? getComputedStyle(document.querySelector('.nav-bar')).opacity : null }
})
console.log(JSON.stringify(r,null,2))
await b.close()
