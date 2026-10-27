// W2 第十四批 · chp 等级色专项探针（5 档全量 + 非文本填充的真实对比）
// 关注点：
//  ① 5 档徽章/分数在浅底的真实文字对比度（主探针覆盖不到 /cognition 路由）；
//  ② 进度条填充属「非文本图形」（WCAG 1.4.11，阈值 3:1），须对比**轨道底**而非自身底；
//  ③ 深底值守恒：计算色必须与模块原色数值一致。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://127.0.0.1:1025/#'
const OUT = process.env.OUT || 'ui_probe_chp_levels.json'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// cognition-bridge.ts 的 5 档（label, key, 模块原色）
const LEVELS = [
  ['卓越', 'excellence', '#27ae60'],
  ['良好', 'good', '#3498db'],
  ['发展中', 'growing', '#f39c12'],
  ['起步', 'starting', '#e67e22'],
  ['待开启', 'idle', '#95a5a6'],
]
// 徽章自有色（与模块色略有差异，浅底翻深须各自计算）
const BADGE_SRC = { excellence: '#27ae60', good: '#3498db', growing: '#f0b03a', starting: '#e0955a', idle: '#95a5a6' }

const MEASURE = (key, srcColor, badgeSrc) => {
  const de = document.documentElement
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const q = m[1].split(',').map(parseFloat); return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 } }
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const toStr = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`

  // 背景合成：祖先链（不含自身）自底向上
  const bgOf = (el) => {
    const anc = []; for (let n = el.parentElement; n && n !== de; n = n.parentElement) anc.push(n)
    let opAcc = 1; const layers = []
    for (const n of anc) { const st = getComputedStyle(n); const q = parse(st.backgroundColor); opAcc *= Number(st.opacity); if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc } }) }
    const bq = parse(getComputedStyle(document.body).backgroundColor)
    let acc = bq && bq.a > 0 ? { ...bq } : { r: 13, g: 11, b: 9, a: 1 }
    for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; acc = L.q.a >= 1 ? { ...L.q } : over(L.q, acc) }
    return acc
  }
  const opOf = (el) => { let a = 1; for (let n = el; n && n !== de; n = n.parentElement) a *= Number(getComputedStyle(n).opacity); return a }

  const out = { badge: null, num: null, fill: null }

  // ① 徽章（文字 12px）：换档 + 换自身底色
  const badge = document.querySelector('.chp-level')
  if (badge) {
    badge.className = 'chp-level chp-level--' + key
    badge.style.backgroundColor = badgeSrc
    const st = getComputedStyle(badge)
    const bg = bgOf(badge)
    // 徽章自身有 alpha 底 ⇒ 其文字实际底色 = 自身底叠祖先底
    const own = parse(st.backgroundColor)
    const effBg = own && own.a < 1 ? over({ ...own, a: own.a * opOf(badge) }, bg) : bg
    const cp = parse(st.color)
    const fg = { ...cp, a: cp.a * opOf(badge) }
    const eff = fg.a >= 1 ? { ...fg } : over(fg, effBg)
    const fs = parseFloat(st.fontSize)
    out.badge = { color: st.color, bg: toStr(effBg), ratio: Math.round(ratio(eff, effBg) * 100) / 100, need: 4.5, fs, pass: ratio(eff, effBg) >= 4.5 }
  }

  // ② 分数（40px 粗体，阈值 3.0）
  const num = document.querySelector('.chp-health-num')
  if (num) {
    num.className = 'chp-health-num chp-health-num--' + key
    num.style.setProperty('--chp-level-src', srcColor)
    const st = getComputedStyle(num)
    const bg = bgOf(num)
    const cp = parse(st.color)
    const fg = { ...cp, a: cp.a * opOf(num) }
    const eff = fg.a >= 1 ? { ...fg } : over(fg, bg)
    const fs = parseFloat(st.fontSize)
    const need = fs >= 24 || (fs >= 18.66 && Number(st.fontWeight) >= 700) ? 3 : 4.5
    out.num = { color: st.color, bg: toStr(bg), ratio: Math.round(ratio(eff, bg) * 100) / 100, need, fs, pass: ratio(eff, bg) >= need }
  }

  // ③ 进度条填充（非文本图形，阈值 3.1）：填充色 vs **轨道底**（.chp-bar 的背景合成）
  const fill = document.querySelector('.chp-bar-fill')
  const track = document.querySelector('.chp-bar')
  if (fill && track) {
    fill.className = 'chp-bar-fill chp-bar-fill--' + key
    fill.style.setProperty('--chp-level-src', srcColor)
    const st = getComputedStyle(fill)
    const tBg = bgOf(track)
    const own = parse(st.backgroundColor)
    const fg = own && own.a < 1 ? over({ ...own, a: own.a * opOf(fill) }, tBg) : { ...own }
    out.fill = { color: st.backgroundColor, trackBg: toStr(tBg), ratio: Math.round(ratio(fg, tBg) * 100) / 100, need: 3.1, pass: ratio(fg, tBg) >= 3.1 }
  }
  return out
}

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

const browser = await p.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'] })
const results = { light: [], deep: [] }
const consoleErrors = []
for (const theme of ['light', 'deep']) {
  const ctx = await browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext()
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${theme}] ${m.text()}`) })
  page.on('pageerror', (e) => consoleErrors.push(`[${theme}] pageerror: ${e.message}`))
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + '/cognition', { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1500)
  if (theme === 'light') { await page.evaluate(TO_LIGHT); await sleep(1200) }
  const bgAttr = await page.evaluate(() => document.documentElement.getAttribute('data-bg'))
  for (const [label, key, src] of LEVELS) {
    const m = await page.evaluate(MEASURE, key, src, BADGE_SRC[key])
    results[theme].push({ label, key, src, dataBg: bgAttr, ...m })
  }
  await ctx.close()
}
await browser.close()
fs.writeFileSync('audit/' + OUT, JSON.stringify(results, null, 2))

let allPass = true
for (const theme of ['light', 'deep']) {
  console.log(`\n===== ${theme.toUpperCase()} =====`)
  for (const r of results[theme]) {
    const b = r.badge, n = r.num, f = r.fill
    const tag = (x) => (x ? (x.pass ? 'PASS' : 'FAIL') : '----')
    if ((b && !b.pass) || (n && !n.pass) || (f && !f.pass)) allPass = false
    console.log(`badge=${tag(b)} num=${tag(n)} fill=${tag(f)}  ${r.label.padEnd(4)} key=${r.key.padEnd(11)}`)
    if (b) console.log(`        badge color=${b.color} bg=${b.bg} r=${b.ratio} need=${b.need}`)
    if (n) console.log(`        num   color=${n.color} bg=${n.bg} r=${n.ratio} need=${n.need}`)
    if (f) console.log(`        fill  color=${f.color} track=${f.trackBg} r=${f.ratio} need=${f.need}`)
  }
}
console.log(`\nconsole error: ${consoleErrors.length}`)
consoleErrors.slice(0, 5).forEach((e) => console.log('  ' + e))
console.log(allPass ? '\n结论：5 档 × 3 元素全部达标' : '\n结论：存在未达标项')
