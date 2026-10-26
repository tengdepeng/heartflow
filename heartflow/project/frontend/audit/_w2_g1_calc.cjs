// W2 G1 对比度推算器（复刻 probe_light_v5.mjs 的 gamma 口径 + alpha 合成）
// 用法: node audit/_w2_g1_calc.cjs
const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }
const lum = (c) => 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) })
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const P = (s) => {
  const t = String(s).trim()
  if (t.startsWith('#')) { const n = parseInt(t.slice(1), 16); return { r: (n>>16)&255, g: (n>>8)&255, b: n&255, a: 1 } }
  const m = t.match(/rgba?\(([^)]+)\)/)
  const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
  return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 }
}
const HEX = (h) => { const n = parseInt(h.replace('#',''),16); return { r: (n>>16)&255, g: (n>>8)&255, b: n&255, a: 1 } }

// 场景：color=cssColor(可能带 alpha), opacity=元素自身 opacity, bg=底色
function scn(name, cssColor, opacity, bgStr, need) {
  const cp = P(cssColor)
  const bg = P(bgStr)
  const eff = over({ ...cp, a: cp.a * opacity }, bg)
  const r = ratio(eff, bg)
  console.log(`${name.padEnd(46)} ${r.toFixed(2).padStart(6)}  need=${need}  ${r >= need ? 'PASS' : 'FAIL'}`)
  return r
}

const L = (a, rgb) => `rgba(${rgb},${a})`
// 浅底常用底色
const BG_CARD = 'rgb(250, 249, 247)'
const BG_PANEL = 'rgb(252, 251, 249)'
const BG_SOFT = 'rgb(245, 243, 238)'
const BG_GRAY = 'rgb(238, 237, 234)'

console.log('=== PluginMarket: ink-warm-237-224-212 浅底 rgb(64,50,38) ===')
for (const a of [0.6, 0.68, 0.75, 0.8, 0.85, 0.9, 1]) {
  scn(`  alpha=${a} on ${BG_CARD}`, L(a, '64, 50, 38'), 1, BG_CARD, 4.5)
}
console.log('--- 各种浅底底色上 alpha=0.8 ---')
for (const bg of [BG_CARD, BG_PANEL, BG_SOFT, BG_GRAY, 'rgb(232, 230, 231)', 'rgb(228, 225, 229)', 'rgb(244, 241, 236)', 'rgb(237, 235, 239)', 'rgb(239, 238, 240)', 'rgb(245, 242, 237)', 'rgb(245, 242, 236)', 'rgb(244, 240, 235)']) {
  scn(`  ink64,50,38@0.8 on ${bg}`, L(0.8, '64, 50, 38'), 1, bg, 4.5)
}

console.log('\n=== accent-text 浅底 rgb(32,20,123) ===')
for (const a of [0.55, 0.7, 0.8, 0.85, 0.9, 1]) {
  scn(`  accent@${a} on ${BG_PANEL}`, L(a, '32, 20, 123'), 1, BG_PANEL, 4.5)
}

console.log('\n=== ink-warm-232-221-200 浅底 rgb(64,55,38) ===')
for (const a of [0.65, 0.75, 0.8, 0.85, 0.9]) {
  scn(`  @${a} on ${BG_PANEL}`, L(a, '64, 55, 38'), 1, BG_PANEL, 4.5)
}

console.log('\n=== ink-warm-232-228-216 浅底 rgb(59,55,43) ===')
for (const a of [0.55, 0.6, 0.7, 0.75, 0.8, 0.85]) {
  scn(`  @${a} on rgb(211,211,208)`, L(a, '59, 55, 43'), 1, 'rgb(211, 211, 208)', 4.5)
}

console.log('\n=== opacity 类：color 继承深墨 ===')
// .agp-chip-num: color rgba(31,27,22,0.85) opacity .6  bg rgb(249,248,245)
for (const op of [0.6, 0.7, 0.75, 0.8, 0.85]) {
  scn(`  agp-chip-num opacity=${op}`, 'rgba(31, 27, 22, 0.85)', op, 'rgb(249, 248, 245)', 4.5)
}
// .fast-preset-desc: color rgb(31,27,22) opacity .55 bg rgb(244,243,239)
for (const op of [0.55, 0.7, 0.75, 0.8]) {
  scn(`  fast-preset-desc opacity=${op}`, 'rgb(31, 27, 22)', op, 'rgb(244, 243, 239)', 4.5)
}
// .fast-empty / .bln-empty / .hp-empty: rgb(31,27,22) op .55 bg rgb(240,238,233)/rgb(244,243,239)
for (const op of [0.7, 0.75, 0.8]) {
  scn(`  fast-empty opacity=${op} bg 240,238,233`, 'rgb(31, 27, 22)', op, 'rgb(240, 238, 233)', 4.5)
  scn(`  hp-empty opacity=${op} bg 244,243,239`, 'rgb(31, 27, 22)', op, 'rgb(244, 243, 239)', 4.5)
}
// .hf-empty__icon: color rgb(31,27,22) op .55 bg rgb(156,153,150) need 3
for (const op of [0.55, 0.7, 0.75, 0.8, 0.85, 0.9]) {
  scn(`  hf-empty__icon opacity=${op} bg 156,153,150`, 'rgb(31, 27, 22)', op, 'rgb(156, 153, 150)', 3)
}
// .breath-phase-label: color rgba(31,27,22,0.85) op .5 bg rgb(194,192,190)
for (const op of [0.5, 0.7, 0.75, 0.8, 0.85, 0.9, 1]) {
  scn(`  breath-phase-label opacity=${op} bg 194,192,190`, 'rgba(31, 27, 22, 0.85)', op, 'rgb(194, 192, 190)', 4.5)
}

