// ============================================================
// 共享 CSS 文件尺寸令牌化（补 lint 盲区）
// ------------------------------------------------------------
// 背景：lint-design-tokens.cjs 只扫 .vue 的 <style> 块，
//       4 个共享 CSS（knowledge/guard/craft/will-shared.css）
//       共 813 处裸 px 尺寸未被治理 ⇒ 用户改令牌时它们不跟随。
//
// 处置：与房间页/组件层同构治理 —— 组件级尺寸改 var(--hf-*)，布局级保留。
// ⚠️ 同样禁用「块内偏移」拼接 ⇒ 行级处理。
// ⚠️ !important 声明不动（全局 html 兜底，改动风险高且非组件级语义）。
//
// 用法：node rewrite-css-tokens.cjs [--dry] [--file=<name>]
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')
const FILE_ARG = process.argv.find((a) => a.startsWith('--file='))
const ONLY = FILE_ARG ? FILE_ARG.split('=')[1] : null

// ---- 刻度（与 modules/design-tokens/schema.ts 一致） ----
const RADIUS = [
  { v: 2, name: '--hf-r-hair' }, { v: 4, name: '--hf-r-xs' },
  { v: 8, name: '--hf-r-sm' }, { v: 10, name: '--hf-r-md' },
  { v: 16, name: '--hf-r-lg' }, { v: 20, name: '--hf-r-badge' },
  { v: 32, name: '--hf-r-device' }, { v: 999, name: '--hf-r-pill' },
]
const SPACING = [
  { v: 2, name: '--hf-s-xxs' }, { v: 4, name: '--hf-s-xs' },
  { v: 8, name: '--hf-s-sm' }, { v: 12, name: '--hf-s-md' },
  { v: 16, name: '--hf-s-lg' }, { v: 20, name: '--hf-s-xl' },
  { v: 24, name: '--hf-s-2xl' }, { v: 32, name: '--hf-s-3xl' },
  { v: 40, name: '--hf-s-4xl' }, { v: 48, name: '--hf-s-5xl' },
  { v: 64, name: '--hf-s-6xl' },
]
const FONT = [
  { v: 6, name: '--hf-f-micro' }, { v: 8, name: '--hf-f-micro' },
  { v: 12, name: '--hf-f-xs' }, { v: 13, name: '--hf-f-sm' },
  { v: 14, name: '--hf-f-base' }, { v: 16, name: '--hf-f-md' },
  { v: 18, name: '--hf-f-lg' }, { v: 20, name: '--hf-f-xl' },
  { v: 24, name: '--hf-f-2xl' }, { v: 28, name: '--hf-f-3xl' },
  { v: 32, name: '--hf-f-4xl' }, { v: 36, name: '--hf-f-5xl' },
  { v: 40, name: '--hf-f-6xl' }, { v: 48, name: '--hf-f-7xl' },
]

const PROP_SCALE = {
  'border-radius': RADIUS,
  'border-top-left-radius': RADIUS, 'border-top-right-radius': RADIUS,
  'border-bottom-left-radius': RADIUS, 'border-bottom-right-radius': RADIUS,
  'font-size': FONT,
  padding: SPACING, 'padding-top': SPACING, 'padding-right': SPACING,
  'padding-bottom': SPACING, 'padding-left': SPACING,
  margin: SPACING, 'margin-top': SPACING, 'margin-right': SPACING,
  'margin-bottom': SPACING, 'margin-left': SPACING,
  gap: SPACING, 'row-gap': SPACING, 'column-gap': SPACING,
}
const RANGE = { radius: [1, 999], font: [6, 48], spacing: [1, 64] }

