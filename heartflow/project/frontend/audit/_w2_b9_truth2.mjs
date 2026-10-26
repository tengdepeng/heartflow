// 第九批：真值像素裁定（抑制 night-dim）。
// 对每个目标类：先读真实计算色；再截屏后把文字设透明抽样元素中心得真实底 → 标准 WCAG 比值。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'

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
const READ_COLORS = (clsList) => {
  const out = {}
  for (const c of clsList) {
    const el = document.querySelector('.' + c)
    if (!el) { out[c] = { found: false }; continue }
    const s = getComputedStyle(el); const r = el.getBoundingClientRect()
    out[c] = { found: true, visible: r.width > 2 && r.height > 2, color: s.color }
  }
  return out
}
const SAMPLE_BG = (b64, clsList) => {
  const img = new Image()
  return new Promise((resolve) => {
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height
      const c = cv.getContext('2d'); c.drawImage(img, 0, 0)
      SUPPRESS_DIM()
      const res = {}
      for (const cname of clsList) {
        const el = document.querySelector('.' + cname)
        if (!el) { res[cname] = null; continue }
        const before = getComputedStyle(el).color
        el.style.color = 'transparent'; el.style.backgroundColor = 'transparent'; el.style.backgroundImage = 'none'
        void el.offsetHeight
        const r = el.getBoundingClientRect()
        const x = Math.max(1, Math.round(r.x + r.width * 0.25)), y = Math.round(r.y + r.height / 2)
        const d = c.getImageData(x, y, 1, 1).data
        el.style.color = before
        res[cname] = [d[0], d[1], d[2]]
      }
      resolve(res)
    }
    img.src = 'data:image/png;base64,' + b64
  })
}

const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const parse = (str) => { const m = String(str || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); if (q.length < 3) return null; return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 } }
const RAT = (tc, bg) => { const l1 = L(tc.r, tc.g, tc.b), l2 = L(bg.r, bg.g, bg.b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05) }

const TARGETS = JSON.parse(process.env.TARGETS || '{}')
const browser = await p.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'] })
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())

for (const [route, classes] of Object.entries(TARGETS)) {
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1500)
  await page.evaluate(TO_LIGHT)
  await sleep(1200)
  await page.evaluate(SUPPRESS_DIM)
  await sleep(500)
  const colors = await page.evaluate(READ_COLORS, classes)
  const shot = await page.screenshot({ encoding: 'base64' })
  const bgs = await page.evaluate(SAMPLE_BG, shot, classes)
  console.log('\n===== ROUTE ' + route + ' (dim OFF 真值) =====')
  for (const c of classes) {
    const info = colors[c], bg = bgs[c]
    if (!info || !info.found) { console.log('  ' + c + ': 未找到'); continue }
    if (!info.visible) { console.log('  ' + c + ': 不可见'); continue }
    const tc = parse(info.color)
    const ratio = (tc && bg) ? RAT(tc, { r: bg[0], g: bg[1], b: bg[2] }) : null
    console.log('  ' + c.padEnd(18) + ' 色=' + info.color.padEnd(22) + ' 真实底=' + (bg ? 'rgb(' + bg.join(',') + ')' : '?') + ' 真值比=' + (ratio ? ratio.toFixed(2) + (ratio >= 4.5 ? ' ✅' : ' ❌') : '?'))
  }
  await page.close()
}
await browser.close()
