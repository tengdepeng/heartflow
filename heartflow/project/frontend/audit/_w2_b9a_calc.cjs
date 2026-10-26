// b9a 对比度试算台（严格复刻 probe_light_v5.mjs 的口径）：
//   eff = (opTot >= 1) ? cp : over({ rgb: cp.rgb, a: opTot }, bg)
//   即 opTot<1 时，color 自带的 alpha 被丢弃，只按 opTot 合成。
const { over, ratio, rgb } = require('./_w2_ratio.cjs')

/** 按探针口径计算对比度。fg=[r,g,b]，ca=color 自带 alpha，op=opTotal，bg=[r,g,b] */
function ev(fg, ca, op, bgArr) {
  const bg = { r: bgArr[0], g: bgArr[1], b: bgArr[2], a: 1 }
  const cp = { r: fg[0], g: fg[1], b: fg[2], a: ca === undefined ? 1 : ca }
  const eff = op >= 1 ? { r: cp.r, g: cp.g, b: cp.b, a: 1 } : over({ r: cp.r, g: cp.g, b: cp.b, a: op }, bg)
  return { eff, r: ratio(eff, bg) }
}

// ---- 校准：用探针已知实测值核对模型 ----
const CAL = [
  { name: 'rp-form-hint', fg: [31, 27, 22], ca: 1, op: 0.5, bg: [244, 243, 239], exp: 3.23 },
  { name: 'rp-block-sub', fg: [31, 27, 22], ca: 1, op: 0.55, bg: [244, 243, 239], exp: 3.74 },
  { name: 'rp-level', fg: [31, 27, 22], ca: 1, op: 0.6, bg: [244, 243, 239], exp: 4.35 },
  { name: 'weather-hint', fg: [31, 27, 22], ca: 0.7, op: 0.6, bg: [245, 243, 238], exp: 4.35 },
  { name: 'lod-label', fg: [31, 27, 22], ca: 0.7, op: 0.5, bg: [225, 223, 219], exp: 3.08 },
  { name: 'lod-desc', fg: [31, 27, 22], ca: 0.7, op: 0.4, bg: [229, 227, 223], exp: 2.39 },
  { name: 'lod-count', fg: [31, 27, 22], ca: 0.7, op: 0.45, bg: [227, 225, 221], exp: 2.71 },
  { name: 'wbp-sub', fg: [215, 205, 235], ca: 0.86, op: 0.55, bg: [245, 243, 238], exp: 1.18 },
  { name: 'bop-btn', fg: [196, 106, 90], ca: 1, op: 1, bg: [254, 254, 253], exp: 3.73 },
  { name: 'pd-stat-num', fg: [220, 228, 240], ca: 1, op: 1, bg: [237, 235, 230], exp: 1.07 },
  { name: 'stat-pct', fg: [32, 20, 123], ca: 1, op: 1, bg: [26, 29, 39], exp: 1.16 },
  { name: 'dw-count', fg: [226, 194, 144], ca: 1, op: 1, bg: [240, 230, 214], exp: 1.38 },
]
console.log('=== 模型校准（口径：opTot<1 时忽略 color alpha）===')
let ok = true
for (const c of CAL) {
  const got = ev(c.fg, c.ca, c.op, c.bg).r
  const d = Math.abs(got - c.exp)
  if (d > 0.03) ok = false
  console.log(`${d <= 0.03 ? 'OK ' : 'BAD'} ${c.name.padEnd(16)} 模型=${got.toFixed(3)} 探针=${c.exp} 差=${d.toFixed(3)}`)
}
console.log(ok ? '>>> 模型可信\n' : '>>> 模型不可信\n')

if (require.main === module && process.argv[2] === 'try') {
  const [, , , fgS, caS, opS, bgS] = process.argv
  const fgArr = fgS.split(',').map(Number)
  const bgArr = bgS.split(',').map(Number)
  console.log(`fg=${fgArr} ca=${caS} op=${opS} bg=${bgArr}`)
  for (const op of String(opS).split('|').map(Number)) {
    const r = ev(fgArr, Number(caS), op, bgArr).r
    console.log(`  op=${op} → ${r.toFixed(2)} ${r >= 4.5 ? '✓AA' : r >= 3 ? '(仅大字/字形)' : '✗'}`)
  }
}

module.exports = { ev }
