// W2 第十四批：运行时真值实测（不改代码，只观测）
// 目的：① 拿到深/浅底 root 级令牌实际值 ② 拿到目标元素的 computed color/opacity/背景
// ③ 按探针同口径（祖先 opacity 累乘 + alpha 合成）预估改法是否达标
import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
import fs from 'node:fs'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const TARGETS = [
  '.agp-chip', '.agp-chip-num', '.agp-kind', '.agp-term',
  '.stp-chip', '.stp-chip-num', '.stp-season', '.stp-more', '.stp-en', '.stp-name',
]

const COLLECT = () => {
  const TARGETS = [
    '.agp-chip', '.agp-chip-num', '.agp-kind', '.agp-term',
    '.stp-chip', '.stp-chip-num', '.stp-season', '.stp-more', '.stp-en', '.stp-name',
  ]
  const root = document.documentElement
  const cs = getComputedStyle(root)
  const vars = {}
  for (const v of ['--text-primary', '--text-primary-rgb', '--text-secondary', '--text-muted',
    '--text-bright', '--text-dim', '--text-medium', '--accent', '--accent-rgb',
    '--accent-text', '--accent-text-rgb', '--bg-primary', '--card-bg']) {
    vars[v] = cs.getPropertyValue(v).trim()
  }

  const parse = (s) => {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    if (q.length < 3 || q.some(Number.isNaN)) return null
    return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
  }
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  })
  const lin = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
  const ratio = (a, b) => {
    const x = lum(a), y = lum(b)
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }
  const bgOf = (el) => {
    let n = el, chain = []
    while (n && n !== document.documentElement) {
      const st = getComputedStyle(n)
      const c = parse(st.backgroundColor)
      if (c && c.a > 0) {
        chain.push(n.className && typeof n.className === 'string'
          ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : n.tagName)
        if (c.a >= 0.999) return { p: c, chain: chain.join('>') }
        return { p: c, chain: chain.join('>'), partial: true }
      }
      const bi = st.backgroundImage
      if (bi && bi !== 'none' && /gradient/i.test(bi)) {
        const hexes = [...bi.matchAll(/rgba?\(([^)]+)\)/g)].map(m => parse(m[0])).filter(Boolean)
        if (hexes.length) {
          chain.push('.grad')
          return { p: hexes.reduce((m, x) => (lum(x) > lum(m) ? x : m)), chain: chain.join('>'), grad: true }
        }
      }
      chain.push(n.tagName)
      n = n.parentElement
    }
    const bs = parse(getComputedStyle(document.body).backgroundColor)
    return { p: bs || { r: 0, g: 0, b: 0, a: 1 }, chain: chain.join('>') }
  }
  const opOf = (el) => {
    let o = 1, n = el
    while (n && n !== document.documentElement) {
      o *= Number(getComputedStyle(n).opacity)
      n = n.parentElement
    }
    return o
  }

  const rows = []
  for (const sel of TARGETS) {
    const els = [...document.querySelectorAll(sel)].slice(0, 3)
    for (const el of els) {
      const st = getComputedStyle(el)
      const cp = parse(st.color)
      if (!cp) continue
      const opTot = opOf(el)
      let bg = bgOf(el)
      // 背景若有 alpha，先合成到更底层
      let guard = 0
      while (bg.partial && guard++ < 6) {
        const p = el
        // 简化：partial 背景直接按其自身 rgb 与白色/底色近似不合规 → 标记
        bg = { ...bg, partial: false }
      }
      const eff = over({ ...cp, a: cp.a * opTot }, bg.p)
      rows.push({
        sel, text: (el.textContent || '').trim().slice(0, 14),
        color: st.color, opSelf: +Number(st.opacity).toFixed(3), opTotal: +opTot.toFixed(3),
        bg: `rgb(${Math.round(bg.p.r)}, ${Math.round(bg.p.g)}, ${Math.round(bg.p.b)})`,
        chain: bg.chain, fs: Math.round(parseFloat(st.fontSize)),
        ratio: +ratio(eff, bg.p).toFixed(2),
      })
    }
  }
  return { vars, rows }
}

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoContext())
const page = await ctx.newPage()
await page.goto(BASE + '/seasonal', { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(2500)

const out = {}
out.deep = await page.evaluate(COLLECT)
await page.evaluate(async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
})
await sleep(1800)
out.light = await page.evaluate(COLLECT)

fs.writeFileSync('audit/_w2_b14_truth.json', JSON.stringify(out, null, 2))
for (const mode of ['deep', 'light']) {
  console.log('======== ' + mode.toUpperCase() + ' ========')
  console.log('VARS:', JSON.stringify(out[mode].vars, null, 1))
  for (const r of out[mode].rows) {
    const flag = r.ratio < 4.5 ? 'FAIL' : 'pass'
    console.log(`  ${flag} ${r.sel.padEnd(16)} ratio=${String(r.ratio).padStart(6)} fs=${r.fs} color=${r.color} op=${r.opSelf}/${r.opTotal} bg=${r.bg} chain=${r.chain} text=${JSON.stringify(r.text)}`)
  }
}
await browser.close()
