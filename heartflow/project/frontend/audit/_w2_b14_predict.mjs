// 第十四批改法真值预演：按探针同口径计算改前/改后 ratio
// 口径（来自 probe_deep_v5.mjs v5c）：
//   eff = color(自身 alpha × 祖先 opacity 累乘) 合成到 bg
//   ratio = (max(lum)+0.05)/(min(lum)+0.05)
const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4) }
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
const P = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 } }

// ── 实测真值（来自 _w2_b14_truth.json + 探针 bgColor）────────────────────────
const DEEP = {
  accent: P('rgb(124,108,240)'),        // --accent #7c6cf0
  accentText: P('rgb(157,145,244)'),    // --accent-text（运行时提亮版）
  textSecondary: P('rgb(142,142,147)'), // --text-secondary #8e8e93（不透明）
  textMuted44: P('rgba(232,232,237,0.44)'),
  textBright: P('rgba(232,232,237,0.7)'),
  textMedium: P('rgba(232,232,237,0.53)'),
}
const LIGHT = {
  accent: P('rgb(32,20,123)'),          // 浅底 --accent #20147b
  accentText: P('rgb(32,20,123)'),      // 浅底 --accent-text = 同值 ⇒ 像素不变
  textSecondary: P('rgba(31,27,22,0.85)'),
  textMuted44: P('rgba(31,27,22,0.85)'), // 浅底 --text-muted = rgba(31,27,22,0.85)
  textBright: P('rgba(31,27,22,0.90)'),
  textMedium: P('rgba(31,27,22,0.88)'),
}

