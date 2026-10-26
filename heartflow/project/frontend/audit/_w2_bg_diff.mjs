// 受控对照：同一 DOM 同一时刻，用「旧 bgOf（只认 alpha>0.5）」与「新 bgOf（逐层合成）」
// 各自算对比度，定位 200 → 1484 的暴涨到底来自哪里。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const ROUTES = [['goals', '/goals'], ['home', '/'], ['body', '/body'], ['advisors', '/advisors']]

const PROBE = () => {
  const de = document.documentElement
  const parse = (s) => {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    if (p.length < 3 || p.some(Number.isNaN)) return null
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
  }
  const lumLin = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
  const rat = (a, b) => { const x = lumLin(a), y = lumLin(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

  // 旧口径：第一个 alpha>0.5 的祖先（含自身）
  const bgOld = (el) => {
    let n = el
    while (n && n !== de) {
      const q = parse(getComputedStyle(n).backgroundColor)
      if (q && q.a > 0.5) return { p: q, from: (n.className || '').toString().split(' ')[0] || n.tagName.toLowerCase() }
      n = n.parentElement
    }
    const q = parse(getComputedStyle(document.body).backgroundColor)
    return { p: q || { r: 13, g: 11, b: 9, a: 1 }, from: 'body' }
  }
  // 新口径：逐层 alpha 合成
  const bgNew = (el) => {
    const layers = []
    let n = el
    while (n && n !== de) {
      const q = parse(getComputedStyle(n).backgroundColor)
      if (q && q.a > 0) layers.push({ q, cls: (n.className || '').toString().split(' ')[0] || n.tagName.toLowerCase() })
      n = n.parentElement
    }
    const bq = parse(getComputedStyle(document.body).backgroundColor)
    let acc = bq && bq.a > 0 ? { ...bq } : { r: 13, g: 11, b: 9, a: 1 }
    for (let i = layers.length - 1; i >= 0; i--) {
      const L = layers[i]
      acc = L.q.a >= 1 ? { ...L.q } : over(L.q, acc)
    }
    return { p: { r: acc.r, g: acc.g, b: acc.b, a: 1 }, from: layers[0] ? layers[0].cls : 'body' }
  }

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
    const op = Number(st.opacity)
    if (op < 0.05) continue
    const cp = parse(st.color)
    if (!cp) continue
    const fs = parseFloat(st.fontSize)
    const bold = Number(st.fontWeight) >= 700
    const need = (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5
    const o = bgOld(el), nw = bgNew(el)
    const effO = op >= 1 ? cp : over({ ...cp, a: op }, o.p)
    const effN = op >= 1 ? cp : over({ ...cp, a: op }, nw.p)
    const rO = rat(effO, o.p), rN = rat(effN, nw.p)
    const fO = rO < need, fN = rN < need
    if (!fO && !fN) continue
    out.push({
      cls: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      text: t.slice(0, 14),
      color: st.color, op,
      oldFail: fO, newFail: fN,
      rOld: +rO.toFixed(2), rNew: +rN.toFixed(2), need,
      bgOld: `rgba(${Math.round(o.p.r)},${Math.round(o.p.g)},${Math.round(o.p.b)},${o.p.a})`,
      bgNew: `rgb(${Math.round(nw.p.r)},${Math.round(nw.p.g)},${Math.round(nw.p.b)})`,
      fromOld: o.from, fromNew: nw.from,
    })
  }
  return out
}

const browser = await p.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'] })
const all = {}
for (const [name, route] of ROUTES) {
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 1000 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1500)
  const res = await page.evaluate(PROBE)
  all[name] = res
  const o = res.filter(x => x.oldFail).length
  const n = res.filter(x => x.newFail).length
  const both = res.filter(x => x.oldFail && x.newFail).length
  const onlyNew = res.filter(x => !x.oldFail && x.newFail).length
  const onlyOld = res.filter(x => x.oldFail && !x.newFail).length
  console.log(`${name.padEnd(10)} 旧失败 ${String(o).padStart(3)}  新失败 ${String(n).padStart(3)}  共有 ${String(both).padStart(3)}  仅新 ${String(onlyNew).padStart(3)}  仅旧 ${String(onlyOld).padStart(3)}`)
  await page.close()
}
fs.writeFileSync('audit/_w2_bg_diff.json', JSON.stringify(all, null, 2))
await browser.close()
console.log('→ audit/_w2_bg_diff.json')
