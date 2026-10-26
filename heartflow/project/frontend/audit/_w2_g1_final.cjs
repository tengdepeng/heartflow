// W2 G1 最终取值推算（含全部内置强调色的稳健性检查）
const fs = require('fs')
const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
const lum = (c) => 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) })
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const P = (s) => {
  const t = String(s).trim()
  if (t.startsWith('#')) { const n = parseInt(t.slice(1), 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 } }
  const m = t.match(/rgba?\(([^)]+)\)/); const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
  return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
}
let FAIL = 0, TOTAL = 0
function chk(label, colorStr, op, bgStr, need) {
  TOTAL++
  const cp = P(colorStr), bg = P(bgStr)
  const r = ratio(over({ ...cp, a: cp.a * op }, bg), bg)
  const ok = r >= need; if (!ok) FAIL++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(56)} r=${r.toFixed(2).padStart(6)} need=${need}  ${colorStr} op=${op} bg=${bgStr}`)
  return r
}
// 真实 deepenForLight（浅底强调色加深）
let src = fs.readFileSync(__dirname + '/../src/stores/style.ts', 'utf8')
src = src.slice(src.indexOf('function deepenForLight'), src.indexOf('export const useStyleStore'))
src = src.replace(/\(hex: string\)/g, '(hex)').replace(/\(v: number\)/g, '(v)').replace(/: \{ hex: string; rgb: string \}/g, '')
eval(src)
const ACCENTS = ['#7c6cf0', '#d4a574', '#38bdf8', '#6ee7b7', '#e8c060', '#8a9a7a', '#f0c040', '#e0a0d0', '#c49a6a', '#5ab8a0', '#4a90d9', '#1f1b16']
const DEEP = ACCENTS.map(h => ({ h, rgb: deepenForLight(h).rgb }))
console.log('=== 浅底加深后的强调色 ===')
DEEP.forEach(d => console.log('  ', d.h, '->', d.rgb))

console.log('\n=== A. PluginMarket ink237（浅底 rgb(64,50,38)）分档 ===')
const I237 = '64, 50, 38'
const A085 = `rgba(${I237}, 0.85)`, A08 = `rgba(${I237}, 0.8)`, A075 = `rgba(${I237}, 0.75)`
chk('pm-overview-label  .85 bg232,230,231', A085, 1, 'rgb(232, 230, 231)', 4.5)
chk('pm-section-count   .85 bg228,225,229', A085, 1, 'rgb(228, 225, 229)', 4.5)
chk('pm-plugin-version  .80 bg250,249,247', A08, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-plugin-author   .80 bg250,249,247', A08, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-sandbox-stat-label .80 bg250', A08, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-sandbox-desc    .80 bg250', A08, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-chip-count      .75 bg244,241,236', A075, 1, 'rgb(244, 241, 236)', 4.5)
chk('pm-market-stat     .80 bg250', A08, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-perm-badge      .85 bg237,235,239', A085, 1, 'rgb(237, 235, 239)', 4.5)
chk('pm-dep-badge       .80 bg239,238,240', A08, 1, 'rgb(239, 238, 240)', 4.5)
chk('pm-docs-toggle     .75 bg245,243,238 (glyph)', A075, 1, 'rgb(245, 243, 238)', 3)
chk('pm-doc-lead        .80 bg245,242,237', A08, 1, 'rgb(245, 242, 237)', 4.5)
chk('pm-doc-tier-desc   .80 bg238,237,234', A08, 1, 'rgb(238, 237, 234)', 4.5)
chk('pm-doc-tier-desc   .80 bg244,239,230', A08, 1, 'rgb(244, 239, 230)', 4.5)
chk('pm-doc-tier-meta   .75 bg238,237,234', A075, 1, 'rgb(238, 237, 234)', 4.5)
chk('pm-doc-api-desc    .80 bg245,242,236', A08, 1, 'rgb(245, 242, 236)', 4.5)
chk('pm-doc-live-no     .75 bg244,240,235', A075, 1, 'rgb(244, 240, 235)', 4.5)
chk('pm-doc-live-desc   .80 bg245,242,236', A08, 1, 'rgb(245, 242, 236)', 4.5)

console.log('\n=== B. accent 家族：对全部内置强调色的最坏情况 ===')
for (const a of [0.85, 0.9, 0.95, 1]) {
  let worst = 99, worstH = ''
  for (const d of DEEP) {
    const r = chk(`  ${d.h}(${d.rgb}) a=${a} bg252,251,249`, `rgba(${d.rgb}, ${a})`, 1, 'rgb(252, 251, 249)', 4.5)
    if (r < worst) { worst = r; worstH = d.h }
  }
  console.log(`   => alpha=${a} 最差 ${worstH} ratio=${worst.toFixed(2)}`)
}

console.log('\n=== C. ObservationPlanPanel ink221（浅底 rgb(64,55,38)） ===')
const I221 = '64, 55, 38'
chk('opp-summary   .85 bg252,251,249', `rgba(${I221}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('opp-block-title .85 bg252,251,249', `rgba(${I221}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('opp-phase-tip .85 bg254,254,253', `rgba(${I221}, 0.85)`, 1, 'rgb(254, 254, 253)', 4.5)
chk('opp-best-meta .85 bg254,254,253', `rgba(${I221}, 0.85)`, 1, 'rgb(254, 254, 253)', 4.5)

console.log('\n=== D. OutputSnapshotsPanel ink228（浅底 rgb(59,55,43)） ===')
const I228 = '59, 55, 43'
chk('os-panel-sub  .95 bg166,166,162', `rgba(${I228}, 0.95)`, 1, 'rgb(166, 166, 162)', 4.5)
chk('os-panel-sub  1.0 bg166,166,162', `rgba(${I228}, 1)`, 1, 'rgb(166, 166, 162)', 4.5)
chk('os-panel-sub  deepink bg166,166,162', 'rgb(31, 27, 22)', 1, 'rgb(166, 166, 162)', 4.5)
chk('os-block-label .85 bg211,211,208', `rgba(${I228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)
chk('os-stat-label  .85 bg211,211,208', `rgba(${I228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)
chk('os-hint        .85 bg211,211,208', `rgba(${I228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)

console.log('\n=== E. opacity 家族 ===')
chk('agp-chip-num  op .85 col rgba(31,27,22,.85) bg249,248,245', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(249, 248, 245)', 4.5)
chk('agp-chip-num  op .85 col rgba(31,27,22,.85) bg236,234,237', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(236, 234, 237)', 4.5)
chk('agp-chip-num(on) op .85 col rgb(32,20,123) bg236,234,237', 'rgb(32, 20, 123)', 0.85, 'rgb(236, 234, 237)', 4.5)
chk('fast-preset-desc op .85 col rgb(31,27,22) bg244,243,239', 'rgb(31, 27, 22)', 0.85, 'rgb(244, 243, 239)', 4.5)
chk('fast-empty      op .85 bg240,238,233', 'rgb(31, 27, 22)', 0.85, 'rgb(240, 238, 233)', 4.5)
chk('bln-empty       op .85 bg240,238,233', 'rgb(31, 27, 22)', 0.85, 'rgb(240, 238, 233)', 4.5)
chk('hp-empty        op .85 bg244,243,239', 'rgb(31, 27, 22)', 0.85, 'rgb(244, 243, 239)', 4.5)
chk('hf-empty__icon  op .85 col rgb(31,27,22) bg156,153,150 (glyph)', 'rgb(31, 27, 22)', 0.85, 'rgb(156, 153, 150)', 3)
chk('hf-empty__icon  op .85 col rgba(31,27,22,.85) bg248,246,243', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(248, 246, 243)', 3)
chk('hf-empty__icon  op .85 col rgb(31,27,22) bg250,249,247', 'rgb(31, 27, 22)', 0.85, 'rgb(250, 249, 247)', 3)
chk('breath-phase-label op .9 col rgb(31,27,22) bg194,192,190', 'rgb(31, 27, 22)', 0.9, 'rgb(194, 192, 190)', 4.5)
chk('breath-phase-label op .85 col rgb(31,27,22) bg194,192,190', 'rgb(31, 27, 22)', 0.85, 'rgb(194, 192, 190)', 4.5)

console.log('\n=== F. 硬编码浅色 → 同色相深版 ===')
chk('fast-hint #806527 bg236,234,229', '#806527', 1, 'rgb(236, 234, 229)', 4.5)
chk('bln-hint  #806527 bg236,234,229', '#806527', 1, 'rgb(236, 234, 229)', 4.5)
chk('ds-new-text  #414b66 bg245,243,238', '#414b66', 1, 'rgb(245, 243, 238)', 4.5)
chk('ds-new-plus  #414b66 bg245,243,238 (glyph)', '#414b66', 1, 'rgb(245, 243, 238)', 3)
chk('ce-panel-sub #414c63 bg245,243,238', '#414c63', 1, 'rgb(245, 243, 238)', 4.5)
chk('ce-block-label #414c63 bg245,243,238', '#414c63', 1, 'rgb(245, 243, 238)', 4.5)
chk('ce-hint #3f4a5e bg245,243,238', '#3f4a5e', 1, 'rgb(245, 243, 238)', 4.5)
chk('ce-hint #414b5c bg245,243,238', '#414b5c', 1, 'rgb(245, 243, 238)', 4.5)
for (const g of ['#267653', '#146c4a', '#1d7a52', '#206b4c']) {
  chk(`arp-status-text ${g} bg230,240,231`, g, 1, 'rgb(230, 240, 231)', 4.5)
  chk(`arp-action-state ${g} bg216,233,225`, g, 1, 'rgb(216, 233, 225)', 4.5)
}
for (const b of ['#1b4562', '#1e4a6b', '#245a80']) {
  chk(`srs-btn ${b} bg217,226,230`, b, 1, 'rgb(217, 226, 230)', 4.5)
}
for (const a of [0.8, 0.85]) {
  chk(`click-hint rgba(31,27,22,${a}) bg252,251,249`, `rgba(31, 27, 22, ${a})`, 1, 'rgb(252, 251, 249)', 4.5)
}

console.log('\n=== G. --hf-text-muted 家族（浅底 rgba(31,27,22,0.6) → 0.85） ===')
chk('syc-sub      rgba(31,27,22,.85) bg249,248,246', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(249, 248, 246)', 4.5)
chk('syc-tab      rgba(31,27,22,.85) bg249,248,246', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(249, 248, 246)', 4.5)
chk('syc-stat-l   rgba(31,27,22,.85) bg254,254,254', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(254, 254, 254)', 4.5)
chk('syc-empty    rgba(31,27,22,.85) bg249,248,246', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(249, 248, 246)', 4.5)
chk('csp-current-label rgba(31,27,22,.85) bg251,250,248', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(251, 250, 248)', 4.5)
chk('csp-current-role  rgba(31,27,22,.85) bg251,250,248', 'rgba(31, 27, 22, 0.85)', 1, 'rgb(251, 250, 248)', 4.5)

console.log(`\n===== ${TOTAL - FAIL}/${TOTAL} PASS，${FAIL} FAIL =====`)
