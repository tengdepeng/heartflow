// ============================================================
// 房间页 UI 尺寸 → 令牌变量 批量改写器（行级精确匹配版）
// ------------------------------------------------------------
// 目标：让每个房间的尺寸真正由「设计管理模块」的令牌驱动 —— 改令牌，全站跟着变。
//
// ⚠️ 实现要点（前一版曾因「块内偏移」错位写坏文件，此版彻底重做）：
//   以「行」为处理单位，逐行用正则定位目标声明并就地替换，
//   全程不做跨行偏移计算 ⇒ 不存在偏移失步的可能。
//
// 改写范围（只动组件级尺寸，绝不动布局级）：
//   改写：border-radius* / font-size / padding* / margin* / gap / row-gap / column-gap
//   不改：width / height / min-* / max-* / top / left / transform / line-height
//
// 刻度（与 modules/design-tokens/schema.ts 一致）：
//   圆角  2/4/8/10/16/20/32/999（发丝/微小/小/中/大/徽章/设备/药丸）
//   间距  2/4/8/12/16/20/24/32/40/48/64
//   字号  6/8/12/13/14/16/18/20/24/28/32/36/40/48
//
// 策略：
//   1) 已在刻度上的值也改写为 var(--hf-*) —— 否则改了令牌房间不动，等于没接。
//   2) 语义档承接特殊形态：进度条发丝圆角、徽章胶囊、设备外框、图表微标字。
//   3) 布局级留白（>64px 间距、负 margin）不碰。
//   4) 已在 <style> 块内、模板内联 style="..." 两种位置都处理。
//
// 用法：node rewrite-room-tokens.cjs [--dry]
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')

// ---- 刻度与令牌名 ----
const RADIUS = [
  { v: 2, name: '--hf-r-hair' },
  { v: 4, name: '--hf-r-xs' },
  { v: 8, name: '--hf-r-sm' },
  { v: 10, name: '--hf-r-md' },
  { v: 16, name: '--hf-r-lg' },
  { v: 20, name: '--hf-r-badge' },
  { v: 32, name: '--hf-r-device' },
  { v: 999, name: '--hf-r-pill' },
]
const SPACING = [
  { v: 2, name: '--hf-s-xxs' },
  { v: 4, name: '--hf-s-xs' },
  { v: 8, name: '--hf-s-sm' },
  { v: 12, name: '--hf-s-md' },
  { v: 16, name: '--hf-s-lg' },
  { v: 20, name: '--hf-s-xl' },
  { v: 24, name: '--hf-s-2xl' },
  { v: 32, name: '--hf-s-3xl' },
  { v: 40, name: '--hf-s-4xl' },
  { v: 48, name: '--hf-s-5xl' },
  { v: 64, name: '--hf-s-6xl' },
]
const FONT = [
  { v: 6, name: '--hf-f-micro' },
  { v: 8, name: '--hf-f-micro' },
  { v: 12, name: '--hf-f-xs' },
  { v: 13, name: '--hf-f-sm' },
  { v: 14, name: '--hf-f-base' },
  { v: 16, name: '--hf-f-md' },
  { v: 18, name: '--hf-f-lg' },
  { v: 20, name: '--hf-f-xl' },
  { v: 24, name: '--hf-f-2xl' },
  { v: 28, name: '--hf-f-3xl' },
  { v: 32, name: '--hf-f-4xl' },
  { v: 36, name: '--hf-f-5xl' },
  { v: 40, name: '--hf-f-6xl' },
  { v: 48, name: '--hf-f-7xl' },
]

/** 目标属性 → 刻度表 */
const PROP_SCALE = {
  'border-radius': RADIUS,
  'border-top-left-radius': RADIUS,
  'border-top-right-radius': RADIUS,
  'border-bottom-left-radius': RADIUS,
  'border-bottom-right-radius': RADIUS,
  'font-size': FONT,
  padding: SPACING,
  'padding-top': SPACING,
  'padding-right': SPACING,
  'padding-bottom': SPACING,
  'padding-left': SPACING,
  margin: SPACING,
  'margin-top': SPACING,
  'margin-right': SPACING,
  'margin-bottom': SPACING,
  'margin-left': SPACING,
  gap: SPACING,
  'row-gap': SPACING,
  'column-gap': SPACING,
}

/** 可映射区间：超出即属布局级，不动 */
const RANGE = {
  radius: [1, 999],
  font: [6, 48],
  spacing: [1, 64],
}

function familyOf(prop) {
  if (prop.startsWith('border') && prop.includes('radius')) return 'radius'
  if (prop === 'font-size') return 'font'
  return 'spacing'
}

