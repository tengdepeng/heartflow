// W2 G1 修法推算器：从 scoped 探针实测数据推导每个类的最小可达 alpha / 深色取值
const fs = require('fs')
const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
const lum = (c) => 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) })
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const P = (s) => {
  const t = String(s).trim()
  if (t.startsWith('#')) { const n = parseInt(t.slice(1), 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 } }
  const m = t.match(/rgba?\(([^)]+)\)/)
  const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
  return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
}
const RGB = (s) => {
  if (typeof s === 'object') return s
  const t = String(s).trim()
  if (t.includes(',')) { const q = t.split(/[,\s/]+/).filter(Boolean).map(Number); return { r: q[0], g: q[1], b: q[2] } }
  const c = P(t); return { r: c.r, g: c.g, b: c.b }
}

// 组合后的有效色（颜色 alpha × 祖先 opacity 乘积）压在 bg 上的实际 ratio
function effRatio(colorStr, opacity, bgStr) {
  const cp = P(colorStr); const bg = P(bgStr)
  return ratio(over({ ...cp, a: cp.a * opacity }, bg), bg)
}
// 纯 alpha 扫描：给定墨色 rgb 与 bg，最小 alpha 使 ratio 达标
function minAlpha(rgbStr, bgStr, need, cap = 1) {
  const c = RGB(rgbStr)
  for (let a = 0.05; a <= cap + 1e-9; a += 0.01) {
    if (effRatio(`rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(2)})`, 1, bgStr) >= need) return +a.toFixed(2)
  }
  return null
}
// 给定目标 alpha，报告 ratio
const at = (rgbStr, a, bgStr) => effRatio(`rgba(${rgbStr}, ${a})`, 1, bgStr)

// ---- 从探针实测数据取每类最不利 bg ----
const probe = JSON.parse(fs.readFileSync(__dirname + '/ui_probe_light_v5_scoped.json', 'utf8'))
const want = new Set(process.argv.slice(2))
const agg = {}
for (const route of Object.keys(probe)) {
  for (const e of probe[route]) {
    if (!want.has(e.cls)) continue
    const k = e.cls
    if (!agg[k]) agg[k] = { bgs: new Map(), need: e.need, col: e.color, op: e.opSelf, n: 0, isGlyph: e.isGlyph }
    agg[k].bgs.set(e.bgColor, (agg[k].bgs.get(e.bgColor) || 0) + 1)
    agg[k].n++
    if (e.need > agg[k].need) agg[k].need = e.need
    if (e.opSelf < agg[k].op) agg[k].op = e.opSelf
  }
}

// 墨色：浅底翻转后的实际值
const INK = {
  'ink237': '64, 50, 38',   // --hf-ink-warm-237-224-212-rgb 浅底
  'ink221': '64, 55, 38',   // --hf-ink-warm-232-221-200-rgb 浅底
  'ink228': '59, 55, 43',   // --hf-ink-warm-232-228-216-rgb 浅底
  'accent': '32, 20, 123',  // --accent-text-rgb 浅底（#7c6cf0 加深版）
  'deepink': '31, 27, 22',  // 浅底深墨
}

for (const [cls, a] of Object.entries(agg)) {
  const bgs = [...a.bgs.keys()]
  console.log(`\n=== .${cls}  n=${a.n} need=${a.need} glyph=${a.isGlyph} op=${a.op} cur=${a.col}`)
  for (const bg of bgs) {
    const lumBg = lum(P(bg))
    console.log(`   bg=${bg}  (lum=${lumBg.toFixed(3)})`)
    for (const [k, v] of Object.entries(INK)) {
      const ma = minAlpha(v, bg, a.need)
      if (ma !== null) console.log(`      ${k.padEnd(8)} minAlpha=${ma.toFixed(2)}  ratio@0.75=${at(v, 0.75, bg).toFixed(2)} ratio@0.8=${at(v, 0.8, bg).toFixed(2)} ratio@0.85=${at(v, 0.85, bg).toFixed(2)} ratio@0.9=${at(v, 0.9, bg).toFixed(2)} ratio@1=${at(v, 1, bg).toFixed(2)}`)
    }
  }
}
