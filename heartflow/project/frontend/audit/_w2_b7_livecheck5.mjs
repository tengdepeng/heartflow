const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const browser = await p.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu','--force-color-profile=srgb'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
await page.goto('http://localhost:1025/#/anchor', { waitUntil: 'networkidle0', timeout: 45000 })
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
  const over = (fg,bg) => ({ r: fg.r*fg.a + bg.r*(1-fg.a), g: fg.g*fg.a + bg.g*(1-fg.a), b: fg.b*fg.a + bg.b*(1-fg.a), a: 1 })
  const ratio = (a,b) => { const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05) }
  const chainOf = (el) => { const a=[]; let n=el; const de=document.documentElement; while(n&&n!==de){a.push(n);n=n.parentElement} return a }
  // gradient 感知（v4 口径：只采信全不透明渐变的色标，取最浅者）
  const gradLightest = (img) => {
    if (!img || img === 'none' || !/gradient/i.test(img)) return null
    const stops = []
    let m
    const hexRe = /#([0-9a-fA-F]{3,8})\b/g
    while ((m = hexRe.exec(img))) {
      let h = m[1]
      if (h.length === 3) h = h.split('').map(c => c + c).join('')
      if (h.length >= 8) h = h.slice(0, 6)
      if (h.length !== 6) continue
      stops.push({ r: parseInt(h.slice(0,2),16), g: parseInt(h.slice(2,4),16), b: parseInt(h.slice(4,6),16), a: 1 })
    }
    const rgbRe = /rgba?\(([^)]+)\)/g
    while ((m = rgbRe.exec(img))) {
      const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
      if (q.length < 3) continue
      stops.push({ r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 })
    }
    if (!stops.length || stops.some(s => s.a < 1)) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))
  }
  const bgOf = (el) => {
    let acc = { r:245, g:243, b:238, a:1 }
    for (const n of chainOf(el)) {
      const st = getComputedStyle(n)
      const g = gradLightest(st.backgroundImage)
      const q = parse(st.backgroundColor)
      if (g) acc = { ...g, a: 1 }
      else if (q && q.a > 0) acc = q.a >= 1 ? { ...q, a: 1 } : over(q, acc)
    }
    return acc
  }
  const out = []
  const panel = document.querySelector('.sr-panel')
  if (panel) {
    for (const sel of ['.sr-panel-title', '.sr-panel-sub', '.sr-btn-primary', '.sr-block-label', '.sr-rule-msg', '.sr-rule-prio', '.sr-toggle', '.sr-hint']) {
      const el = panel.querySelector(sel)
      if (!el) continue
      const st = getComputedStyle(el)
      const c = parse(st.color); if (!c) continue
      const bg = bgOf(el)
      out.push({ el: sel, color: st.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, ratio: +ratio(c, bg).toFixed(2) })
    }
  }
  return out
})
console.log('=== SmartReminderPanel in light theme (gradient-aware) ===')
for (const i of info) console.log(` ${i.el.padEnd(18)} ratio=${String(i.ratio).padStart(6)}  color=${i.color}  bg=${i.bg}`)
await browser.close()
