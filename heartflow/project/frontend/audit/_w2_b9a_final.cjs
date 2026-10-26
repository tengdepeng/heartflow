// 第九批-A：最终选色（全部按「渲染像素真值背景」验算）。
// 背景来源：audit/_w2_b9a_truebg.json（light 轮，同一 dev server 会话）。
const { ev } = require('./_w2_b9a_calc.cjs')

const INK = {
  'ink-white': [31, 27, 22],
  'warm-232-221-208': [62, 52, 40],
  'warm-200-180-160': [59, 51, 43],
  'warm-240-192-64': [90, 66, 9],
  'warm-232-182-76': [132, 100, 31],
  'warm-196-106-90': [128, 58, 46],
  'moss-216-232-216': [43, 59, 43],
  'moss-138-154-122': [51, 55, 47],
  'azure-226-232-240': [41, 50, 61],
  'azure-122-138-184': [60, 74, 113],
  'azure-240-242-255': [31, 36, 71],
  'cool-226-220-240': [46, 38, 64],
}
const WHITE = [255, 255, 255]

/** [名称, 真实浅底背景, need, 当前 opTotal, 候选令牌[], 备注] */
const ROWS = [
  ['dw-kicker', [145, 144, 145], 4.5, 0.9, ['warm-240-192-64', 'warm-232-182-76', 'ink-white']],
  ['dw-title', [145, 144, 145], 4.5, 1, ['warm-232-221-208', 'ink-white']],
  ['dw-count', [145, 143, 144], 4.5, 1, ['warm-240-192-64', 'warm-232-182-76']],
  ['dw-add-btn', [145, 143, 144], 4.5, 1, ['warm-240-192-64', 'ink-white']],
  ['dw-option-del', [145, 143, 143], 3, 1, ['warm-196-106-90', 'ink-white']],
  ['dw-reset', [144, 143, 143], 4.5, 1, ['warm-200-180-160', 'ink-white']],
  ['dw-history-title', [145, 143, 144], 4.5, 0.85, ['warm-240-192-64', 'ink-white']],
  ['dw-history-empty', [144, 143, 143], 4.5, 1, ['warm-200-180-160', 'ink-white']],

  ['bop-stat-num', [146, 145, 146], 4.5, 1, ['moss-216-232-216', 'ink-white']],
  ['bop-rule-name', [146, 145, 146], 4.5, 1, ['moss-216-232-216', 'ink-white']],
  ['bop-btn', [145, 144, 145], 4.5, 1, ['warm-196-106-90', 'ink-white']],
  ['bop-suggest-sev', [145, 144, 145], 4.5, 1, ['moss-138-154-122', 'ink-white']],

  ['weather-btn', [146, 143, 146], 3, 1, ['ink-white', 'white']],
  ['plant-btn', [144, 140, 135], 4.5, 1, ['ink-white', 'white']],
  ['intensity-hint', [146, 144, 146], 4.5, 0.6, ['ink-white']],
  ['weather-hint', [145, 144, 145], 4.5, 0.6, ['ink-white']],
  ['activity-hint', [114, 112, 114], 4.5, 0.6, ['ink-white']],
  ['lod-label', [145, 144, 145], 4.5, 0.5, ['ink-white']],
  ['lod-desc', [146, 144, 146], 4.5, 0.4, ['ink-white']],
  ['lod-count', [145, 140, 135], 4.5, 0.45, ['ink-white']],

  ['rp-hint', [145, 144, 145], 4.5, 1, ['warm-240-192-64', 'ink-white']],
  ['rp-form-hint', [145, 143, 144], 4.5, 0.5, ['ink-white']],
  ['rp-level', [145, 144, 145], 4.5, 0.6, ['ink-white']],
  ['rp-block-sub', [145, 143, 144], 4.5, 0.55, ['ink-white']],
  ['rp-comp-detail', [145, 143, 144], 4.5, 0.5, ['ink-white']],
  ['rp-empty', [145, 143, 144], 4.5, 0.55, ['ink-white']],

  ['pd-panel-sub', [145, 143, 145], 4.5, 1, ['azure-122-138-184', 'azure-240-242-255', 'ink-white']],
  ['pd-stat-num', [145, 143, 145], 4.5, 1, ['azure-240-242-255', 'ink-white']],
  ['pd-stat-label', [145, 143, 145], 4.5, 1, ['azure-122-138-184', 'azure-240-242-255']],
  ['pd-block-label', [121, 121, 126], 4.5, 1, ['azure-240-242-255', 'azure-226-232-240', 'azure-122-138-184', 'white']],
  ['pd-hint', [121, 121, 126], 4.5, 1, ['azure-240-242-255', 'azure-226-232-240', 'white']],

  ['wbp-sub', [88, 89, 93], 4.5, 0.55, ['white', 'ink-white']],
  ['wbp-badge-label', [88, 87, 92], 4.5, 0.85, ['white', 'ink-white']],
  ['wbp-block-label', [88, 89, 93], 4.5, 0.55, ['white']],
  ['wbp-cell-label', [88, 89, 93], 4.5, 0.6, ['white']],
  ['wbp-empty', [88, 88, 92], 4.5, 0.55, ['white']],

  ['lt-panel-title', [118, 118, 122], 4.5, 1, ['azure-240-242-255', 'azure-226-232-240', 'white', 'ink-white']],
  ['lt-panel-sub', [116, 117, 119], 4.5, 1, ['azure-240-242-255', 'white', 'ink-white']],
  ['lt-stat-num', [118, 119, 121], 4.5, 1, ['azure-240-242-255', 'white', 'ink-white']],
  ['lt-stat-label', [118, 119, 121], 4.5, 1, ['azure-240-242-255', 'white', 'ink-white']],
  ['lt-block-label', [150, 150, 154], 4.5, 1, ['azure-122-138-184', 'azure-226-232-240', 'azure-240-242-255']],
  ['lt-hint', [150, 150, 154], 4.5, 1, ['azure-122-138-184', 'azure-226-232-240', 'azure-240-242-255']],

  ['stat-pct', [17, 20, 32], 4.5, 1, ['white']],
  ['st-btn-export', [18, 20, 31], 4.5, 1, ['white']],
  ['stat-label', [17, 20, 32], 4.5, 1, ['white']],
]

const fgOf = (t) => (t === 'white' ? WHITE : INK[t])

console.log('=== 真实背景下的达标验算（need 见各行）===')
console.log('图例：OK=达标  ~~=接近(≥need-0.5)  XX=不达标\n')
for (const [name, bg, need, op, cands] of ROWS) {
  const parts = []
  let bestOpNote = ''
  for (const c of cands) {
    const fg = fgOf(c)
    const r = ev(fg, 1, op, bg).r
    parts.push(`${c}=${r.toFixed(2)}${r >= need ? ' OK' : r >= need - 0.5 ? ' ~~' : ' XX'}`)
  }
  // 若当前 opacity 下最优候选仍不达标，找能达标的最小 opacity
  let needOp = null
  for (const opTry of [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]) {
    const r = ev(fgOf(cands[0]), 1, opTry, bg).r
    if (r >= need) { needOp = opTry; break }
  }
  if (needOp !== null && needOp > op) bestOpNote = `  ⇒ 需把 opacity 提到 ${needOp}`
  console.log(`${name.padEnd(20)} bg=[${bg}] need=${need} curOp=${op}\n    ${parts.join('   ')}${bestOpNote}`)
}
