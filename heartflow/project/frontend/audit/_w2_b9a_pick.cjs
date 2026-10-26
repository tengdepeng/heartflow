// b9a：对第九批-A 每个目标类验证「选定令牌」的浅底实测对比度（含余量）。
const { ev } = require('./_w2_b9a_calc.cjs')

const T = (light) => light
// 令牌浅底取值（取自 design-tokens.css 的 [data-bg="light"] 段）
const INK = {
  'ink-white': T([31, 27, 22]),
  'warm-232-221-208': T([62, 52, 40]),
  'warm-200-180-160': T([59, 51, 43]),
  'warm-232-182-76': T([132, 100, 31]),
  'warm-240-192-64': T([90, 66, 9]),
  'warm-212-165-116': T([132, 88, 41]),
  'warm-196-106-90': T([128, 58, 46]),
  'moss-216-232-216': T([43, 59, 43]),
  'moss-138-154-122': T([51, 55, 47]),
  'azure-226-232-240': T([41, 50, 61]),
  'azure-122-138-184': T([60, 74, 113]),
  'azure-240-242-255': T([31, 36, 71]),
  'cool-226-220-240': T([46, 38, 64]),
}

/** 白/深色方差 Hudson 目标：(标签, 令牌, need, op, bg, 备注) */
const PLAN = [
  // ---- DecisionWheelPanel.vue ----
  ['dw-kicker', 'warm-232-182-76', 4.5, 0.9, [245, 243, 238]],
  ['dw-title', 'warm-232-221-208', 4.5, 1, [245, 243, 238]],
  ['dw-count', 'warm-232-182-76', 4.5, 1, [240, 230, 214]],
  ['dw-add-btn', 'warm-232-182-76', 4.5, 1, [196, 194, 190]],
  ['dw-option-del', 'warm-196-106-90', 3, 1, [203, 177, 169]],
  ['dw-reset', 'warm-200-180-160', 4.5, 1, [245, 243, 238]],
  ['dw-history-title', 'warm-232-182-76', 4.5, 0.85, [245, 243, 238]],
  ['dw-history-empty', 'warm-200-180-160', 4.5, 1, [245, 243, 238]],
  // ---- BagOrganizePanel.vue ----
  ['bop-stat-num', 'moss-216-232-216', 4.5, 1, [244, 243, 242]],
  ['bop-rule-name', 'moss-216-232-216', 4.5, 1, [254, 254, 253]],
  ['bop-btn', 'warm-196-106-90', 4.5, 1, [254, 254, 253]],
  ['bop-suggest-sev', 'moss-138-154-122', 4.5, 1, [231, 234, 227]],
  // ---- EmotionGarden.vue ----
  ['weather-btn', 'ink-white', 3, 1, [186, 184, 182]],
  ['plant-btn', 'ink-white', 4.5, 1, [128, 184, 208]],
  ['intensity-hint(op .75)', 'ink-white', 4.5, 0.75, [245, 243, 238]],
  ['weather-hint(op .75)', 'ink-white', 4.5, 0.75, [245, 243, 238]],
  ['activity-hint(op .75)', 'ink-white', 4.5, 0.75, [245, 243, 238]],
  ['lod-label(op .75)', 'ink-white', 4.5, 0.75, [225, 223, 219]],
  ['lod-desc(op .75)', 'ink-white', 4.5, 0.75, [229, 227, 223]],
  ['lod-count(op .75)', 'ink-white', 4.5, 0.75, [227, 225, 221]],
  // ---- RecoveryPanel.vue ----
  ['rp-hint', 'warm-232-182-76', 4.5, 1, [236, 234, 229]],
  ['rp-form-hint(op .75)', 'ink-white', 4.5, 0.75, [244, 243, 239]],
  ['rp-level(op .75)', 'ink-white', 4.5, 0.75, [244, 243, 239]],
  ['rp-block-sub(op .75)', 'ink-white', 4.5, 0.75, [244, 243, 239]],
  ['rp-comp-detail(op .75)', 'ink-white', 4.5, 0.75, [244, 243, 239]],
  ['rp-empty(op .75)', 'ink-white', 4.5, 0.75, [240, 238, 233]],
  // ---- PhotoDiaryPanel.vue ----
  ['pd-panel-sub', 'azure-122-138-184', 4.5, 1, [245, 243, 239]],
  ['pd-stat-num', 'azure-240-242-255', 4.5, 1, [237, 235, 230]],
  ['pd-stat-label', 'azure-122-138-184', 4.5, 1, [237, 235, 230]],
  ['pd-block-label', 'azure-122-138-184', 4.5, 1, [245, 243, 239]],
  ['pd-hint', 'azure-122-138-184', 4.5, 1, [245, 243, 239]],
  // ---- WorklogBridgePanel.vue ----
  ['wbp-sub', 'cool-226-220-240', 4.5, 0.55, [245, 243, 238]],
  ['wbp-badge-label', 'cool-226-220-240', 4.5, 0.85, [239, 237, 235]],
  ['wbp-block-label', 'cool-226-220-240', 4.5, 0.55, [245, 243, 238]],
  ['wbp-cell-label', 'cool-226-220-240', 4.5, 0.6, [243, 241, 237]],
  ['wbp-empty', 'cool-226-220-240', 4.5, 0.55, [245, 243, 238]],
  // ---- LettersPanel.vue ----
  ['lt-panel-title', 'azure-226-232-240', 4.5, 1, [245, 243, 238]],
  ['lt-panel-sub', 'azure-122-138-184', 4.5, 1, [245, 243, 238]],
  ['lt-stat-num', 'azure-240-242-255', 4.5, 1, [144, 145, 148]],
  ['lt-stat-label', 'azure-240-242-255', 4.5, 1, [144, 145, 148]],
  ['lt-block-label', 'azure-122-138-184', 4.5, 1, [245, 243, 238]],
  ['lt-hint', 'azure-122-138-184', 4.5, 1, [245, 243, 238]],
  // ---- Output.vue（A 类：恒深底 ⇒ 用 --hf-white-rgb）----
  ['stat-pct(white .75)', [255, 255, 255], 4.5, 0.75, [26, 29, 39]],
  ['st-btn-export(white .75)', [255, 255, 255], 4.5, 0.75, [26, 29, 39]],
]

let bad = 0
console.log('=== 选定令牌 · 浅底实测验算 ===')
for (const [name, tok, need, op, bg] of PLAN) {
  const fg = Array.isArray(tok) ? tok : INK[tok]
  const r = ev(fg, 1, op, bg).r
  const pass = r >= need
  if (!pass) bad++
  console.log(`${pass ? 'OK ' : '!! '} ${name.padEnd(24)} ${String(Array.isArray(tok) ? 'white' : tok).padEnd(22)} op=${String(op).padEnd(5)} → ${r.toFixed(2)} (need ${need})`)
}
console.log(bad ? `\n>>> ${bad} 项未达标，需调整` : '\n>>> 全部达标')
