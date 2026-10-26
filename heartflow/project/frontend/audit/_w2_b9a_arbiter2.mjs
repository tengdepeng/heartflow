// 仲裁②：已知深色文字的「计算色」vs「渲染字形像素」。
// 若字形像素 ≈ 计算色 ⇒ 压暗层在文字下方（背景层），文字未被压暗 ⇒ 像素采样即真值。
// 若字形像素 ≈ 计算色 × 0.6x ⇒ 存在盖住文字的纱罩。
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

const TARGETS = async () => {
  const out = []
  for (const sel of ['.rp-title', '.recovery-panel h2', 'h2', 'h3', '.rp-block-title', '.stat-label']) {
    for (const el of document.querySelectorAll(sel)) {
      const r0 = el.getBoundingClientRect()
      if (!r0.width || !r0.height) continue
      el.scrollIntoView({ block: 'center' })
      const r = el.getBoundingClientRect()
      const st = getComputedStyle(el)
      out.push({
        sel,
        cls: el.className.toString().slice(0, 30) || el.tagName,
        text: (el.textContent || '').trim().slice(0, 10),
        x0: Math.round(r.left), y0: Math.round(r.top),
        x1: Math.round(r.left + r.width), y1: Math.round(r.top + r.height),
        color: st.color,
      })
      break
    }
  }
  return out
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())
const page = await ctx.newPage()
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
await page.goto(BASE + '/body', { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(1500)
await page.evaluate(TO_LIGHT)
await sleep(1500)
const items = await page.evaluate(TARGETS)
console.log('目标元素:', JSON.stringify(items, null, 1))
const shot = await page.screenshot({ encoding: 'base64' })
const res = await page.evaluateHandle(async (b64, its) => {
  const img = new Image()
  await new Promise((res2, rej) => { img.onload = res2; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
  const cv = document.createElement('canvas')
  cv.width = img.width; cv.height = img.height
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  const ID = c.getImageData(0, 0, img.width, img.height)
  const D = ID.data
  const lum = (r, g, b) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  return its.map((it) => {
    let darkest = [255, 255, 255], dl = 2
    const counts = new Map()
    for (let y = it.y0; y < Math.min(it.y1, img.height); y++) {
      for (let x = it.x0; x < Math.min(it.x1, img.width); x++) {
        const i = (y * img.width + x) * 4
        const key = (D[i] << 16) | (D[i + 1] << 8) | D[i + 2]
        counts.set(key, (counts.get(key) || 0) + 1)
        const l = lum(D[i], D[i + 1], D[i + 2])
        if (l < dl) { dl = l; darkest = [D[i], D[i + 1], D[i + 2]] }
      }
    }
    let bgKey = 0, bgN = -1
    for (const [k, n] of counts) if (n > bgN) { bgN = n; bgKey = k }
    const bg = [(bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255]
    return { cls: it.cls, color: it.color, darkestPx: darkest, bgPx: bg, ratio: +((Math.max(lum(...darkest), lum(...bg)) + 0.05) / (Math.min(lum(...darkest), lum(...bg)) + 0.05)).toFixed(2) }
  })
}, shot, items)
console.log(JSON.stringify(await res.jsonValue(), null, 1))
await browser.close()
