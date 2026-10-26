// b9a：对首轮未达标项做候选扫描（在保持深底色相族的前提下找余量最大的值）。
const { ev } = require('./_w2_b9a_calc.cjs')

const CANDS = {
  'warm-232-182-76': [132, 100, 31],
  'warm-240-192-64': [90, 66, 9],
  'warm-212-165-116': [132, 88, 41],
  'warm-196-138-106': [124, 76, 49],
  'warm-240-192-64@0.85': [90, 66, 9],
  'cool-226-220-240': [46, 38, 64],
  'azure-236-238-252': [31, 36, 71],
  'azure-240-242-255': [31, 36, 71],
  'azure-226-232-240': [41, 50, 61],
  'ink-white': [31, 27, 22],
}

const CASES = [
  ['dw-kicker', ['warm-232-182-76', 'warm-240-192-64', 'warm-212-165-116'], 4.5, 0.9, [245, 243, 238]],
  ['dw-count', ['warm-232-182-76', 'warm-240-192-64', 'warm-212-165-116'], 4.5, 1, [240, 230, 214]],
  ['dw-add-btn', ['warm-232-182-76', 'warm-240-192-64', 'warm-196-138-106'], 4.5, 1, [196, 194, 190]],
  ['dw-history-title', ['warm-232-182-76', 'warm-240-192-64'], 4.5, 0.85, [245, 243, 238]],
  ['rp-hint', ['warm-232-182-76', 'warm-240-192-64'], 4.5, 1, [236, 234, 229]],
  ['wbp-sub', ['cool-226-220-240', 'azure-236-238-252', 'azure-226-232-240'], 4.5, 0.55, [245, 243, 238]],
  ['wbp-cell-label', ['cool-226-220-240', 'azure-236-238-252', 'azure-226-232-240'], 4.5, 0.6, [243, 241, 237]],
  ['wbp-badge-label', ['cool-226-220-240', 'azure-236-238-252'], 4.5, 0.85, [239, 237, 235]],
]
console.log('=== 未达标项候选扫描 ===')
for (const [name, cands, need, op, bg] of CASES) {
  console.log(`\n-- ${name} (need=${need}, op=${op}, bg=[${bg}])`)
  for (const c of cands) {
    console.log(`   ${c.padEnd(22)} ${ev(CANDS[c], 1, op, bg).r.toFixed(2)}`)
  }
}

console.log('\n=== wbp 若同时把 opacity 提到 0.75 ===')
for (const [nm, bg] of [['wbp-sub', [245, 243, 238]], ['wbp-cell-label', [243, 241, 237]], ['wbp-badge-label', [239, 237, 235]]]) {
  for (const c of ['cool-226-220-240', 'azure-236-238-252']) {
    console.log(`   ${nm.padEnd(18)} ${c.padEnd(22)} op=0.75 → ${ev(CANDS[c], 1, 0.75, bg).r.toFixed(2)}`)
  }
}

console.log('\n=== lt-stat / pd-stat 余量复核 ===')
for (const [nm, tok, bg] of [
  ['lt-stat-num', 'azure-240-242-255', [144, 145, 148]],
  ['lt-stat-label', 'azure-240-242-255', [144, 145, 148]],
  ['pd-stat-num', 'azure-240-242-255', [237, 235, 230]],
  ['pd-stat-label', 'azure-122-138-184', [237, 235, 230]],
]) {
  console.log(`   ${nm.padEnd(16)} ${tok.padEnd(22)} bg=[${bg}] → ${ev(CANDS[tok] || CANDS['azure-240-242-255'], 1, 1, bg).r.toFixed(2)}`)
}
