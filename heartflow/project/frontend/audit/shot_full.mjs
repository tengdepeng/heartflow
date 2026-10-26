import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
import fs from 'fs'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1001/#'
const OUT = 'audit/shots-full'
fs.mkdirSync(OUT, { recursive: true })

// 全量路由（剔除带动态参数 / 外部页）
const ROUTES = [
  ['home', '/'],
  ['home-space', '/home-space'],
  ['home-replica', '/home-replica'],
  ['timeline', '/timeline'],
  ['timeline-index', '/timeline-index'],
  ['time-corridor', '/time-corridor'],
  ['crystal', '/crystal'],
  ['will', '/will'],
  ['world-life', '/world-life'],
  ['visitor', '/visitor'],
  ['anchor', '/anchor'],
  ['garden', '/garden'],
  ['sanctuary', '/sanctuary'],
  ['goals', '/goals'],
  ['reading', '/reading'],
  ['relations', '/relations'],
  ['body', '/body'],
  ['worklog', '/worklog'],
  ['play', '/play'],
  ['map', '/map'],
  ['bookmarks', '/bookmarks'],
  ['touchpoints', '/touchpoints'],
  ['vault', '/vault'],
  ['guard', '/guard'],
  ['word-mirror', '/word-mirror'],
  ['seasonal', '/seasonal'],
  ['unfinished', '/unfinished'],
  ['movement', '/movement'],
  ['roots', '/roots'],
  ['wisdom', '/wisdom'],
  ['dictionary', '/dictionary'],
  ['knowledge', '/knowledge'],
  ['knowledge-graph', '/knowledge-graph'],
  ['math-hall', '/math-hall'],
  ['carrier-editor', '/carrier-editor'],
  ['cognition', '/cognition'],
  ['body-wisdom', '/body-wisdom'],
  ['discipline-workshop', '/discipline-workshop'],
  ['archive', '/archive'],
  ['data-asset', '/data-asset'],
  ['all-selves', '/all-selves'],
  ['parallel', '/parallel'],
  ['plugin-market', '/plugin-market'],
  ['workhub', '/workhub'],
  ['advisors', '/advisors'],
  ['advisors-affinity', '/advisors/affinity'],
  ['advisors-archive', '/advisors/archive'],
  ['style-market', '/style-market'],
  ['template-market', '/template-market'],
  ['scar', '/scar'],
  ['reward', '/reward'],
  ['self-reward', '/self-reward'],
  ['craft', '/craft'],
  ['material-workshop', '/material-workshop'],
  ['component-market', '/component-market'],
  ['career', '/career'],
  ['bag', '/bag'],
  ['rest', '/rest'],
  ['constitution', '/constitution'],
  ['constitution-editor', '/constitution/editor'],
  ['plugins', '/plugins'],
  ['settings', '/settings'],
  ['widgets', '/widgets'],
  ['room-manager', '/room-manager'],
  ['dingyin-four-acts', '/dingyin-four-acts'],
  ['space-customizer', '/space-customizer'],
  ['scene-editor', '/scene-editor'],
  ['environment-editor', '/environment-editor'],
  ['decoration-workshop', '/decoration-workshop'],
  ['app-space', '/app-space'],
  ['launcher', '/launcher'],
  ['interaction-config', '/interaction-config'],
  ['output', '/output'],
  ['study', '/study'],
  ['capsule', '/capsule'],
  ['dream-nook', '/dream-nook'],
  ['growth-garden', '/growth-garden'],
  ['automation', '/automation'],
  ['transform-gallery', '/transform-gallery'],
  ['mirror-self', '/mirror-self'],
  ['visualization-studio', '/visualization-studio'],
  ['star-map', '/star-map'],
  ['association-graph', '/association-graph'],
  ['traditions', '/traditions'],
  ['data-outflow', '/data-outflow'],
  ['morphology', '/morphology'],
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 每个路由采集一组 UI 指标
const PROBE = () => {
  const q = (s) => Array.from(document.querySelectorAll(s))
  const cs = (el) => getComputedStyle(el)
  // 1. 溢出：横向滚动 / 元素超出视口
  const de = document.documentElement
  const hOverflow = de.scrollWidth - de.clientWidth
  // 2. 过小的点击目标（<24px 有效可点击）
  const smallTargets = q('button,a[href],[role=button],input,select,textarea,[onclick]').filter((el) => {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const st = cs(el)
    if (st.visibility === 'hidden' || st.display === 'none' || st.pointerEvents === 'none') return false
    return r.width < 24 || r.height < 24
  }).map((el) => {
    const r = el.getBoundingClientRect()
    return `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]}=${Math.round(r.width)}x${Math.round(r.height)}`
  })
  // 3. 可聚焦性：可聚焦元素是否都有可见 outline/focus 样式
  const focusables = q('a[href],button,input,select,textarea,[tabindex]').filter((el) => {
    const st = cs(el)
    if (st.display === 'none' || st.visibility === 'hidden') return false
    return el.getAttribute('tabindex') !== '-1'
  })
  const noTabIndex = focusables.filter((el) => el.tagName === 'BUTTON' || el.tagName === 'A' ? !el.hasAttribute('href') && el.tagName === 'BUTTON' : false).length
  // 4. aria 覆盖：交互元素缺 aria-label / 文本
  const ariaMissing = q('button,[role=button],input[type=checkbox],input[type=radio]').filter((el) => {
    const st = cs(el)
    if (st.display === 'none' || st.visibility === 'hidden') return false
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const hasText = (el.textContent || '').trim().length > 0
    const hasLabel = el.hasAttribute('aria-label') || el.hasAttribute('title') || el.getAttribute('aria-labelledby')
    return !hasText && !hasLabel
  }).length
  // 5. 原生控件（未被完全重置的 input/select/textarea）
  const nativeCtl = q('input:not([type=hidden]),select,textarea').filter((el) => {
    const st = cs(el)
    return st.display !== 'none' && st.visibility !== 'hidden'
  }).map((el) => {
    const st = cs(el)
    const appearance = st.appearance || ''
    return { tag: el.tagName.toLowerCase(), appearance, bg: st.backgroundColor, border: st.borderTopWidth }
  })
  // 6. 文本对比度（估算）：取所有可见文本节点，算 color vs 父 bg 的 luminance 比
  const lum = (rgb) => {
    const m = rgb.match(/[\d.]+/g)
    if (!m) return null
    const [r, g, b, a = '1'] = m.map(Number)
    if (a === 0) return null
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const bgOf = (el) => {
    let n = el
    while (n && n !== document.documentElement) {
      const st = cs(n)
      const l = lum(st.backgroundColor)
      if (l !== null) {
        const m = st.backgroundColor.match(/[\d.]+/g)
        const a = m && m.length > 3 ? Number(m[3]) : 1
        if (a > 0.5) return l
      }
      n = n.parentElement
    }
    return lum(cs(document.body).backgroundColor) ?? 0
  }
  const lowContrast = []
  const textEls = q('p,span,div,li,td,th,h1,h2,h3,h4,h5,h6,label,a,button,small,em,strong,dt,dd')
  for (const el of textEls) {
    if (el.children.length > 0) continue
    const t = (el.textContent || '').trim()
    if (!t || t.length > 120) continue
    const st = cs(el)
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const lf = lum(st.color)
    if (lf === null) continue
    const lb = bgOf(el)
    const ratio = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05)
    const fs = parseFloat(st.fontSize)
    const bold = Number(st.fontWeight) >= 700
    const large = fs >= 24 || (fs >= 18.66 && bold)
    const need = large ? 3 : 4.5
    if (ratio < need) {
      lowContrast.push({ t: t.slice(0, 28), ratio: +ratio.toFixed(2), need, fs: Math.round(fs), cls: (el.className || '').toString().split(' ')[0] })
    }
  }
  // 7. 焦点样式存在性（:focus-visible 有无定义）
  let focusStyleDefined = false
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules
      try { rules = sheet.cssRules } catch (e) { continue }
      for (const r of Array.from(rules || [])) {
        if (r.selectorText && /:focus/.test(r.selectorText)) { focusStyleDefined = true; break }
      }
      if (focusStyleDefined) break
    }
  } catch (e) {}

  // 8. 布局度量：内容列宽 / 主容器宽度
  const root = document.querySelector('.view-entrance, .view-root, [class*="-view"], main')
  const containers = q('div').map((el) => {
    const r = el.getBoundingClientRect()
    return { w: Math.round(r.width), cls: (el.className || '').toString().split(' ')[0] }
  }).filter((x) => x.w > 200 && x.w < 1400)

  return {
    hOverflow,
    smallTargets: smallTargets.slice(0, 8),
    smallTargetCount: smallTargets.length,
    ariaMissing,
    nativeCtlCount: nativeCtl.length,
    nativeCtlUnstyled: nativeCtl.filter((c) => c.appearance && c.appearance !== 'none').length,
    lowContrast: lowContrast.slice(0, 8),
    lowContrastCount: lowContrast.length,
    focusStyleDefined,
    rootCls: root ? (root.className || '').toString().split(' ')[0] : null,
    rootWidth: root ? Math.round(root.getBoundingClientRect().width) : null,
    containerWidths: [...new Set(containers.map((c) => c.w))].sort((a, b) => b - a).slice(0, 8),
    scrollH: de.scrollHeight,
    title: (document.querySelector('h1,h2,.room-header .rh-title') || {}).textContent?.trim()?.slice(0, 30) || null,
  }
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})

const results = []
for (const [name, route] of ROUTES) {
  const page = await browser.newPage()
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  page.on('pageerror', (e) => errs.push('PAGEERR ' + (e.message || e)))
  const rec = { name, route }
  try {
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
    await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
    await sleep(1400)
    await page.screenshot({ path: `${OUT}/${name}-1440.png`, fullPage: true })
    rec.desk = await page.evaluate(PROBE)
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 })
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${name}-390.png`, fullPage: true })
    rec.mob = await page.evaluate(PROBE)
    rec.errs = errs.slice(0, 3)
    rec.errCount = errs.length
  } catch (e) {
    rec.error = e.message
  }
  results.push(rec)
  console.log(`${rec.error ? 'ERR' : 'OK '} ${name.padEnd(22)} hOv=${rec.desk?.hOverflow} small=${rec.desk?.smallTargetCount} aria=${rec.desk?.ariaMissing} lc=${rec.desk?.lowContrastCount} mobLC=${rec.mob?.lowContrastCount} errs=${rec.errCount ?? '-'}`)
  await page.close()
}
await browser.close()
fs.writeFileSync('audit/ui_probe_full.json', JSON.stringify(results, null, 2))
console.log('DONE', results.length)
