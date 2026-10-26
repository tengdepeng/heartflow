// 第九批-A：渲染像素真值复测（改后）。
// 每个目标元素：scrollIntoView → 视口截图 → 盒内众数色为背景、离背景最远的 1% 分位为文字核心 → 算真实对比度。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const theme = process.argv[2] || 'light'

const ROUTES = {
  bag: ['/bag', '.bop-stat-num, .bop-rule-name, .bop-btn, .bop-suggest-sev'],
  anchor: ['/anchor', '.pd-stat-num, .pd-stat-label, .pd-panel-sub, .pd-block-label, .pd-hint'],
  study: ['/study', '.lt-stat-num, .lt-stat-label, .lt-panel-title, .lt-panel-sub, .lt-block-label, .lt-hint'],
}

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

const COLLECT = (sel) => {
  const out = []
  for (const el of document.querySelectorAll(sel)) {
    if (el.children.length > 0) continue
    el.scrollIntoView({ block: 'center' })
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) continue
    out.push({
      cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      text: (el.textContent || '').trim().slice(0, 12),
      x0: Math.max(0, Math.round(r.left)), y0: Math.max(0, Math.round(r.top)),
      x1: Math.round(r.left + r.width), y1: Math.round(r.top + r.height),
      color: getComputedStyle(el).color,
    })
  }
  return out
}

const ANALYZE = async (b64, items) => {
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
  const cv = document.createElement('canvas')
  cv.width = img.width; cv.height = img.height
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  const D = c.getImageData(0, 0, img.width, img.height).data
  const lum = (r, g, b) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  return items.map((it) => {
    const x1 = Math.min(it.x1, img.width), y1 = Math.min(it.y1, img.height)
    const counts = new Map()
    let lo = 2, hi = -1
    for (let y = it.y0; y < y1; y++) {
      for (let x = it.x0; x < x1; x++) {
        const i = (y * img.width + x) * 4
        const key = (D[i] << 16) | (D[i + 1] << 8) | D[i + 2]
        counts.set(key, (counts.get(key) || 0) + 1)
        const L = lum(D[i], D[i + 1], D[i + 2])
        if (L < lo) lo = L
        if (L > hi) hi = L
      }
    }
    let bgKey = 0, bgN = -1
    for (const [k, n] of counts) if (n > bgN) { bgN = n; bgKey = k }
    const bg = [(bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255]
    const bgL = lum(bg[0], bg[1], bg[2])
    // 稀疏字形（如单个 "0"）占比可能 <1% ⇒ 分位数会落到背景上，故改用绝对极值
    const target = Math.abs(lo - bgL) > Math.abs(hi - bgL) ? lo : hi
    let sr = 0, sg = 0, sb = 0, cnt = 0
    for (let y = it.y0; y < y1; y++) {
      for (let x = it.x0; x < x1; x++) {
        const i = (y * img.width + x) * 4
        if (Math.abs(lum(D[i], D[i + 1], D[i + 2]) - target) < 0.015) {
          sr += D[i]; sg += D[i + 1]; sb += D[i + 2]; cnt++
        }
      }
    }
    const tx = cnt ? [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)] : bg
    const L1 = lum(tx[0], tx[1], tx[2])
    const ratio = (Math.max(L1, bgL) + 0.05) / (Math.min(L1, bgL) + 0.05)
    return { ...it, textPx: tx, bgPx: bg, pxRatio: +ratio.toFixed(2) }
  })
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const newCtx = browser.createBrowserContext
  ? () => browser.createBrowserContext()
  : () => browser.createIncognitoBrowserContext()

const out = {}
for (const [name, [route, sel]] of Object.entries(ROUTES)) {
  const ctx = await newCtx()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  if (theme === 'light') { await page.evaluate(TO_LIGHT); await sleep(1400) }
  // ⚠ 必须「滚动 → 取矩形 → 截图 → 分析」逐元素串起来：
  //   先批量取矩形再逐个滚动会让前面元素的坐标全部失效（首轮就踩了这个坑）。
  const n = await page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.children.length === 0).length, sel)
  const res = []
  for (let i = 0; i < n; i++) {
    const items = await page.evaluate(({ s, idx }) => {
      const el = [...document.querySelectorAll(s)].filter((e) => e.children.length === 0)[idx]
      if (!el) return []
      el.scrollIntoView({ block: 'center' })
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return []
      return [{
        cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
        text: (el.textContent || '').trim().slice(0, 12),
        x0: Math.max(0, Math.round(r.left)), y0: Math.max(0, Math.round(r.top)),
        x1: Math.round(r.left + r.width), y1: Math.round(r.top + r.height),
        color: getComputedStyle(el).color,
      }]
    }, { s: sel, idx: i })
    if (!items.length) continue
    const shot = await page.screenshot({ encoding: 'base64' })
    const one = await page.evaluate(ANALYZE, shot, items)
    res.push(one[0])
  }
  out[name] = res
  for (const r of res) {
    console.log(`[${theme}] ${name.padEnd(7)} ${r.cls.padEnd(18)} "${r.text}" text=${JSON.stringify(r.textPx)} bg=${JSON.stringify(r.bgPx)} → ${r.pxRatio}`)
  }
  await ctx.close()
}
await browser.close()
fs.writeFileSync(`audit/_w2_b9a_verify_${theme}.json`, JSON.stringify(out, null, 2), 'utf8')
console.log(`\n已写入 audit/_w2_b9a_verify_${theme}.json`)
