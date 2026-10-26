// 对比度计算器：给定前景色（可带 alpha）与背景色，算 WCAG ratio。
// 用法：node audit/_w2_ratio.cjs
const fs = require('fs')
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
const rgb = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`

// 读 design-tokens.css 的深底 :root 与浅底段取值
const css = fs.readFileSync('E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css', 'utf8')
function tokenVals(name) {
  const re = new RegExp(`--${name}:\\s*([^;]+);`, 'g')
  const out = []
  let m
  while ((m = re.exec(css))) out.push(m[1].trim())
  return out
}

// 墨色通道：深底值 → 浅底值
function inkDeepLight(rgbToken) {
  const vals = tokenVals(rgbToken)
  if (vals.length < 2) return null
  const d = vals[0].split(',').map(s => parseInt(s.trim(), 10))
  const l = vals[vals.length - 1].split(',').map(s => parseInt(s.trim(), 10))
  return { deep: { r: d[0], g: d[1], b: d[2], a: 1 }, light: { r: l[0], g: l[1], b: l[2], a: 1 } }
}

const BG_DEEP = { r: 13, g: 12, b: 17, a: 1 }      // 深底页面底
const BG_LIGHT = { r: 245, g: 243, b: 238, a: 1 } // 浅底页面底 #f5f3ee
const BG_CARD_LIGHT = { r: 253, g: 253, b: 252, a: 1 }

module.exports = { parse, lum, over, ratio, rgb, inkDeepLight, BG_DEEP, BG_LIGHT, BG_CARD_LIGHT, tokenVals }

if (require.main === module) {
  const args = process.argv.slice(2)
  const mode = args[0]
  if (mode === 'ink') {
    // node _w2_ratio.cjs ink <rgbToken> <alpha> [bgLight]
    const t = args[1], alpha = parseFloat(args[2] || '1')
    const bgL = args[3] === 'card' ? BG_CARD_LIGHT : BG_LIGHT
    const d = inkDeepLight(t)
    if (!d) { console.log('TOKEN NOT FOUND', t); process.exit(1) }
    const effDeep = over({ ...d.deep, a: alpha }, BG_DEEP)
    const effLight = over({ ...d.light, a: alpha }, bgL)
    console.log(`${t} alpha=${alpha}`)
    console.log(`  深底 ${rgb(d.deep)}@${alpha} on ${rgb(BG_DEEP)} → ${ratio(effDeep, BG_DEEP).toFixed(2)}`)
    console.log(`  浅底 ${rgb(d.light)}@${alpha} on ${rgb(bgL)} → ${ratio(effLight, bgL).toFixed(2)}`)
  } else if (mode === 'hex') {
    // node _w2_ratio.cjs hex <#hex> [alpha] [bgLight]
    const h = args[1].replace('#', '')
    const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 6)
    const c = { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(3 - 1, 5), 16), a: 1 }
    c.b = parseInt(v.slice(4, 6), 16)
    const alpha = parseFloat(args[2] || '1')
    const bgL = args[3] === 'card' ? BG_CARD_LIGHT : BG_LIGHT
    const effD = over({ ...c, a: alpha }, BG_DEEP)
    const effL = over({ ...c, a: alpha }, bgL)
    console.log(`#${v} alpha=${alpha}  深底→${ratio(effD, BG_DEEP).toFixed(2)}  浅底→${ratio(effL, bgL).toFixed(2)}`)
  }
}
