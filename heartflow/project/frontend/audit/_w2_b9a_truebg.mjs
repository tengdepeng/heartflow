// ============================================================
// W2 第九批-A：真实背景采样探针（pixel-truth）
// ------------------------------------------------------------
// 动机：v5 探针的 gradLightest() **跳过半透明渐变**（要求所有色标 a==1），
//       因此 DecisionWheelPanel / LettersPanel / WorklogBridgePanel 这类
//       「自身带 rgba 半透明渐变背景」的容器，在浅底主题下会被误判为
//       「背景 = 页面浅底」，从而把 A 类（恒深底）误判成 B 类。
//       若照此改深墨，会在真实渲染里变成「深墨压深面板」⇒ 实际更差。
//
// 做法（不依赖任何渐变解析，直接取渲染像素）：
//   ① 走真实 store 切浅底（与 v5 探针同源）；
//   ② 把文字设为 transparent，保留所有背景层；
//   ③ fullPage 截图 → 在同浏览器里用 canvas 解码 → 取每个目标元素中心像素；
//   ④ 输出「真实背景」，供手算对比度用。
//
// 用法：node audit/_w2_b9a_truebg.mjs [light|deep|both]
// ============================================================
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fsm = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  advisors: '.dw-kicker, .dw-title, .dw-count, .dw-add-btn, .dw-option-del, .dw-reset, .dw-history-title, .dw-history-empty, .dw-panel',
  bag: '.bop-stat-num, .bop-rule-name, .bop-btn, .bop-suggest-sev',
  garden: '.weather-btn, .activity-hint, .intensity-hint, .weather-hint, .plant-btn, .lod-label, .lod-desc, .lod-count, .lod-indicator',
  body: '.rp-comp-detail, .rp-block-sub, .rp-empty, .rp-hint, .rp-form-hint, .rp-level-empty',
  anchor: '.pd-stat-num, .pd-stat-label, .pd-panel-sub, .pd-block-label, .pd-hint',
  worklog: '.wbp-cell-label, .wbp-sub, .wbp-badge-label, .wbp-block-label, .wbp-empty, .wbp',
  study: '.lt-stat-num, .lt-stat-label, .lt-panel-title, .lt-panel-sub, .lt-block-label, .lt-hint, .lt-stat, .lt-panel',
  output: '.stat-pct, .st-btn-export, .stat-label, .stats-panel',
}

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

/** ① 隐藏文字 + 记录目标元素几何（ document 坐标）与计算样式 */
const COLLECT = (sel) => {
  const css = document.createElement('style')
  css.textContent = `*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }`
  document.head.appendChild(css)
  const items = []
  const nodes = [...document.querySelectorAll(sel)]
  for (const el of nodes) {
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const st = getComputedStyle(el)
    let opAcc = 1
    let n = el
    while (n && n !== document.documentElement) { opAcc *= Number(getComputedStyle(n).opacity); n = n.parentElement }
    items.push({
      cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      text: (el.textContent || '').trim().slice(0, 14),
      x: Math.round(r.left + window.scrollX + r.width / 2),
      y: Math.round(r.top + window.scrollY + r.height / 2),
      w: Math.round(r.width),
      h: Math.round(r.height),
      color: st.color,
      opTotal: +opAcc.toFixed(3),
      fontSize: Math.round(parseFloat(st.fontSize)),
    })
  }
  return items
}

/** ② 在浏览器里解码 PNG 并采样像素（避免 Node 端引入 PNG 解码依赖） */
const SAMPLE = async (dataUrl, items) => {
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl })
  const cv = document.createElement('canvas')
  cv.width = img.width
  cv.height = img.height
  const ctx = cv.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const out = []
  for (const it of items) {
    const x = Math.max(0, Math.min(img.width - 1, it.x))
    const y = Math.max(0, Math.min(img.height - 1, it.y))
    const d = ctx.getImageData(x, y, 1, 1).data
    out.push({ ...it, trueBg: [d[0], d[1], d[2]] })
  }
  return out
}

const THEMES = (process.argv[2] || 'both').split(',')
const browser = await p.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const newCtx = browser.createBrowserContext
  ? () => browser.createBrowserContext()
  : () => browser.createIncognitoBrowserContext()

const result = {}
for (const theme of THEMES) {
  for (const [name, route] of Object.entries(ROUTES)) {
    const ctx = await newCtx()
    const page = await ctx.newPage()
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
    await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
    await sleep(1400)
    let how = 'deep-default'
    if (theme === 'light') {
      how = await page.evaluate(TO_LIGHT)
      // 稳态等待：部分容器带 30s 级背景过渡，默认 1.2s 可能采到「过渡中」状态。
      const settle = Number(process.env.SETTLE_MS || 1200)
      await sleep(settle)
      how += ` settle=${settle}ms`
    }
    const items = await page.evaluate(COLLECT, SELS[name])
    const shot = await page.screenshot({ encoding: 'base64', fullPage: true })
    const sampled = await page.evaluate(SAMPLE, 'data:image/png;base64,' + shot, items)
    for (const it of sampled) {
      const key = `${theme}|${name}|${it.cls}`
      if (!result[key]) result[key] = []
      result[key].push(it)
    }
    console.log(`[${theme}] ${name.padEnd(10)} 采样 ${sampled.length} 个 (切换 ${how})`)
    await ctx.close()
  }
}
await browser.close()

const file = 'audit/_w2_b9a_truebg.json'
fsm.writeFileSync(file, JSON.stringify(result, null, 2), 'utf8')
console.log(`\n已写入 ${file}`)
console.log('=== 真实背景摘要 ===')
for (const [k, arr] of Object.entries(result)) {
  const t = arr[0]
  console.log(`${k.padEnd(42)} bg=[${t.trueBg}]  op=${t.opTotal}  fs=${t.fontSize}  color=${t.color}`)
}
