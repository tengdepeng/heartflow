// ============================================================
// 组件层 UI 尺寸 → 令牌变量 批量改写（第二阶段）
// ------------------------------------------------------------
// 与房间页同构治理：把 components/ 下 562 个组件的组件级尺寸
// 改为消费 --hf-* 令牌，使「设计管理模块」的刻度调整能覆盖到共享组件。
//
// ⚠️ 实现要点（房间页踩过的坑，此处严格规避）：
//   1) **行级处理**，绝不用「块内偏移」拼接（曾写坏 89 个文件）
//   2) 改写前先 --dry 审样例；写后验花括号配平 + 令牌都有定义
//   3) :deep()/伪类选择器里的冒号会被当声明分隔符 ⇒ 按行就地替换
//
// 刻度（与 modules/design-tokens/schema.ts 一致）：
//   圆角  2/4/8/10/16/20/32/999（发丝/微小/小/中/大/徽章/设备/药丸）
//   间距  2/4/8/12/16/20/24/32/40/48/64
//   字号  6/8/12/13/14/16/18/20/24/28/32/36/40/48
//
// 用法：node rewrite-component-tokens.cjs [--dry] [--scope=components] [--file=<name>]
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')
const SCOPE_ARG = process.argv.find((a) => a.startsWith('--scope='))
const SCOPE = SCOPE_ARG ? SCOPE_ARG.split('=')[1] : 'components'
const FILE_ARG = process.argv.find((a) => a.startsWith('--file='))
const ONLY = FILE_ARG ? FILE_ARG.split('=')[1] : null

// ---- 刻度与令牌名（与 schema.ts 保持一致） ----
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

/** 改写一条声明的值；不可改写返回 null */
function rewriteValue(value, prop) {
  const scale = PROP_SCALE[prop]
  if (!scale) return null
  const fam = familyOf(prop)
  const [lo, hi] = RANGE[fam]
  if (/calc\(|var\(|%|\dem\b|\brem\b|vh|vw|vmin|vmax/i.test(value)) return null

  let out = ''
  let last = 0
  let changed = false
  const re = /(-?\d*\.?\d+)px/gi
  let m
  while ((m = re.exec(value)) !== null) {
    const num = parseFloat(m[1])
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

/** 行级改写：在一行里找出所有目标声明并替换其值 */
const DECL_RE = /([a-zA-Z-]+)(\s*:\s*)([^;{}]+)/g

function rewriteLine(line) {
  let out = line
  const pieces = []
  DECL_RE.lastIndex = 0
  let m
  while ((m = DECL_RE.exec(out)) !== null) {
    const prop = m[1].toLowerCase()
    const raw = m[3]
    if (!PROP_SCALE[prop] || !raw.includes('px')) continue
    const nv = rewriteValue(raw, prop)
    if (nv === null) continue
    pieces.push({
      start: m.index + m[1].length + m[2].length,
      end: m.index + m[0].length,
      text: nv,
      prop,
    })
  }
  if (!pieces.length) return null
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i]
    out = out.slice(0, p.start) + p.text + out.slice(p.end)
  }
  return out
}

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__' || e.name.startsWith('.')) continue
      walk(p, out)
    } else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

const root = path.join(SRC, SCOPE)
let files = walk(root)
if (ONLY) files = files.filter((f) => f.includes(ONLY))

let fileChanged = 0
let declChanged = 0
const perFile = []
const samples = []

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const newLines = lines.slice()
  let n = 0
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue
    if (!/px/.test(line)) continue
    const res = rewriteLine(line)
    if (res === null) continue
    newLines[li] = res
    n++
    if (samples.length < 24) {
      samples.push({
        file: path.relative(SRC, file).replace(/\\/g, '/'),
        line: li + 1,
        before: line.trim().slice(0, 100),
        after: res.trim().slice(0, 100),
      })
    }
  }
  if (!n) continue
  fileChanged++
  declChanged += n
  perFile.push({ file: path.relative(SRC, file).replace(/\\/g, '/'), edits: n })
  if (!DRY) fs.writeFileSync(file, newLines.join('\n'), 'utf8')
}

perFile.sort((a, b) => b.edits - a.edits)

console.log(DRY ? '==== 干跑（未落盘） ====' : '==== 改写完成 ====')
console.log(`扫描文件: ${files.length}`)
console.log(`改写文件: ${fileChanged}`)
console.log(`改写声明: ${declChanged}`)
console.log('\n---- 改动最多的文件（前 15）----')
perFile.slice(0, 15).forEach((f) => console.log(`${String(f.edits).padStart(5)}  ${f.file}`))
console.log('\n---- 改写样例（前 12）----')
samples.slice(0, 12).forEach((s) => {
  console.log(`${s.file}:${s.line}`)
  console.log(`  前: ${s.before}`)
  console.log(`  后: ${s.after}`)
})

fs.writeFileSync(
  'E:/Heartflow/heartflow/audit/rewrite-component-summary.json',
  JSON.stringify({ dry: DRY, scope: SCOPE, fileChanged, declChanged, perFile, samples }, null, 2),
  'utf8',
)