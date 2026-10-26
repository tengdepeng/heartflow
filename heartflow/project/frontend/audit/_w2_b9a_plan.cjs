// b9a：把所有 hf-ink-* 令牌的「浅底取值」对每个目标背景做对比度试算，挑最优候选。
const fs = require('fs')
const path = require('path')
const { ev } = require('./_w2_b9a_calc.cjs')

const css = fs.readFileSync('E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css', 'utf8')

/** 取令牌在浅底段的值（最后一个声明），以及深底段的值（第一个声明） */
function deepLight(name) {
  const re = new RegExp(`--${name}:\\s*([^;]+);`, 'g')
  const vals = []
  let m
  while ((m = re.exec(css))) vals.push(m[1].trim())
  if (!vals.length) return null
  const arr = (s) => s.split(',').map((x) => parseInt(x.trim(), 10))
  return { deep: arr(vals[0]), light: arr(vals[vals.length - 1]), n: vals.length }
}

const names = new Set()
for (const m of css.matchAll(/--(hf-ink-[a-z0-9-]+-rgb):/g)) names.add(m[1])
for (const m of css.matchAll(/--(hf-white-rgb):/g)) names.add(m[1])
const TOKENS = [...names].map((n) => ({ name: n, v: deepLight(n) })).filter((t) => t.v && t.v.light.length === 3)

// 目标：(名称, 需要达到的门槛, opTotal, 背景 rgb)  —— 背景取自 _w2_b8_after_light.json 实测
const TARGETS = [
  ['dw-kicker', 4.5, 0.9, [245, 243, 238], 'warm-gold'],
  ['dw-title', 4.5, 1, [245, 243, 238], 'warm-pale'],
  ['dw-count', 4.5, 1, [240, 230, 214], 'warm-gold'],
  ['dw-add-btn', 4.5, 1, [196, 194, 190], 'warm-gold'],
  ['dw-option-del', 3, 1, [203, 177, 169], 'warm-rose'],
  ['dw-reset', 4.5, 1, [245, 243, 238], 'warm-mid'],
  ['dw-history-title', 4.5, 0.85, [245, 243, 238], 'warm-gold'],
  ['dw-history-empty', 4.5, 1, [245, 243, 238], 'warm-dim'],
  ['bop-stat-num', 4.5, 1, [244, 243, 242], 'moss-pale'],
  ['bop-rule-name', 4.5, 1, [254, 254, 253], 'moss-pale'],
  ['bop-btn', 4.5, 1, [254, 254, 253], 'warm-red'],
  ['bop-suggest-sev', 4.5, 1, [231, 234, 227], 'moss-mid'],
  ['weather-btn', 3, 1, [186, 184, 182], 'neutral'],
  ['plant-btn', 4.5, 1, [128, 184, 208], 'neutral'],
  ['intensity-hint', 4.5, 0.75, [245, 243, 238], 'neutral'],
  ['weather-hint', 4.5, 0.75, [245, 243, 238], 'neutral'],
  ['activity-hint', 4.5, 0.75, [245, 243, 238], 'neutral'],
  ['lod-label', 4.5, 0.75, [225, 223, 219], 'neutral'],
  ['lod-desc', 4.5, 0.75, [229, 227, 223], 'neutral'],
  ['lod-count', 4.5, 0.75, [227, 225, 221], 'neutral'],
  ['rp-hint', 4.5, 1, [236, 234, 229], 'warm-gold'],
  ['rp-form-hint', 4.5, 0.75, [244, 243, 239], 'ink31'],
  ['rp-level', 4.5, 0.75, [244, 243, 239], 'ink31'],
  ['rp-block-sub', 4.5, 0.75, [244, 243, 239], 'ink31'],
  ['rp-comp-detail', 4.5, 0.75, [244, 243, 239], 'ink31'],
  ['rp-empty', 4.5, 0.75, [240, 238, 233], 'ink31'],
  ['pd-panel-sub', 4.5, 1, [245, 243, 239], 'azure-dim'],
  ['pd-stat-num', 4.5, 1, [237, 235, 230], 'azure-pale'],
  ['pd-stat-label', 4.5, 1, [237, 235, 230], 'azure-dim'],
  ['pd-block-label', 4.5, 1, [245, 243, 239], 'azure-dim'],
  ['pd-hint', 4.5, 1, [245, 243, 239], 'azure-dimmer'],
  ['wbp-sub', 4.5, 0.55, [245, 243, 238], 'cool'],
  ['wbp-badge-label', 4.5, 0.85, [239, 237, 235], 'cool'],
  ['wbp-block-label', 4.5, 0.55, [245, 243, 238], 'cool'],
  ['wbp-cell-label', 4.5, 0.6, [243, 241, 237], 'cool'],
  ['wbp-empty', 4.5, 0.55, [245, 243, 238], 'cool'],
  ['lt-panel-title', 4.5, 1, [245, 243, 238], 'azure-pale'],
  ['lt-panel-sub', 4.5, 1, [245, 243, 238], 'azure-dim'],
  ['lt-stat-num', 4.5, 1, [144, 145, 148], 'azure-pale'],
  ['lt-stat-label', 4.5, 1, [144, 145, 148], 'azure-dim'],
  ['lt-block-label', 4.5, 1, [245, 243, 238], 'azure-dim'],
  ['lt-hint', 4.5, 1, [245, 243, 238], 'azure-dimmer'],
]

// 每个 target 打印：所有满足门槛的令牌里「离深底原色最近」的前 5 名（保持色相观感）
const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
console.log('=== 候选令牌（按色相最接近排序，仅列达标者）===')
for (const [name, need, op, bg] of TARGETS) {
  const ok = TOKENS
    .map((t) => ({ t, r: ev(t.v.light, 1, op, bg).r }))
    .filter((x) => x.r >= need)
  if (!ok.length) { console.log(`!! ${name}: 无达标令牌`); continue }
  console.log(`\n-- ${name} (need=${need}, op=${op}, bg=[${bg}])  达标 ${ok.length} 个`)
  for (const x of ok) {
    console.log(`   ${x.t.name.padEnd(34)} light=[${x.t.v.light}]  deep=[${x.t.v.deep}]  → ${x.r.toFixed(2)}`)
  }
}
