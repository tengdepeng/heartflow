// W2 浅底·/body 聚焦探针（v5 口径 + 数据播种）
// 仅测 /body 路由，切浅底（真实 store 路径 → deriveVars JS 翻转令牌），
// 并播种 body 日志/周期，使 v-if 条件段（.log-time/.cp-sub/.gh-dashboard-num small）渲染后被实测。
// 背景链 + 祖先 opacity 累乘 + alpha 合成 与 probe_light_v5.mjs 完全一致。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const PROBE = () => {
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
  const lumLin = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const ratLin = (a, b) => { const x = lumLin(a), y = lumLin(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const chainOf = (el) => { const a = []; let n = el; while (n && n !== de) { a.push(n); n = n.parentElement } return a }
  const opChain = (el) => { let acc = 1; for (const n of chainOf(el)) acc *= Number(getComputedStyle(n).opacity); return acc }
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
  const bgOf = (el) => {
    const anc = chainOf(el)
    const layers = []
    let opAcc = 1
    for (const n of anc) {
      const st = getComputedStyle(n)
      const q = parse(st.backgroundColor)
      opAcc *= Number(st.opacity)
      const g = gradLightest(st.backgroundImage)
      if (g) layers.push({ q: { ...g, a: opAcc } })
      else if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc } })
    }
    const bq = parse(getComputedStyle(document.body).backgroundColor)
    let acc = bq && bq.a > 0 ? { ...bq } : { r: 13, g: 11, b: 9, a: 1 }
    for (let i = layers.length - 1; i >= 0; i--) acc = layers[i].q.a >= 1 ? { ...layers[i].q } : over(layers[i].q, acc)
    return { p: { r: acc.r, g: acc.g, b: acc.b, a: 1 } }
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
    const eff = opTot >= 1 ? cp : over({ ...cp, a: opTot }, bg.p)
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
      text: t.slice(0, 18),
      ratio: +rt.toFixed(2), ratioLin: +rl.toFixed(2), need,
      wcagFail, linFail, isGlyph,
      color: st.color,
      opSelf: +opSelf.toFixed(2), opTotal: +opTot.toFixed(3),
      bgColor: `rgb(${Math.round(bg.p.r)}, ${Math.round(bg.p.g)}, ${Math.round(bg.p.b)})`,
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

const SEED = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/health.ts')
  const hs = mod.useHealthStore(pinia)
  const tries = []
  try { hs.addSleepLog({ hours: 7.5 }) } catch (e) { tries.push('sleep:' + e.message) }
  try { hs.addBodyLog('exercise', { minutes: 180, type: '跑步' }) } catch (e) { tries.push('ex:' + e.message) }
  try { hs.addBodyLog('meal', { note: '沙拉 鸡胸肉 蔬菜' }) } catch (e) { tries.push('meal:' + e.message) }
  try { hs.logCycle('2025-06-01', 5) } catch (e) { tries.push('cyc1:' + e.message) }
  try { hs.logCycle('2025-05-02', 6) } catch (e) { tries.push('cyc2:' + e.message) }
  // 经 greenhouse 写入 water 指标（影响 HydrationPanel 进度环/近7日）
  try {
    const gm = await import('/src/modules/body/index.ts')
    const gh = gm.useBodyGreenhouse(pinia)
    const seedMetrics = [['water', 2000], ['weight', 70], ['energy', 4], ['mood', 8], ['exercise', 180], ['sleep', 7.5], ['nutrition', 65], ['heart_rate', 62]]
    for (const [t, v] of seedMetrics) { try { gh.addMetric(t, v) } catch (e) { tries.push('m:' + t + ':' + e.message) } }
  } catch (e) { tries.push('water:' + e.message) }
  return tries.length ? ('seeded+warn:' + tries.join('|')) : 'seeded'
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())
const page = await ctx.newPage()
await page.setViewport({ width: 1440, height: 1200, deviceScaleFactor: 1 })
await page.goto(BASE + '/body', { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(1500)
const how = process.env.DARK ? 'dark-mode' : await page.evaluate(TO_LIGHT)
await sleep(1000)
const seedHow = await page.evaluate(SEED)
await sleep(1600)
const fails = await page.evaluate(PROBE)
await browser.close()

console.log('TO_LIGHT:', how, '| SEED:', seedHow)
console.log('=== /body 浅底 WCAG/线性 违规 (' + fails.length + ') ===')
const order = ['hp-hint', 'ov-value', 'ov-note', 'cp-sub', 'gh-dashboard', 'log-time', 'cycle', 'bar', 'legend', 'section', 'plant', 'ssf', 'bh-', 'pc-', 'bel', 'bg-', 'perception', 'ov-label']
fails.sort((a, b) => a.cls.localeCompare(b.cls))
for (const x of fails) {
  console.log([
    x.cls.padEnd(22),
    'txt=' + x.text.padEnd(18),
    'ratio=' + String(x.ratio).padStart(5),
    'need=' + x.need,
    x.wcagFail ? 'WCAG✗' : 'lin✗ ',
    'opS=' + x.opSelf,
    'opT=' + x.opTotal,
    'fs=' + x.fontSize,
    'color=' + x.color,
    'bg=' + x.bgColor,
  ].join(' | '))
}
fs.writeFileSync('audit/_w2_body_focus.json', JSON.stringify(fails, null, 2))
