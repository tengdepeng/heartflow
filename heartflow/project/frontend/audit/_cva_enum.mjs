// 枚举 /carrier-editor 上所有 .cva-* 叶子文本元素的真实 color/bg/ratio（不过滤失败项）
// 目的：确认 cva 元素真实渲染 + 实测对比度，而非只看"探针没报错"。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://127.0.0.1:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const ENUM = () => {
  const de = document.documentElement
  const parse = (s) => {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    if (q.length < 3 || q.some(Number.isNaN)) return null
    return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
  }
  const lum = (c) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const chainOf = (el) => { const a = []; let n = el; while (n && n !== de) { a.push(n); n = n.parentElement } return a }
  const opChain = (el) => { let acc = 1; for (const n of chainOf(el)) acc *= Number(getComputedStyle(n).opacity); return acc }
  const bgOf = (el) => {
    const anc = chainOf(el)
    const layers = []
    let opAcc = 1
    for (const n of anc) {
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
    return { r: acc.r, g: acc.g, b: acc.b, a: 1 }
  }
  const out = []
  for (const el of document.querySelectorAll('[class*="cva"]')) {
    if (el.children.length > 0) continue
    const t = (el.textContent || '').trim()
    if (!t || t.length > 60) continue
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden') continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const cp = parse(st.color)
    if (!cp) continue
    const opTot = opChain(el)
    const bg = bgOf(el)
    const eff = over({ ...cp, a: cp.a * opTot }, bg)
    const rt = ratio(eff, bg)
    const fs = parseFloat(st.fontSize)
    const bold = Number(st.fontWeight) >= 700
    const need = (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5
    out.push({
      cls: (el.className || '').toString().split(' ')[0],
      text: t.slice(0, 18),
      ratio: +rt.toFixed(2), need,
      pass: rt >= need,
      color: st.color,
      bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
      fs: Math.round(fs),
    })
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
for (const mode of ['deep', 'light']) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + '/decoration-workshop', { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  if (mode === 'light') { await page.evaluate(TO_LIGHT); await sleep(1200) }
  const data = await page.evaluate(ENUM)
  await ctx.close()
  const fails = data.filter(x => !x.pass)
  const byCls = {}
  for (const x of data) { (byCls[x.cls] = byCls[x.cls] || []).push(x) }
  console.log(`\n===== ${mode.toUpperCase()} cva elements rendered: ${data.length} ; FAIL(pass=false): ${fails.length} =====`)
  for (const cls of Object.keys(byCls).sort()) {
    const xs = byCls[cls]
    const min = Math.min(...xs.map(x => x.ratio))
    const bad = xs.filter(x => !x.pass)
    console.log(`  ${cls.padEnd(22)} n=${String(xs.length).padEnd(3)} minRatio=${min.toFixed(2)} need=${xs[0].need} ${bad.length ? 'FAILx' + bad.length : 'PASS'} color=${xs[0].color} bg=${xs[0].bg}`)
  }
}
await browser.close()