const show = (tag, fg, bg, opTotal, need) => {
  const eff = over({ ...fg, a: fg.a * opTotal }, bg)
  const r = ratio(eff, bg)
  const ok = r >= need
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${tag.padEnd(44)} ratio=${r.toFixed(2).padStart(6)} need=${need}`)
  return r
}

console.log('════════ DEEP（深底）════════')
// bg 取探针实测
const dBgPanel = P('rgb(19,19,24)')      // agp/stp chip 外层底
const dBgChip = P('rgb(25,24,37)')       // chip--on 紫底
const dBgItem = P('rgb(29,28,38)')       // item 卡底
const dBgTitle = P('rgb(38,36,58)')      // stp-season 徽标底（紫 rgba .1 叠）
const dBgNote = P('rgb(25,25,29)')       // note/total 底

console.log('-- agp-chip-num / stp-chip-num（数字标签，10px，need 4.5）--')
show('改前 默认态 textSecondary@op0.6', DEEP.textSecondary, dBgPanel, 0.6, 4.5)
show('改后 默认态 textSecondary@op1', DEEP.textSecondary, dBgPanel, 1, 4.5)
show('改前 on态 accent@op0.6', DEEP.accent, dBgChip, 0.6, 4.5)
show('改后 on态 accentText@op1', DEEP.accentText, dBgChip, 1, 4.5)

console.log('-- agp-kind / stp-en（10px，need 4.5）--')
show('改前 textMuted44', DEEP.textMuted44, dBgItem, 1, 4.5)
show('改后 textSecondary(#8e8e93 不透明)', DEEP.textSecondary, dBgItem, 1, 4.5)

console.log('-- agp-note/agp-total/stp-note/stp-total（10-11px，need 4.5）--')
show('改前 textMuted44', DEEP.textMuted44, dBgNote, 1, 4.5)
show('改后 textSecondary', DEEP.textSecondary, dBgNote, 1, 4.5)

console.log('-- stp-season（10px 徽标，need 4.5）--')
show('改前 accent@紫底', DEEP.accent, dBgTitle, 1, 4.5)
show('改后 accentText@紫底', DEEP.accentText, dBgTitle, 1, 4.5)

console.log('-- stp-more（11px 链接文字，need 4.5）--')
show('改前 accent', DEEP.accent, dBgItem, 1, 4.5)
show('改后 accentText', DEEP.accentText, dBgItem, 1, 4.5)

console.log('\n════════ LIGHT（浅底）════════')
const lBgPanel = P('rgb(249,248,245)')
const lBgChip = P('rgb(236,234,237)')
const lBgItem = P('rgb(249,248,245)')

console.log('-- agp-chip-num / stp-chip-num（need 4.5）--')
show('改前 默认态 textSecondary@op0.6', LIGHT.textSecondary, lBgPanel, 0.6, 4.5)
show('改后 默认态 textSecondary@op1', LIGHT.textSecondary, lBgPanel, 1, 4.5)
show('改前 on态 accent@op0.6', LIGHT.accent, lBgChip, 0.6, 4.5)
show('改后 on态 accentText@op1', LIGHT.accentText, lBgChip, 1, 4.5)

console.log('-- agp-kind / stp-en / note / total（浅底本来 PASS，检查是否退化）--')
show('现状 textMuted44(=0.85 浅底)', LIGHT.textMuted44, lBgItem, 1, 4.5)
show('改后 textSecondary(=0.85 浅底)', LIGHT.textSecondary, lBgItem, 1, 4.5)

console.log('-- stp-season / stp-more（浅底本来 PASS）--')
show('现状 accent', LIGHT.accent, P('rgb(236,234,237)'), 1, 4.5)
show('改后 accentText（浅底同值）', LIGHT.accentText, P('rgb(236,234,237)'), 1, 4.5)

console.log('\n════════ 附加：层级保持候选（数字应比标签更淡但仍达标）════════')
const dSec = P('rgb(142,142,147)')
const lSec = P('rgba(31,27,22,0.85)')
console.log('-- DEEP 面板底 rgb(19,19,24)，标签色 = textSecondary(#8e8e93) --')
show('标签 textSecondary', dSec, dBgPanel, 1, 4.5)
show('候选 textDim(0.48)', P('rgba(232,232,237,0.48)'), dBgPanel, 1, 4.5)
show('候选 textMedium(0.53)', P('rgba(232,232,237,0.53)'), dBgPanel, 1, 4.5)
show('候选 textBright(0.7)', P('rgba(232,232,237,0.7)'), dBgPanel, 1, 4.5)
console.log('-- LIGHT 面板底 rgb(249,248,245)，标签色 = textSecondary(0.85) --')
show('标签 textSecondary', lSec, lBgPanel, 1, 4.5)
show('候选 textDim(0.84)', P('rgba(31,27,22,0.84)'), lBgPanel, 1, 4.5)
show('候选 textMedium(0.88)', P('rgba(31,27,22,0.88)'), lBgPanel, 1, 4.5)
show('候选 textBright(0.90)', P('rgba(31,27,22,0.90)'), lBgPanel, 1, 4.5)

console.log('\n════════ 最终方案全组合校验 ════════')
console.log('-- DEEP chip 数字：默认态 textMedium(0.53) --')
show('默认态 on rgb(19,19,24)', P('rgba(232,232,237,0.53)'), dBgPanel, 1, 4.5)
show('默认态 on rgb(25,24,37)', P('rgba(232,232,237,0.53)'), dBgChip, 1, 4.5)
console.log('-- DEEP chip 数字：on 态 accentText --')
show('on态 on rgb(25,24,37)', P('rgb(157,145,244)'), dBgChip, 1, 4.5)
show('on态 on rgb(19,19,24)', P('rgb(157,145,244)'), dBgPanel, 1, 4.5)
console.log('-- LIGHT chip 数字：默认态 textMedium(0.88) --')
show('默认态 on rgb(249,248,245)', P('rgba(31,27,22,0.88)'), lBgPanel, 1, 4.5)
show('默认态 on rgb(236,234,237)', P('rgba(31,27,22,0.88)'), lBgChip, 1, 4.5)
console.log('-- LIGHT chip 数字：on 态 accentText(=accent 同值) --')
show('on态 on rgb(236,234,237)', P('rgb(32,20,123)'), lBgChip, 1, 4.5)
show('on态 on rgb(249,248,245)', P('rgb(32,20,123)'), lBgPanel, 1, 4.5)
console.log('-- DEEP 其他类：textSecondary 落底校验 --')
show('agp-kind/stp-en on rgb(29,28,38)', P('rgb(142,142,147)'), P('rgb(29,28,38)'), 1, 4.5)
show('note/total on rgb(25,25,29)', P('rgb(142,142,147)'), P('rgb(25,25,29)'), 1, 4.5)
console.log('-- DEEP stp-season accentText 落底 --')
show('stp-season on rgb(38,36,58)', P('rgb(157,145,244)'), P('rgb(38,36,58)'), 1, 4.5)
show('stp-more on rgb(29,28,38)', P('rgb(157,145,244)'), P('rgb(29,28,38)'), 1, 4.5)