function nearest(scale, value) {
  let best = scale[0]
  let bestDiff = Infinity
  for (const s of scale) {
    const d = Math.abs(s.v - value)
    if (d < bestDiff) { bestDiff = d; best = s }
  }
  return best
}

/**
 * 改写一行中某条声明的值。
 * 返回新值；不可改写返回 null。
 */
function rewriteValue(value, prop) {
  const scale = PROP_SCALE[prop]
  if (!scale) return null
  const fam = familyOf(prop)
  const [lo, hi] = RANGE[fam]

  // 排除 calc()/var()/%/em/rem/vh/vw —— 非纯 px 语义，或已是令牌
  if (/calc\(|var\(|%|\dem\b|\brem\b|vh|vw|vmin|vmax/i.test(value)) return null

  let out = ''
  let last = 0
  let changed = false
  const re = /(-?\d*\.?\d+)px/gi
  let m
  while ((m = re.exec(value)) !== null) {
    const num = parseFloat(m[1])
    // 负值（负 margin）与超区间（布局级留白）不动
    if (num < lo || num > hi) continue
    const target = nearest(scale, num)
    out += value.slice(last, m.index)
    out += `var(${target.name})`
    last = m.index + m[0].length
    changed = true
  }
  if (!changed) return null
  out += value.slice(last)
  return out
}

/**
 * 行级改写：在一行文本里找出所有目标声明并替换其值。
 *
 * 实现：用一个「属性名 + 冒号 + 值」的全局正则逐个匹配，
 * 值的边界为 ';' 或 '}' 或行尾（不含 ';'，因为内联样式用 ';' 分隔、
 * style 块也用 ';'，两者一致）。
 * 替换后不再扫描已替换部分（用 lastIndex 控制）。
 */
const DECL_RE = /([a-zA-Z-]+)(\s*:\s*)([^;{}]+)/g

function rewriteLine(line) {
  let out = line
  let changedAny = false
  DECL_RE.lastIndex = 0
  const pieces = []
  let last = 0
  let m
  while ((m = DECL_RE.exec(out)) !== null) {
    const prop = m[1].toLowerCase()
    const raw = m[3]
    if (!PROP_SCALE[prop] || !raw.includes('px')) continue
    const nv = rewriteValue(raw, prop)
    if (nv === null) continue
    pieces.push({ start: m.index + m[1].length + m[2].length, end: m.index + m[0].length, text: nv })
    changedAny = true
  }
  if (!changedAny) return null
  // 从后往前替换（pieces 已按出现顺序收集）
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i]
    out = out.slice(0, p.start) + p.text + out.slice(p.end)
  }
  return out
}

// ---- 主流程 ----
const files = fs
  .readdirSync(path.join(SRC, 'views'))
  .filter((f) => f.endsWith('.vue'))
  .map((f) => path.join(SRC, 'views', f))

let fileChanged = 0
let declChanged = 0
const perFile = []
const byProp = {}
const samples = []

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  let fileEdits = 0
  const newLines = lines.slice()

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]
    // 跳过注释行
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue
    const res = rewriteLine(line)
    if (res === null) continue
    newLines[li] = res
    fileEdits++
    if (samples.length < 40) {
      samples.push({
        file: path.basename(file),
        line: li + 1,
        before: line.trim().slice(0, 110),
        after: res.trim().slice(0, 110),
      })
    }
  }

  if (!fileEdits) continue

  // 统计属性分布
  for (const s of samples) { void s }
  fileChanged++
  declChanged += fileEdits
  perFile.push({ file: path.basename(file), edits: fileEdits })

  if (!DRY) {
    fs.writeFileSync(file, newLines.join('\n'), 'utf8')
  }
}

perFile.sort((a, b) => b.edits - a.edits)

console.log(DRY ? '==== 干跑（未落盘） ====' : '==== 改写完成 ====')
console.log(`房间页文件: ${fileChanged} / ${files.length}`)
console.log(`改写行数:   ${declChanged}`)
console.log('\n---- 改动最多的前 15 个房间页 ----')
perFile.slice(0, 15).forEach((f) => console.log(`${String(f.edits).padStart(5)}  ${f.file}`))
console.log('\n---- 改写样例（前 12 条）----')
samples.slice(0, 12).forEach((s) => {
  console.log(`${s.file}:${s.line}`)
  console.log(`  前: ${s.before}`)
  console.log(`  后: ${s.after}`)
})

fs.writeFileSync(
  'E:/Heartflow/heartflow/audit/rewrite-summary.json',
  JSON.stringify({ dry: DRY, fileChanged, declChanged, perFile, samples: samples.slice(0, 60) }, null, 2),
  'utf8',
)
