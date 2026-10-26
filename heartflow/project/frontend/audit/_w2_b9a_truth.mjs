// ============================================================
// W2 第九批-A：渲染像素真值探针（rendered-truth）
// ------------------------------------------------------------
// 动机：v5 探针用「计算样式合成」估算背景，跳过半透明渐变；
//       而像素采样又无法区分「容器自身的暗底」与「覆盖在内容上方的暗色纱罩」。
//   若存在全页纱罩，文字与背景会被同一纱罩同步压暗 ⇒ 相对对比度大体保留，
//   v5 的口径（纱罩下方合成）反而更接近 WCAG 语义。
//   若纱罩不存在，则像素采样才是 WCAG 真值。
//
// 判据：直接对「文字可见」的截图采样——
//   text = 元素盒内亮度极值像素（离背景最远的 1% 分位）
//   bg   = 元素盒内众数色
//   两者都是真实渲染像素，纱罩的影响自动包含在内。
//
// 用法：node audit/_w2_b9a_truth.mjs [light|deep]
// ============================================================
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const theme = process.argv[2] || 'light'

const ROUTES = {
  advisors: '/advisors',
  bag: '/bag',
  garden: '/garden',
  body: '/body',
  anchor: '/anchor',
  worklog: '/worklog',
  study: '/study',
  output: '/output',
}

const SELS = {
  advisors: '.dw-kicker, .dw-title, .dw-count, .dw-add-btn, .dw-option-del, .dw-reset, .dw-history-title, .dw-history-empty',
  bag: '.bop-stat-num, .bop-rule-name, .bop-btn, .bop-suggest-sev',
  garden: '.weather-btn, .activity-hint, .intensity-hint, .weather-hint, .plant-btn, .lod-label, .lod-desc, .lod-count',
  body: '.rp-comp-detail, .rp-block-sub, .rp-empty, .rp-hint, .rp-form-hint, .rp-level-empty',
  anchor: '.pd-stat-num, .pd-stat-label, .pd-panel-sub, .pd-block-label, .pd-hint',
  worklog: '.wbp-cell-label, .wbp-sub, .wbp-badge-label, .wbp-block-label, .wbp-empty',
  study: '.lt-stat-num, .lt-stat-label, .lt-panel-title, .lt-panel-sub, .lt-block-label, .lt-hint',
  output: '.stat-pct, .st-btn-export, .stat-label',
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
  const items = []
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const st = getComputedStyle(el)
    let opAcc = 1
    let n = el
    while (n && n !== document.documentElement) { opAcc *= Number(getComputedStyle(n).opacity); n = n.parentElement }
    // 文字须无子元素包裹（与 v5 同口径）
    if (el.children.length > 0) continue
    items.push({
      cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      text: (el.textContent || '').trim().slice(0, 14),
      x0: Math.round(r.left + window.scrollX),
      y0: Math.round(r.top + window.scrollY),
      x1: Math.round(r.left + window.scrollX + r.width),
      y1: Math.round(r.top + window.scrollY + r.height),
      opTotal: +opAcc.toFixed(3),
      fontSize: Math.round(parseFloat(st.fontSize)),
      color: st.color,
    })
  }
  return items
}

/** 盒内统计：众数色 = 背景；极值 1% 分位 = 文字核心色 */
const ANALYZE = (items, buf, W) => {
  const lum = (r, g, b) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  return items.map((it) => {
    const counts = new Map()
    const lums = []
    for (let y = it.y0; y < it.y1; y++) {
      for (let x = it.x0; x < it.x1; x++) {
        const i = (y * W + x) * 4
        const key = (buf[i] << 16) | (buf[i + 1] << 8) | buf[i + 2]
        counts.set(key, (counts.get(key) || 0) + 1)
        lums.push(lum(buf[i], buf[i + 1], buf[i + 2]))
      }
    }
    let bgKey = 0, bgN = -1
    for (const [k, n] of counts) if (n > bgN) { bgN = n; bgKey = k }
    const bg = { r: (bgKey >> 16) & 255, g: (bgKey >> 8) & 255, b: bgKey & 255 }
    lums.sort((a, b) => a - b)
    const lo = lums[Math.floor(lums.length * 0.01)]
    const hi = lums[Math.floor(lums.length * 0.99)]
    const bgL = lum(bg.r, bg.g, bg.b)
    // 文字核心 = 离背景最远的那一端；取该端 1% 分位的平均（抗锯齿噪声）
    const pickDir = Math.abs(lo - bgL) > Math.abs(hi - bgL) ? 'lo' : 'hi'
    const target = pickDir === 'lo' ? lo : hi
    let sr = 0, sg = 0, sb = 0, c = 0
    for (let y = it.y0; y < it.y1; y++) {
      for (let x = it.x0; x < it.x1; x++) {
        const i = (y * W + x) * 4
        const l = lum(buf[i], buf[i + 1], buf[i + 2])
        if (Math.abs(l - target) < 0.02) { sr += buf[i]; sg += buf[i + 1]; sb += buf[i + 2]; c++ }
      }
    }
    const text = c ? { r: Math.round(sr / c), g: Math.round(sg / c), b: Math.round(sb / c) } : bg
    const L1 = lum(text.r, text.g, text.b), L2 = lum(bg.r, bg.g, bg.b)
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
    return { ...it, textPx: [text.r, text.g, text.b], bgPx: [bg.r, bg.g, bg.b], pxRatio: +ratio.toFixed(2) }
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
for (const [name, route] of Object.entries(ROUTES)) {
  const ctx = await newCtx()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  if (theme === 'light') { await page.evaluate(TO_LIGHT); await sleep(1200) }
  const items = await page.evaluate(COLLECT, SELS[name])
  if (!items.length) { console.log(`[${theme}] ${name}: 无目标元素`); await ctx.close(); continue }
  const shot = await page.screenshot({ encoding: 'binary', fullPage: true })
  const png = Buffer.isBuffer(shot) ? shot : Buffer.from(shot)
  // PNG 尺寸：向浏览器要 viewport/document 尺寸
  const W = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth))
  const decoded = await page.evaluateHandle(async (b64) => {
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
    const cv = document.createElement('canvas')
    cv.width = img.width; cv.height = img.height
    const c2 = cv.getContext('2d')
    c2.drawImage(img, 0, 0)
    return { w: img.width, h: img.height, data: Array.from(c2.getImageData(0, 0, img.width, img.height).data) }
  }, png.toString('base64'))
  const { w, data } = await decoded.jsonValue()
  const res = ANALYZE(items, data, w)
  out[name] = res
  for (const r of res) {
    console.log(`[${theme}] ${name.padEnd(9)} ${r.cls.padEnd(20)} op=${String(r.opTotal).padEnd(5)} text=${JSON.stringify(r.textPx)} bg=${JSON.stringify(r.bgPx)} → pxRatio=${r.pxRatio}  (v5计算色=${r.color})`)
  }
  await ctx.close()
}
await browser.close()
fs.writeFileSync(`audit/_w2_b9a_truth_${theme}.json`, JSON.stringify(out, null, 2), 'utf8')
console.log(`\n已写入 audit/_w2_b9a_truth_${theme}.json`)
