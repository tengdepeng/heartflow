import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
import fs from 'fs'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1001/#'
const OUT = 'audit/shots-light'
fs.mkdirSync(OUT, { recursive: true })

// 选取代表性房间（覆盖浅底破版风险最高的面：表单/面板/卡片）
const ROUTES = [
  ['home', '/'],
  ['garden', '/garden'],
  ['settings', '/settings'],
  ['anchor', '/anchor'],
  ['relations', '/relations'],
  ['seasonal', '/seasonal'],
  ['time-corridor', '/time-corridor'],
  ['advisors', '/advisors'],
  ['goals', '/goals'],
  ['reading', '/reading'],
  ['worklog', '/worklog'],
  ['bag', '/bag'],
  ['rest', '/rest'],
  ['career', '/career'],
  ['study', '/study'],
  ['material-workshop', '/material-workshop'],
  ['craft', '/craft'],
  ['wisdom', '/wisdom'],
  ['knowledge', '/knowledge'],
  ['discipline-workshop', '/discipline-workshop'],
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 浅色模式注入：查 style.ts 如何置 data-bg
const PROBE = () => {
  const de = document.documentElement
  const lum = (rgb) => {
    const m = (rgb || '').match(/[\d.]+/g)
    if (!m) return null
    const [r, g, b, a = '1'] = m.map(Number)
    if (a === 0) return null
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const bgOf = (el) => {
    let n = el
    while (n && n !== de) {
      const st = getComputedStyle(n)
      const m = (st.backgroundColor || '').match(/[\d.]+/g)
      const a = m && m.length > 3 ? Number(m[3]) : 1
      if (a > 0.5) { const l = lum(st.backgroundColor); if (l !== null) return l }
      n = n.parentElement
    }
    return lum(getComputedStyle(document.body).backgroundColor) ?? 0
  }
  const bad = []
  const els = document.querySelectorAll('p,span,div,li,td,th,h1,h2,h3,h4,h5,h6,label,a,button,small,em,strong')
  for (const el of els) {
    if (el.children.length > 0) continue
    const t = (el.textContent || '').trim()
    if (!t || t.length > 80) continue
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const lf = lum(st.color)
    if (lf === null) continue
    const lb = bgOf(el)
    const ratio = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05)
    const fs = parseFloat(st.fontSize)
    const bold = Number(st.fontWeight) >= 700
    const need = (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5
    if (ratio < need) bad.push({ t: t.slice(0, 24), ratio: +ratio.toFixed(2), need, cls: (el.className || '').toString().split(' ')[0] })
  }
  const hOverflow = de.scrollWidth - de.clientWidth
  return {
    bgAttr: de.getAttribute('data-bg'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    lowContrastCount: bad.length,
    lowContrast: bad.slice(0, 10),
    hOverflow,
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
    await sleep(1200)
    // 切浅底：复刻 stores/style.ts applyEnvironmentConfig('light') 的完整路径
    // （CSS [data-bg=light] 段 + LIGHT_FLIP 内联翻转，缺一则不真实）
    await page.evaluate(() => {
      const LIGHT_FLIP = {
        '--text-primary': '#1f1b16',
        '--text-secondary': 'rgba(31,27,22,0.6)',
        '--text-muted': 'rgba(31,27,22,0.6)',
        '--text-high': 'rgba(31,27,22,0.92)',
        '--text-medium': 'rgba(31,27,22,0.75)',
        '--text-medium-rgb': '31, 27, 22',
        '--bg-input': 'rgba(31,27,22,0.04)',
        '--text-dim': 'rgba(31,27,22,0.7)',
        '--text-bright': 'rgba(31,27,22,0.82)',
        '--text-faint': 'rgba(31,27,22,0.55)',
        '--text-low': 'rgba(31,27,22,0.7)',
        '--bg-secondary': 'rgba(0,0,0,0.03)',
        '--bg-card': 'rgba(255,255,255,0.65)',
        '--bg-card-hover': 'rgba(255,255,255,0.9)',
        '--bg-surface': 'rgba(255,255,255,0.5)',
        '--border-color': 'rgba(31,27,22,0.12)',
        '--border': 'rgba(31,27,22,0.12)',
      }
      const root = document.documentElement
      root.style.setProperty('--bg-primary', '#f5f3ee')
      document.body.style.background = '#f5f3ee'
      for (const [k, v] of Object.entries(LIGHT_FLIP)) root.style.setProperty(k, v)
      root.setAttribute('data-bg', 'light')
      window.dispatchEvent(new Event('resize'))
    })
    await sleep(1200)
    rec.light = await page.evaluate(PROBE)
    await page.screenshot({ path: `${OUT}/${name}-light-1440.png`, fullPage: true })
    rec.errCount = errs.length
    rec.errs = errs.slice(0, 2)
  } catch (e) { rec.error = e.message }
  results.push(rec)
  console.log(`${rec.error ? 'ERR' : 'OK '} ${name.padEnd(22)} bg=${rec.light?.bgAttr} bodyBg=${rec.light?.bodyBg} LC=${rec.light?.lowContrastCount} hOv=${rec.light?.hOverflow} errs=${rec.errCount ?? '-'}`)
  await page.close()
}
await browser.close()
fs.writeFileSync('audit/ui_probe_light.json', JSON.stringify(results, null, 2))
console.log('DONE')
