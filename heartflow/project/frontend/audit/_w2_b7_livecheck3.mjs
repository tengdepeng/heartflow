const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const browser = await p.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu','--force-color-profile=srgb'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
await page.goto('http://localhost:1025/#/seasonal', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise(r => setTimeout(r, 1500))
await page.evaluate(async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
})
await new Promise(r => setTimeout(r, 1200))
const info = await page.evaluate(() => {
  const parse = (s) => { const m = String(s||'').match(/rgba?\(([^)]+)\)/); if (!m) return null; const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return q.length<3?null:{r:q[0],g:q[1],b:q[2],a:q.length>3?q[3]:1} }
  const lum = (c) => { const f=(x)=>{x/=255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)}; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b) }
  const ratio = (a,b) => { const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05) }
  const out = []
  // 1) StarChart .sc 子树文字
  const sc = document.querySelector('.sc')
  if (sc) {
    const bgc = parse(getComputedStyle(sc).backgroundColor) || {r:36,g:30,b:23,a:0.86}
    const bg = bgc.a < 1 ? { r: bgc.r*bgc.a + 245*(1-bgc.a), g: bgc.g*bgc.a + 243*(1-bgc.a), b: bgc.b*bgc.a + 238*(1-bgc.a) } : bgc
    for (const sel of ['.sc-title', '.sc-chip', '.sc-chip.is-on', '.sc-sub', '.sc-meta']) {
      const el = sc.querySelector(sel)
      if (!el) continue
      const c = parse(getComputedStyle(el).color)
      if (c) out.push({ el: sel, color: getComputedStyle(el).color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, ratio: +ratio(c, bg).toFixed(2) })
    }
  }
  // 2) SmartReminderPanel（DailyAnchor 页才有，这里只看 StarChart）
  return out
})
console.log('=== StarChart .sc subtree in light theme ===')
for (const i of info) console.log(` ${i.el.padEnd(18)} ${i.ratio}  color=${i.color} bg=${i.bg}`)
await browser.close()
