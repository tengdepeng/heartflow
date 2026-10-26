// 分析扫描结果：生成具体「文件:行号 / 当前值 → 建议值」清单 + 房间页排名
import fs from 'fs'

const data = JSON.parse(fs.readFileSync('E:/Heartflow/heartflow/audit/scan-views.json', 'utf8'))
const records = data.records

function nearest(v, scale) {
  let best = scale[0], d = Math.abs(v - scale[0])
  for (const s of scale) { const dd = Math.abs(v - s); if (dd < d) { d = dd; best = s } }
  return best
}
const R_OK = new Set([2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 30, 32])
const F_OK = new Set([11, 12, 13, 13.5, 14, 15, 16, 18, 20, 22, 24, 28, 30, 32, 36, 40, 48])
const S_OK = new Set([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 30, 32, 36, 40, 44, 48, 56, 60, 64, 72, 80, 96, 120])
const R_SCALE = [8, 10, 16]
const F_SCALE = [12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48]
const S_SCALE = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]

const suggestRadius = v => (v >= 999 ? 999 : v <= 2 ? v : nearest(v, R_SCALE))
const suggestFont = v => (v < 9 ? v : nearest(v, F_SCALE))
const suggestSpacing = v => (v <= 0 || v > 120 ? v : nearest(v, S_SCALE))

// 离群判定（仅组件级尺寸，排除容器级宽高/布局 padding）
const isFlag = r => {
  if (r.family === 'radius') return !R_OK.has(r.num)
  if (r.family === 'fontsize') return !F_OK.has(r.num)
  if (r.family === 'spacing') return !(S_OK.has(r.num) || (r.num > 120))
  return false
}
const flagged = records.filter(isFlag)

// 具体示例
const radiusEx = records.filter(r => r.family === 'radius' && r.num >= 3 && r.num <= 40 && !R_OK.has(r.num))
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, value: r.num, suggest: suggestRadius(r.num) }))
const radiusCommon = records.filter(r => r.family === 'radius' && [4, 14].includes(r.num))
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, value: r.num, suggest: r.num === 4 ? 6 : 16 }))
const fontEx = records.filter(r => r.family === 'fontsize' && r.num >= 9 && r.num <= 48 && !F_OK.has(r.num) && ![10, 11].includes(r.num))
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, value: r.num, suggest: suggestFont(r.num) }))
const spacingEx = records.filter(r => r.family === 'spacing' && r.num > 0 && r.num <= 120 && !S_OK.has(r.num))
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, value: r.num, suggest: suggestSpacing(r.num) }))
const btnHeightEx = records.filter(r => r.isBtn && (r.prop === 'height' || r.prop === 'min-height') && r.num > 0 && r.num < 200 && ![36, 38, 40, 44, 48].includes(r.num))
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, prop: r.prop, value: r.num, suggest: 40 }))
const iconEx = records.filter(r => r.isIcon && ['height', 'width', 'font-size', 'min-width', 'min-height'].includes(r.prop) && r.num >= 10 && r.num <= 48)
  .map(r => ({ file: r.file, line: r.line, selector: r.selector, prop: r.prop, value: r.num, suggest: nearest(r.num, [16, 20, 24, 28, 32]) }))

// 每房间页指标
const perFile = {}
for (const r of records) {
  const f = r.file
  if (!perFile[f]) perFile[f] = { file: f, radii: new Set(), fonts: new Set(), offR: 0, offF: 0, offS: 0, btn: 0, total: 0, btnDevs: 0 }
  perFile[f].total++
  if (r.family === 'radius') perFile[f].radii.add(r.num)
  if (r.family === 'fontsize') perFile[f].fonts.add(r.num)
}
for (const r of flagged) {
  const f = r.file; if (!perFile[f]) continue
  if (r.family === 'radius') perFile[f].offR++
  if (r.family === 'fontsize') perFile[f].offF++
  if (r.family === 'spacing') perFile[f].offS++
}
for (const r of btnHeightEx) { const f = r.file; if (perFile[f]) perFile[f].btnDevs++ }

const ranked = Object.values(perFile)
  .map(o => ({ ...o, radii: o.radii.size, fonts: o.fonts.size }))
  .sort((a, b) => (b.offR + b.offF + b.offS + b.btnDevs) - (a.offR + a.offF + a.offS + a.btnDevs))
  .slice(0, 30)

// 维度分布（仅组件级，剔除布局级宽高噪声）
function dist(fam, pred) {
  const m = {}
  for (const r of records) if (r.family === fam && (!pred || pred(r))) m[r.num] = (m[r.num] || 0) + 1
  return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]))
}

const out = {
  ranked,
  radiusEx: radiusEx.slice(0, 50),
  radiusCommon: radiusCommon.slice(0, 30),
  fontEx: fontEx.slice(0, 50),
  spacingEx: spacingEx.slice(0, 50),
  btnHeightEx: btnHeightEx.slice(0, 40),
  iconEx: iconEx.slice(0, 40),
  counts: {
    radiusOff: radiusEx.length, radiusCommon: radiusCommon.length,
    fontOff: fontEx.length, spacingOff: spacingEx.length,
    btnHeightDev: btnHeightEx.length, iconOff: iconEx.length,
    flaggedTotal: flagged.length,
  },
  distributions: {
    radius: dist('radius'),
    fontsize: dist('fontsize'),
    spacing: dist('spacing'),
    btnHeight: dist('size', r => r.isBtn && ['height', 'min-height'].includes(r.prop) && r.num < 200),
    iconSize: dist('size', r => r.isIcon && ['height', 'width'].includes(r.prop) && r.num <= 64),
  },
}
fs.writeFileSync('E:/Heartflow/heartflow/audit/findings.json', JSON.stringify(out, null, 2))

const fmt = a => a.map(x => `  ${x.file}:${x.line}  ${x.selector}  ${x.prop ? x.prop + ':' : ''}${x.value}${x.suggest !== undefined ? ' → ' + x.suggest : ''}`).join('\n')
console.log('总记录:', records.length, ' 离群:', flagged.length)
console.log('\n===== 排名前 15 房间页（离群声明数） =====')
console.log(ranked.slice(0, 15).map((r, i) => `${i + 1}. ${r.file}  圆角种类=${r.radii} 字号种类=${r.fonts} 离群R/F/S/btn=${r.offR}/${r.offF}/${r.offS}/${r.btnDevs}`).join('\n'))
console.log('\n===== 示例：非令牌圆角(>3 且不在6/8/10/12/16/999) =====')
console.log(fmt(radiusEx.slice(0, 18)))
console.log('\n===== 示例：常用非令牌圆角 4/14 =====')
console.log(fmt(radiusCommon.slice(0, 10)))
console.log('\n===== 示例：离群字号 =====')
console.log(fmt(fontEx.slice(0, 22)))
console.log('\n===== 示例：离群间距 =====')
console.log(fmt(spacingEx.slice(0, 22)))
console.log('\n===== 示例：按钮高度偏离40 =====')
console.log(fmt(btnHeightEx.slice(0, 18)))
console.log('\n===== 示例：图标尺寸离散 =====')
console.log(fmt(iconEx.slice(0, 14)))
console.log('\ncounts:', JSON.stringify(out.counts))
