import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu'] })
for (const r of ['/', '/goals', '/body']) {
  const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
  const pg = await ctx.newPage()
  await pg.setViewport({ width: 1440, height: 1000 })
  await pg.goto('http://localhost:1025/#' + r, { waitUntil: 'networkidle0', timeout: 45000 })
  await new Promise(x=>setTimeout(x,1500))
  const o = await pg.evaluate(() => {
    const nb = document.querySelector('.nav-bar')
    const shell = document.querySelector('.app-shell')
    return { route: location.hash, navExists: !!nb,
      navClass: nb?.className, navInlineStyle: nb?.getAttribute('style'),
      navOpacity: nb ? getComputedStyle(nb).opacity : null,
      navRect: nb ? [Math.round(nb.getBoundingClientRect().width), Math.round(nb.getBoundingClientRect().height)] : null,
      shellClass: shell?.className,
      grip: document.querySelectorAll('.nav-grip').length,
      caret: document.querySelectorAll('.nav-caret').length }
  })
  console.log(JSON.stringify(o))
  await ctx.close()
}
await b.close()
