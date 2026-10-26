// W2 G1 修法验证器：对每个计划修法，用探针同口径算 ratio（含 accent 加深、祖先 opacity 乘积）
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
// 探针同口径：eff = over(color(a×opTot), bg)
function eff(colorStr, opTot, bgStr) {
  const cp = P(colorStr), bg = P(bgStr)
  return ratio(over({ ...cp, a: cp.a * opTot }, bg), bg)
}
let FAIL = 0, TOTAL = 0
function chk(label, colorStr, opTot, bgStr, need) {
  TOTAL++
  const r = eff(colorStr, opTot, bgStr)
  const ok = r >= need
  if (!ok) FAIL++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(52)} ratio=${r.toFixed(2).padStart(6)} need=${need}  color=${colorStr} op=${opTot} bg=${bgStr}`)
  return r
}

// ---- style.ts deepenForLight 复刻（浅底强调色加深） ----
function deepenForLight(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  const r0 = (n >> 16) & 255, g0 = (n >> 8) & 255, b0 = n & 255
  const max = Math.max(r0, g0, b0), min = Math.min(r0, g0, b0)
  const l = (max + min) / 2 / 255
  const d = max - min
  let h = 0, s = 0
  if (d !== 0) {
    s = d / 255 / (1 - Math.abs(2 * l - 1))
    if (max === r0) h = ((g0 - b0) / d) % 6
    else if (max === g0) h = ((b0 - r0) / d) * 2 + 120
    else h = ((r0 - g0) / d) * 4 + 240
    h *= 60; if (h < 0) h += 360
  }
  if (l <= 0.34) return `rgb(${r0}, ${g0}, ${b0})`
  const nl = 0.28, ns = Math.min(s * 1.05, 0.72)
  const c = (1 - Math.abs(2 * nl - 1)) * ns
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m2 = nl - c / 2
  let rr, gg, bb
  if (h < 60) { rr = c; gg = x; bb = 0 } else if (h < 120) { rr = x; gg = c; bb = 0 }
  else if (h < 180) { rr = 0; gg = c; bb = x } else if (h < 240) { rr = 0; gg = x; bb = c }
  else if (h < 300) { rr = x; gg = 0; bb = c } else { rr = c; gg = 0; bb = x }
  const R = Math.round((rr + m2) * 255), G = Math.round((gg + m2) * 255), B = Math.round((bb + m2) * 255)
  return `rgb(${R}, ${G}, ${B})`
}

console.log('========== A. PluginMarket：ink237 通道浅底 rgba(64,50,38,α) ==========')
const INK237 = '64, 50, 38'
const pmA08 = `rgba(${INK237}, 0.8)`, pmA085 = `rgba(${INK237}, 0.85)`
chk('pm-overview-label  a=.85 bg232,230,231', pmA085, 1, 'rgb(232, 230, 231)', 4.5)
chk('pm-section-count   a=.85 bg228,225,229', pmA085, 1, 'rgb(228, 225, 229)', 4.5)
chk('pm-plugin-version  a=.85 bg250,249,247', pmA085, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-plugin-author   a=.85 bg250,249,247', pmA085, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-sandbox-stat-label a=.85 bg250', pmA085, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-sandbox-desc    a=.85 bg250', pmA085, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-chip-count      a=.80 bg244,241,236', pmA08, 1, 'rgb(244, 241, 236)', 4.5)
chk('pm-market-stat     a=.85 bg250', pmA085, 1, 'rgb(250, 249, 247)', 4.5)
chk('pm-perm-badge      a=.85 bg237,235,239', pmA085, 1, 'rgb(237, 235, 239)', 4.5)
chk('pm-dep-badge       a=.85 bg239,238,240', pmA085, 1, 'rgb(239, 238, 240)', 4.5)
chk('pm-docs-toggle     a=.80 bg245,243,238 (glyph)', pmA08, 1, 'rgb(245, 243, 238)', 3)
chk('pm-doc-lead        a=.85 bg245,242,237', pmA085, 1, 'rgb(245, 242, 237)', 4.5)
chk('pm-doc-tier-desc   a=.85 bg238,237,234', pmA085, 1, 'rgb(238, 237, 234)', 4.5)
chk('pm-doc-tier-desc   a=.85 bg244,239,230', pmA085, 1, 'rgb(244, 239, 230)', 4.5)
chk('pm-doc-tier-meta   a=.80 bg238,237,234', pmA08, 1, 'rgb(238, 237, 234)', 4.5)
chk('pm-doc-api-desc    a=.85 bg245,242,236', pmA085, 1, 'rgb(245, 242, 236)', 4.5)
chk('pm-doc-live-no     a=.80 bg244,240,235', pmA08, 1, 'rgb(244, 240, 235)', 4.5)
chk('pm-doc-live-desc   a=.85 bg245,242,236', pmA085, 1, 'rgb(245, 242, 236)', 4.5)

console.log('\n========== B. accent 家族：浅底 alpha=0.8/0.85（探针 accent #7c6cf0 → 加深 rgb(32,20,123)） ==========')
const ACC = '32, 20, 123'
chk('tcv-stat-label   a=.80 bg252,251,249', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tcv-focus-head   a=.85 bg252,251,249', `rgba(${ACC}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tcv-focus-label  a=.80 bg254,254,253', `rgba(${ACC}, 0.8)`, 1, 'rgb(254, 254, 253)', 4.5)
chk('tcv-capsule-count a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tcv-capsule-go   a=.85 bg252', `rgba(${ACC}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tcv-capsule-empty a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tlp-sub   a=.80 bg252,251,249', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tlp-ghost a=.85 bg252,251,249', `rgba(${ACC}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tlp-empty a=.80 bg252,251,249', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tlp-chip-x a=.85 bg252 (glyph)', `rgba(${ACC}, 0.85)`, 1, 'rgb(252, 251, 249)', 3)
chk('fyn-sub   a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('fyn-toggle a=.85 bg252', `rgba(${ACC}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('fyn-empty a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tag-cloud-title a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tag-cloud-hide  a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('tag-cloud-empty a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('climate-empty   a=.80 bg252', `rgba(${ACC}, 0.8)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('arp-action-desc a=.85 bg239,236,235', `rgba(${ACC}, 0.85)`, 1, 'rgb(239, 236, 235)', 4.5)

console.log('\n========== C. accent 加深对全部内置强调色的稳健性（浅底 bg rgb(252,251,249)） ==========')
for (const hex of ['#7c6cf0', '#d4a574', '#38bdf8', '#6ee7b7', '#e8c060', '#8a9a7a', '#f0c040', '#e0a0d0', '#1f1b16']) {
  const d = deepenForLight(hex)
  const m = d.match(/\d+/g).map(Number)
  for (const a of [0.8, 0.85]) {
    chk(`accent ${hex}→${d} a=${a}`, `rgba(${m[0]}, ${m[1]}, ${m[2]}, ${a})`, 1, 'rgb(252, 251, 249)', 4.5)
  }
}

console.log('\n========== D. ObservationPlanPanel：ink221 浅底 rgba(64,55,38,α) ==========')
const INK221 = '64, 55, 38'
chk('opp-summary   a=.85 bg252,251,249', `rgba(${INK221}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('opp-block-title a=.85 bg252', `rgba(${INK221}, 0.85)`, 1, 'rgb(252, 251, 249)', 4.5)
chk('opp-phase-tip a=.85 bg254,254,253', `rgba(${INK221}, 0.85)`, 1, 'rgb(254, 254, 253)', 4.5)
chk('opp-best-meta a=.85 bg254,254,253', `rgba(${INK221}, 0.85)`, 1, 'rgb(254, 254, 253)', 4.5)

console.log('\n========== E. OutputSnapshotsPanel：ink228 浅底 rgba(59,55,43,α) ==========')
const INK228 = '59, 55, 43'
chk('os-panel-sub  a=.85 bg166,166,162', `rgba(${INK228}, 0.85)`, 1, 'rgb(166, 166, 162)', 4.5)
chk('os-panel-sub  a=.9  bg166,166,162', `rgba(${INK228}, 0.9)`, 1, 'rgb(166, 166, 162)', 4.5)
chk('os-block-label a=.85 bg211,211,208', `rgba(${INK228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)
chk('os-stat-label a=.85 bg211,211,208', `rgba(${INK228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)
chk('os-hint       a=.85 bg211,211,208', `rgba(${INK228}, 0.85)`, 1, 'rgb(211, 211, 208)', 4.5)

console.log('\n========== F. opacity 家族：浅底提 opacity ==========')
// .agp-chip-num: 继承 --text-secondary → 浅底 rgba(31,27,22,0.85)；bg rgb(249,248,245) / rgb(236,234,237)
chk('agp-chip-num  op=.85 color rgba(31,27,22,.85)', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(249, 248, 245)', 4.5)
chk('agp-chip-num  op=.85 bg236,234,237', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(236, 234, 237)', 4.5)
// .agp-chip--on 变体：color = var(--accent) → 浅底加深 rgb(32,20,123)
chk('agp-chip-num(on) op=.85 color rgb(32,20,123)', `rgba(${ACC}, 1)`, 0.85, 'rgb(236, 234, 237)', 4.5)
// .fast-preset-desc / .fast-empty / .bln-empty / .hp-empty: 继承深墨 rgb(31,27,22)
chk('fast-preset-desc op=.75 bg244,243,239', 'rgb(31, 27, 22)', 0.75, 'rgb(244, 243, 239)', 4.5)
chk('fast-empty      op=.75 bg240,238,233', 'rgb(31, 27, 22)', 0.75, 'rgb(240, 238, 233)', 4.5)
chk('bln-empty       op=.75 bg240,238,233', 'rgb(31, 27, 22)', 0.75, 'rgb(240, 238, 233)', 4.5)
chk('hp-empty        op=.75 bg244,243,239', 'rgb(31, 27, 22)', 0.75, 'rgb(244, 243, 239)', 4.5)
// .hf-empty__icon: 继承 rgb(31,27,22)，op .55 → .85；bg rgb(156,153,150) / rgb(248,246,243) / rgb(250,249,247)
chk('hf-empty__icon op=.85 bg156,153,150 (glyph)', 'rgb(31, 27, 22)', 0.85, 'rgb(156, 153, 150)', 3)
chk('hf-empty__icon op=.85 bg248,246,243', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(248, 246, 243)', 3)
chk('hf-empty__icon op=.85 bg250,249,247', 'rgb(31, 27, 22)', 0.85, 'rgb(250, 249, 247)', 3)
// .breath-phase-label.idle-label: color var(--text-muted)=rgba(31,27,22,0.85), op .5 → .85; bg rgb(194,192,190)
chk('breath-phase-label op=.85 bg194,192,190', 'rgba(31, 27, 22, 0.85)', 0.85, 'rgb(194, 192, 190)', 4.5)

console.log('\n========== G. 硬编码浅色 → 深色版 ==========')
// .fast-hint / .bln-hint: #c8a24a (琥珀) → #806527
chk('fast-hint  #806527 bg236,234,229', '#806527', 1, 'rgb(236, 234, 229)', 4.5)
chk('bln-hint   #806527 bg236,234,229', '#806527', 1, 'rgb(236, 234, 229)', 4.5)
// .ds-new-plus / .ds-new-text: #8a94ad (蓝灰) → 深版
for (const c of ['#4a5570', '#454f6b', '#414b66', '#3f4a63', '#4f5a70']) {
  chk(`ds-new-text ${c} bg245,243,238`, c, 1, 'rgb(245, 243, 238)', 4.5)
}
chk('ds-new-plus #414b66 bg245,243,238 (glyph)', '#414b66', 1, 'rgb(245, 243, 238)', 3)
// .ce-panel-sub / .ce-block-label: #8a97ad → 深版
for (const c of ['#414c63', '#454f68', '#3f4a60', '#485268']) {
  chk(`ce-panel-sub ${c} bg245,243,238`, c, 1, 'rgb(245, 243, 238)', 4.5)
}
// .arp-status-text / .arp-action-state: --success #34d399 → 深薄荷绿
for (const c of ['#0f7a55', '#146c4a', '#127a56', '#0d6b4c']) {
  chk(`arp-status-text ${c} bg230,240,231`, c, 1, 'rgb(230, 240, 231)', 4.5)
  chk(`arp-action-state ${c} bg216,233,225`, c, 1, 'rgb(216, 233, 225)', 4.5)
}
// .srs-btn: #cfe0ff → 深蓝
for (const c of ['#1e4a6b', '#245a80', '#1b4562', '#20527a']) {
  chk(`srs-btn ${c} bg217,226,230`, c, 1, 'rgb(217, 226, 230)', 4.5)
}
// .click-hint: rgba(var(--hf-ink-white-rgb), 0.15) → 浅底深墨 rgba(31,27,22,α)
for (const a of [0.7, 0.75, 0.8]) {
  chk(`click-hint rgba(31,27,22,${a}) bg252,251,249`, `rgba(31, 27, 22, ${a})`, 1, 'rgb(252, 251, 249)', 4.5)
}

console.log('\n========== H. --hf-text-muted / --text-low 家族（全局令牌不动，逐类浅底覆写） ==========')
// .syc-sub / .syc-tab / .syc-stat-l / .syc-empty: color var(--hf-text-muted) → 浅底 rgba(31,27,22,0.6) → 提高 alpha
for (const a of [0.75, 0.8, 0.85]) {
  chk(`syc-sub rgba(31,27,22,${a}) bg249,248,246`, `rgba(31, 27, 22, ${a})`, 1, 'rgb(249, 248, 246)', 4.5)
}
chk('syc-stat-l rgba(31,27,22,0.8) bg254,254,254', 'rgba(31, 27, 22, 0.8)', 1, 'rgb(254, 254, 254)', 4.5)
chk('csp-current-label rgba(31,27,22,0.8) bg251,250,248', 'rgba(31, 27, 22, 0.8)', 1, 'rgb(251, 250, 248)', 4.5)
chk('csp-current-role rgba(31,27,22,0.8) bg251,250,248', 'rgba(31, 27, 22, 0.8)', 1, 'rgb(251, 250, 248)', 4.5)
// .mm-panel-sub / .mm-empty: color var(--text-low) → 浅底 rgba(31,27,22,0.82) → 不透明深墨
chk('mm-panel-sub rgb(31,27,22) bg148,148,148', 'rgb(31, 27, 22)', 1, 'rgb(148, 148, 148)', 4.5)
chk('mm-empty     rgb(31,27,22) bg148,148,148', 'rgb(31, 27, 22)', 1, 'rgb(148, 148, 148)', 4.5)
// .lt-stat-num / .lt-stat-label: 白 → 深墨；bg rgb(144,145,148)
chk('lt-stat-num  rgb(31,27,22) bg144,145,148', 'rgb(31, 27, 22)', 1, 'rgb(144, 145, 148)', 4.5)
chk('lt-stat-label rgb(31,27,22) bg144,145,148', 'rgb(31, 27, 22)', 1, 'rgb(144, 145, 148)', 4.5)
// .hf-empty__title: var(--text-bright) → 浅底 rgba(31,27,22,0.9) → 不透明
chk('hf-empty__title rgb(31,27,22) bg135,133,131', 'rgb(31, 27, 22)', 1, 'rgb(135, 133, 131)', 4.5)

console.log(`\n===== 汇总：${TOTAL - FAIL}/${TOTAL} PASS，${FAIL} FAIL =====`)
