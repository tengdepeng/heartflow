// 真值像素裁定（/body 路由：HydrationPanel + BodyGreenhouse 的 mode-A opacity/浅色文字）。
// 抑制 night-dim 后抽样真实渲染像素，标准 WCAG 比值。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const parseRGBA = (s) => { const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); if (q.length < 3) return null; return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 } }
const comp = (fg, bg) => ({ r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)), g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)), b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)) })
const ratio = (c1, c2) => { const l1 = L(c1.r, c1.g, c1.b), l2 = L(c2.r, c2.g, c2.b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05) }

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}
const SUPPRESS_DIM = () => {
  document.documentElement.classList.remove('night-dim')
  const ov = document.querySelector('.night-dim-overlay'); if (ov) ov.style.setProperty('display', 'none', 'important')
  const sb = document.querySelector('.sabbath-overlay'); if (sb) sb.style.setProperty('display', 'none', 'important')
}
const HIDE = (sel) => {
  const el = document.querySelector(sel); if (!el) return false
  el.style.color = 'transparent'; el.style.webkitTextFillColor = 'transparent'; el.style.textShadow = 'none'
  el.querySelectorAll('*').forEach((d) => { d.style.color = 'transparent'; d.style.webkitTextFillColor = 'transparent'; d.style.textShadow = 'none' })
  return true
}

const TARGETS = {
  '/body': ['.hp-hint', '.hp-note', '.hp-ring-sub', '.hp-goal', '.hp-advice', '.hp-goal-label', '.hp-goal-unit', '.hp-auto-tag', '.hp-days-sub', '.ov-value small', '.cp-sub', '.log-time', '.gh-dashboard-num small'],
}

const browser = await p.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'], protocolTimeout: 180000 })
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())

for (const [route, sels] of Object.entries(TARGETS)) {
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1500)
  await page.evaluate(TO_LIGHT)
  await sleep(1200)
  await page.evaluate(SUPPRESS_DIM)
  await sleep(500)
  console.log('\n===== ROUTE ' + route + ' (浅底·night-dim OFF·真实渲染) =====')
  for (const sel of sels) {
    const info = await page.evaluate((s) => {
      const el = document.querySelector(s)
      if (!el) return { found: false }
      el.scrollIntoView({ block: 'center' })
      const st = getComputedStyle(el); const r = el.getBoundingClientRect()
      return { found: true, visible: r.width > 2 && r.height > 2, color: st.color, rect: { x: r.x, y: r.y, w: r.width, h: r.height } }
    }, sel)
    if (!info.found) { console.log('  ' + sel + ': 未找到(未渲染)'); continue }
    if (!info.visible) { console.log('  ' + sel + ': 不可见'); continue }
    const hidden = await page.evaluate(HIDE, sel)
    await sleep(200)
    const shot = await page.screenshot({ encoding: 'base64' })
    const bg = await page.evaluate(async (b64, x, y) => {
      const img = new Image(); const done = new Promise((res) => { img.onload = res; img.onerror = res }); img.src = 'data:image/png;base64,' + b64; await done; if (img.decode) try { await img.decode() } catch (e) {}
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cc = cv.getContext('2d'); cc.drawImage(img, 0, 0)
      const d = cc.getImageData(Math.max(1, Math.round(x)), Math.max(1, Math.round(y)), 1, 1).data; return [d[0], d[1], d[2]]
    }, shot, info.rect.x + info.rect.w / 2, info.rect.y + info.rect.h / 2)
    const tc = parseRGBA(info.color)
    const eff = tc ? comp(tc, { r: bg[0], g: bg[1], b: bg[2] }) : null
    const ra = (tc && bg) ? ratio(eff, { r: bg[0], g: bg[1], b: bg[2] }) : null
    console.log('  ' + sel.padEnd(20) + ' 文字=' + info.color.padEnd(26) + ' 真实底=rgb(' + bg.join(',') + ')' + ' 合成后比=' + (ra ? ra.toFixed(2) + (ra >= 4.5 ? ' ✅' : (ra >= 3 ? ' ⚠️(大字)' : ' ❌')) : '?'))
  }
  await page.close()
}
await browser.close()