function familyOf(prop) {
  if (prop.startsWith('border') && prop.includes('radius')) return 'radius'
  if (prop === 'font-size') return 'font'
  return 'spacing'
}
function nearest(scale, v) {
  let best = scale[0], bd = Infinity
  for (const s of scale) { const d = Math.abs(s.v - v); if (d < bd) { bd = d; best = s } }
  return best
}
function rewriteValue(value, prop) {
  const scale = PROP_SCALE[prop]
  if (!scale) return null
  const [lo, hi] = RANGE[familyOf(prop)]
  if (/calc\(|var\(|%|\b(em|rem|vh|vw|vmin|vmax)\b/i.test(value)) return null
  let out = '', last = 0, changed = false
  const re = /(-?\d*\.?\d+)px/gi
  let m
  while ((m = re.exec(value)) !== null) {
    const n = parseFloat(m[1])
    if (n < lo || n > hi) continue
    out += value.slice(last, m.index) + `var(${nearest(scale, n).name})`
    last = m.index + m[0].length
    changed = true
  }
  if (!changed) return null
  return out + value.slice(last)
}

// ---- 行级改写 ----
const DECL_RE = /([a-zA-Z-]+)(\s*:\s*)([^;{}]+)/g

function rewriteLine(line) {
  // !important 声明不动（全局 html 级兜底，非组件级语义）
  if (line.includes('!important')) return null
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
    pieces.push({ start: m.index + m[1].length + m[2].length, end: m.index + m[0].length, text: nv })
  }
  if (!pieces.length) return null
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i]
    out = out.slice(0, p.start) + p.text + out.slice(p.end)
  }
  return out
}

function walkCss(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue
      walkCss(p, out)
    } else if (e.name.endsWith('.css')) out.push(p)
  }
  return out
}

const files = walkCss(SRC)
  .filter((f) => (ONLY ? f.includes(ONLY) : true))
  // ⚠️ 排除令牌定义文件本身：它是 --hf-* 的定义处，改它会自我引用
  .filter((f) => !f.endsWith('design-tokens.css'))

let fileChanged = 0, declChanged = 0
const perFile = [], samples = []

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const newLines = lines.slice()
  let n = 0
  // 标记注释块内的行：CSS 注释可跨行，块内任何行都不该改
  // （含 /* */ 同行、以及 /* ... */ 跨行的中间行）
  let inComment = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // 更新注释块状态
    let probe = line
    while (true) {
      if (inComment) {
        const end = probe.indexOf('*/')
        if (end === -1) { probe = ''; break }
        inComment = false
        probe = probe.slice(end + 2)
      } else {
        const start = probe.indexOf('/*')
        if (start === -1) { probe = ''; break }
        inComment = true
        probe = probe.slice(start + 2)
      }
    }
    const inCommentNow = /^\s*(\/\*|\*)/.test(line) || inComment ||
      // 「…font-size:16px。…」这类在块内且本行开启了注释
      (line.includes('/*') && !line.includes('*/'))
    if (inCommentNow) continue
    if (!/px/.test(line)) continue
    const res = rewriteLine(line)
    if (res === null) continue
    newLines[i] = res
    n++
    if (samples.length < 20) {
      samples.push({
        file: path.relative(SRC, file).replace(/\\/g, '/'),
        line: i + 1, before: line.trim().slice(0, 90), after: res.trim().slice(0, 90),
      })
    }
  }
  if (!n) continue
  fileChanged++; declChanged += n
  perFile.push({ file: path.relative(SRC, file).replace(/\\/g, '/'), edits: n })
  if (!DRY) fs.writeFileSync(file, newLines.join('\n'), 'utf8')
}

perFile.sort((a, b) => b.edits - a.edits)
console.log(DRY ? '==== 干跑（未落盘） ====' : '==== CSS 令牌化完成 ====')
console.log(`扫描文件: ${files.length}`)
console.log(`改写文件: ${fileChanged}`)
console.log(`改写声明: ${declChanged}`)
console.log('\n---- 按文件 ----')
perFile.forEach((f) => console.log(`${String(f.edits).padStart(5)}  ${f.file}`))
console.log('\n---- 样例 ----')
samples.slice(0, 12).forEach((s) => {
  console.log(`${s.file}:${s.line}`)
  console.log(`  前: ${s.before}`)
  console.log(`  后: ${s.after}`)
})

fs.writeFileSync('E:/Heartflow/heartflow/audit/css-token-summary.json',
  JSON.stringify({ dry: DRY, fileChanged, declChanged, perFile, samples }, null, 2), 'utf8')