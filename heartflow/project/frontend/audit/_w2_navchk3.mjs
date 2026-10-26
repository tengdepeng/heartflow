import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu'] })
for (const r of ['/', '/goals']) {
  const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
  const pg = await ctx.newPage()
  await pg.setViewport({ width: 1440, height: 1000 })
  await pg.goto('http://localhost:1025/#' + r, { waitUntil: 'networkidle0', timeout: 45000 })
  await new Promise(x=>setTimeout(x,1500))
  await pg.addStyleTag({ content: '.nav-bar{opacity:1 !important;}*,*::before,*::after{transition:none !important;}' })
  await new Promise(x=>setTimeout(x,700))
  const o = await pg.evaluate(() => {
    const nb = document.querySelector('.nav-bar')
    const grips = Array.from(document.querySelectorAll('.nav-grip'))
    const g0 = grips[0]
    const info = (el) => { if(!el) return null; const st=getComputedStyle(el); const rc=el.getBoundingClientRect();
      return { op: st.opacity, disp: st.display, vis: st.visibility, w: Math.round(rc.width), h: Math.round(rc.height), x: Math.round(rc.x), y: Math.round(rc.y), color: st.color } }
    let opChain = 1, n = g0; while (n && n !== document.documentElement) { opChain *= Number(getComputedStyle(n).opacity); n = n.parentElement }
    return { route: location.hash, navOp: nb ? getComputedStyle(nb).opacity : null,
      navTransform: nb ? getComputedStyle(nb).transform : null,
      gripCount: grips.length, grip0: info(g0), grip0OpChain: +opChain.toFixed(3),
      gripParentOp: g0 ? getComputedStyle(g0.parentElement).opacity : null }
  })
  console.log(JSON.stringify(o))
  await ctx.close()
}
await b.close()
