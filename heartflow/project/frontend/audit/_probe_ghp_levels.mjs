// W2 第十四批 · ghp 等级色专项探针
// 目的：主探针只采到「当前档」（需要灌溉/thirsty），其余 4 档是潜在失败。
// 本探针强制逐档切换 class，实测每一档在浅底/深底下的真实计算色与对比度，
// 并逐字节核验深底值守恒（深底计算色必须等于模块内联注入的原色）。
//
// 口径与 probe_light_v5 一致（v5c：颜色自身 alpha × 祖先 opacity 累乘后再与背景合成）。
// 运行前置：VITE_DEV_PORT=1025 的 vite dev server 常驻（127.0.0.1，非 localhost）。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://127.0.0.1:1025/#'
const ROUTE = '/garden'
const OUT = process.env.OUT || 'ui_probe_ghp_levels.json'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// 与 emotion-bridge.ts 的 5 档一一对应（label, key, 模块原色）
const LEVELS = [
  ['阳光明媚', 'sunny', '#f0c040'],
  ['微风和煦', 'breeze', '#80b8d0'],
  ['多云转晴', 'cloudy', '#9080b8'],
  ['需要灌溉', 'thirsty', '#c05050'],
  ['待播种', 'sowing', '#95a5a6'],
]

// 页面内测量：读计算色 + 真实背景合成 + WCAG 对比度
const MEASURE = (key, srcColor) => {
  const de = document.documentElement
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c || '')
    if (!m) return null
    const q = m[1].split(',').map((x) => parseFloat(x))
    return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
  }
  const lum = (c) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

  const el = document.querySelector('.ghp-level')
  if (!el) return { error: 'no .ghp-level element' }

  // 切到目标档：class 换档 + 内联源色换档（模拟模块换档）
  el.className = 'ghp-level ghp-level--' + key
  el.style.setProperty('--ghp-level-src', srcColor)

  const chain = []
  for (let n = el; n && n !== de; n = n.parentElement) chain.push(n)

  // 背景合成（含祖先 opacity 累乘）
  let opAcc = 1
  const layers = []
  for (const n of chain) {
    const st = getComputedStyle(n)
    const q = parse(st.backgroundColor)
    opAcc *= Number(st.opacity)
    if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc } })
  }
  const bq = parse(getComputedStyle(document.body).backgroundColor)
  let acc = bq && bq.a > 0 ? { ...bq } : { r: 13, g: 11, b: 9, a: 1 }
  for (let i = layers.length - 1; i >= 0; i--) {
    const L = layers[i]
    acc = L.q.a >= 1 ? { ...L.q } : over(L.q, acc)
  }

  // 前景：计算色 + 自身及祖先 opacity 累乘
  const st = getComputedStyle(el)
  const cp = parse(st.color)
  let opTotal = 1
  for (const n of chain) opTotal *= Number(getComputedStyle(n).opacity)
  const fg = { ...cp, a: cp.a * opTotal }
  const eff = fg.a >= 1 ? { ...fg } : over(fg, acc)

  const fontSize = parseFloat(st.fontSize)
  const need = fontSize >= 24 || (fontSize >= 18.66 && Number(st.fontWeight) >= 700) ? 3 : 4.5

  return {
    computedColor: st.color,
    colorToken: st.getPropertyValue('--w2-ghp-level-fg').trim() || null,
    srcVar: st.getPropertyValue('--ghp-level-src').trim() || null,
    bg: `rgb(${Math.round(acc.r)}, ${Math.round(acc.g)}, ${Math.round(acc.b)})`,
    ratio: Math.round(ratio(eff, acc) * 100) / 100,
    need,
    fontSize,
    pass: ratio(eff, acc) >= need,
  }
}

// 走真实 store 路径切浅底（与 probe_light_v5 同源）
const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const results = { light: [], deep: [] }
const consoleErrors = []

for (const theme of ['light', 'deep']) {
  const ctx = await browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext()
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${theme}] ${m.text()}`) })
  page.on('pageerror', (e) => consoleErrors.push(`[${theme}] pageerror: ${e.message}`))
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + ROUTE, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1500)
  if (theme === 'light') {
    await page.evaluate(TO_LIGHT)
    await sleep(1200)
  }
  const bgAttr = await page.evaluate(() => document.documentElement.getAttribute('data-bg'))
  for (const [label, key, src] of LEVELS) {
    const m = await page.evaluate(MEASURE, key, src)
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
    if (r.error) { console.log(`ERROR ${r.label}: ${r.error}`); allPass = false; continue }
    const deepNote = theme === 'deep' ? ` | 守恒:${r.computedColor === r.src ? 'OK' : 'MISMATCH(' + r.computedColor + ' vs ' + r.src + ')'}` : ''
    const ok = r.pass ? 'PASS' : 'FAIL'
    if (!r.pass) allPass = false
    console.log(`${ok} ${r.label.padEnd(5)} key=${r.key.padEnd(8)} color=${r.computedColor.padEnd(22)} bg=${r.bg.padEnd(20)} ratio=${String(r.ratio).padStart(5)} need=${r.need}${deepNote}`)
  }
}
console.log(`\nconsole error: ${consoleErrors.length}`)
consoleErrors.slice(0, 10).forEach((e) => console.log('  ' + e))
console.log(allPass ? '\n结论：5 档全部达标' : '\n结论：存在未达标档位')
