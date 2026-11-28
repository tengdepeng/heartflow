// 靶向探针：仅测 body-wisdom 路由，深底 + 浅底双模式。
// 复用 probe_light_v5.mjs 的 PROBE / TO_LIGHT 口径（一字不改，保证口径一致）。
// 用法：node audit/_probe_tcp.mjs  → 产出 audit/_tcp_deep.json / _tcp_light.json
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://127.0.0.1:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const ROUTES = (process.env.PROBE_ROUTES || 'body-wisdom:/body-wisdom')
  .split(',').map((s) => { const [n, p] = s.split(':'); return [n, p || '/' + n]; })

const PROBE = () => {
  const de = document.documentElement
  const forceShown = (el) => {
    if (!el) return
    el.style.setProperty('transition', 'none', 'important')
    el.style.setProperty('opacity', '1', 'important')
    void el.offsetHeight
  }
  // .nav-bar：沉浸态被 .app-shell.chrome-hidden 强制 opacity:0（v3 起已处理）
  forceShown(document.querySelector('.nav-bar'))
  // bar-* 盲区根因：浮动底栏两层自动稀释，v3~v5 探针均漏掉
  //   ① .app-shell.chrome-hidden .floating-nav { opacity: 0 }（沉浸自动隐藏）
  //   ② .floating-nav__drag.bar-idle .bar-cluster { opacity: 0.45 }（空闲收缩）
  // 只显形 .nav-bar 时，bar-* 测到的是淡出中间态（opTotal 0.05~0.73），
  // 实测 72 条 bar-* 的 wcagFail 全落在此区间——非颜色缺陷。
  // 两层都强制显形后 opTotal 回到 1，测的才是设计态颜色对比度。
  // 用内联 important + 先掐 transition 再置 opacity + reflow，沿用 .nav-bar 范式；
  // 不注入全局 transition:none（实测会取消进行中的过渡令 opacity 落回 0，更糟）。
  document.querySelectorAll('.floating-nav, .floating-nav .bar-cluster').forEach(forceShown)
  const parse = (s) => {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    if (q.length < 3 || q.some(Number.isNaN)) return null
    return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
  }
  const gradLightest = (img) => {
    if (!img || img === 'none' || !/gradient/i.test(img)) return null
    const stops = []
    let m
    const hexRe = /#([0-9a-fA-F]{3,8})\b/g
    while ((m = hexRe.exec(img))) {
      let h = m[1]
      if (h.length === 3) h = h.split('').map(c => c + c).join('')
      if (h.length >= 8) h = h.slice(0, 6)
      if (h.length !== 6) continue
      stops.push({ r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) })
    }
    const rgbRe = /rgba?\(([^)]+)\)/g
    while ((m = rgbRe.exec(img))) {
      const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
      if (q.length < 3 || q.some(Number.isNaN)) continue
      stops.push({ r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 })
    }
    if (!stops.length || stops.some(s => s.a < 1)) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))
  }
  const lum = (c) => {
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const lumLin = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const ratLin = (a, b) => { const x = lumLin(a), y = lumLin(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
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
      const cls = (n.className || '').toString().split(' ')[0] || n.tagName.toLowerCase()
      const g = gradLightest(st.backgroundImage)
      if (g) layers.push({ q: { ...g, a: opAcc }, cls })
      else if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc }, cls })
    }
    const bq = parse(getComputedStyle(document.body).backgroundColor)
    let acc = bq && bq.a > 0 ? { ...bq } : { r: 13, g: 11, b: 9, a: 1 }
    for (let i = layers.length - 1; i >= 0; i--) {
      const L = layers[i]
      acc = L.q.a >= 1 ? { ...L.q } : over(L.q, acc)
    }
    return { p: { r: acc.r, g: acc.g, b: acc.b, a: 1 }, chain: layers.slice(0, 3).map(l => l.cls).reverse().join('>') }
  }
  const EMOJI = /\p{Emoji_Presentation}/u
  const hasAlnum = /[0-9A-Za-z\u4e00-\u9fff]/
  const out = []
  const els = document.querySelectorAll('p,span,div,li,td,th,h1,h2,h3,h4,h5,h6,label,a,button,small,em,strong')
  for (const el of els) {
    if (el.children.length > 0) continue
    const t = (el.textContent || '').trim()
    if (!t || t.length > 60) continue
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden') continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const opSelf = Number(st.opacity)
    if (opSelf < 0.05) continue
    const isDisabled = (() => {
      if (el.disabled === true) return true
      if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return true
      const fs2 = el.closest && el.closest('fieldset[disabled]')
      return !!fs2
    })()
    if (isDisabled) continue
    const cp = parse(st.color)
    if (!cp) continue
    if (EMOJI.test(t)) continue
    const opTot = opChain(el)
    if (opTot < 0.02) continue
    const bg = bgOf(el)
    const eff = over({ ...cp, a: cp.a * opTot }, bg.p)
    const rt = ratio(eff, bg.p)
    const rl = ratLin(eff, bg.p)
    const fs = parseFloat(st.fontSize)
    const bold = Number(st.fontWeight) >= 700
    const isGlyph = !hasAlnum.test(t)
    const need = isGlyph ? 3 : (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5
    const wcagFail = rt < need
    const linFail = rl < need
    if (!wcagFail && !linFail) continue
    out.push({
      cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      text: t.slice(0, 16),
      ratio: +rt.toFixed(2), ratioLin: +rl.toFixed(2), need,
      wcagFail, linFail, isGlyph,
      color: st.color,
      opSelf: +opSelf.toFixed(2), opTotal: +opTot.toFixed(3),
      bgColor: `rgb(${Math.round(bg.p.r)}, ${Math.round(bg.p.g)}, ${Math.round(bg.p.b)})`,
      bgChain: bg.chain,
      fontSize: Math.round(fs),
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

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const newCtx = browser.createBrowserContext
  ? () => browser.createBrowserContext()
  : () => browser.createIncognitoBrowserContext()

async function runRoute(mode, [name, path]) {
  const ctx = await newCtx()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 })
  await page.goto(BASE + path, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  let how = 'deep(default)'
  if (mode === 'light') { how = await page.evaluate(TO_LIGHT); await sleep(1200) }
  const data = await page.evaluate(PROBE)
  await ctx.close()
  return { data, how }
}

const deep = new Map()
const light = new Map()
for (const r of ROUTES) {
  deep.set(r[0], (await runRoute('deep', r)).data)
  light.set(r[0], (await runRoute('light', r)).data)
}

const PREFIX = process.env.OUT_PREFIX || '_route'
fs.writeFileSync(`audit/${PREFIX}_deep.json`, JSON.stringify(Object.fromEntries(deep), null, 2))
fs.writeFileSync(`audit/${PREFIX}_light.json`, JSON.stringify(Object.fromEntries(light), null, 2))

const PFX = process.env.CLS_PREFIX || ''
for (const mode of ['deep', 'light']) {
  const m = mode === 'deep' ? deep : light
  let tot = 0
  for (const [name, arr] of m) {
    const f = arr.filter((x) => x.wcagFail && (!PFX || (x.cls || '').startsWith(PFX)))
    tot += f.length
    console.log(`\n=== ${mode.toUpperCase()} [${name}] ${PFX ? 'cls ' + PFX + ' ' : ''}WCAG failures: ${f.length} (总元素 ${arr.length}) ===`)
    for (const x of f.slice(0, 30)) console.log(`  ${x.cls.padEnd(24)} ratio=${x.ratio} need=${x.need} fs=${x.fontSize} color=${x.color} bg=${x.bgColor}`)
  }
  console.log(`--- ${mode} 合计 ${tot} ---`)
}
await browser.close()