console.log('\n=== 硬编码浅色 ===')
scn('  fast-hint #c8a24a on 236,234,229', '#c8a24a', 1, 'rgb(236, 234, 229)', 4.5)
scn('  fast-hint #806527 on 236,234,229', '#806527', 1, 'rgb(236, 234, 229)', 4.5)
scn('  ce-panel-sub #8a97ad on 245,243,238', '#8a97ad', 1, BG_SOFT, 4.5)
scn('  ce-panel-sub #4a5costs on 245,243,238', '#4a566e', 1, BG_SOFT, 4.5)
scn('  ds-new-text #8a94ad on 245,243,238', '#8a94ad', 1, BG_SOFT, 4.5)
scn('  ds-new-text #4f5a70 on 245,243,238', '#4f5a70', 1, BG_SOFT, 4.5)
scn('  arp-status-text #34d399 on 230,240,231', '#34d399', 1, 'rgb(230, 240, 231)', 4.5)
scn('  arp-status-text #0f7a55 on 230,240,231', '#0f7a55', 1, 'rgb(230, 240, 231)', 4.5)
scn('  arp-action-state #34d399 on 216,233,225', '#34d399', 1, 'rgb(216, 233, 225)', 4.5)
scn('  arp-action-state #0f7a55 on 216,233,225', '#0f7a55', 1, 'rgb(216, 233, 225)', 4.5)
scn('  srs-btn #cfe0ff on 217,226,230', '#cfe0ff', 1, 'rgb(217, 226, 230)', 4.5)
scn('  srs-btn #2a4f7a on 217,226,230', '#2a4f7a', 1, 'rgb(217, 226, 230)', 4.5)
scn('  lt-stat-num #1b2436 on 144,145,148', '#1b2436', 1, 'rgb(144, 145, 148)', 4.5)
scn('  lt-stat-num #101010 on 144,145,148', '#0d0f12', 1, 'rgb(144, 145, 148)', 4.5)

console.log('\n=== 继承色 + 浅底 bg (138,148,173 / 138,151,173) ===')
scn('  ds-new-text #4f5a70 on 245,243,238', '#4f5a70', 1, BG_SOFT, 4.5)
scn('  mm-panel-sub text-low rgba(31,27,22,0.82) bg 148,148,148', 'rgba(31, 27, 22, 0.82)', 1, 'rgb(148, 148, 148)', 4.5)
scn('  mm-panel-sub rgba(31,27,22,0.9) bg 148,148,148', 'rgba(31, 27, 22, 0.9)', 1, 'rgb(148, 148, 148)', 4.5)
scn('  mm-panel-sub #1a1a1a bg 148,148,148', '#1a1a1a', 1, 'rgb(148, 148, 148)', 4.5)
scn('  hf-empty__title rgba(31,27,22,0.9) bg 135,133,131', 'rgba(31, 27, 22, 0.9)', 1, 'rgb(135, 133, 131)', 4.5)
scn('  hf-empty__title #1a1a1a bg 135,133,131', '#1a1a1a', 1, 'rgb(135, 133, 131)', 4.5)

console.log('\n=== click-hint: rgba(31,27,22,0.15) → 深墨 ===')
for (const a of [0.15, 0.5, 0.6, 0.7, 0.75, 0.8]) {
  scn(`  click-hint @${a} on 252,251,249`, L(a, '31, 27, 22'), 1, BG_PANEL, 4.5)
}

console.log('\n=== --hf-text-muted 浅底 rgba(31,27,22,0.6) ===')
for (const a of [0.6, 0.7, 0.75, 0.8, 0.85]) {
  scn(`  muted@${a} on 249,248,246`, L(a, '31, 27, 22'), 1, 'rgb(249, 248, 246)', 4.5)
  scn(`  muted@${a} on 254,254,254`, L(a, '31, 27, 22'), 1, 'rgb(254, 254, 254)', 4.5)
  scn(`  muted@${a} on 251,250,248`, L(a, '31, 27, 22'), 1, 'rgb(251, 250, 248)', 4.5)
}
