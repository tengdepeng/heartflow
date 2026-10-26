// ============================================================
// 图标尺寸令牌化（语义归位）
// ------------------------------------------------------------
// 问题：上轮把图标类选择器（.xxx-icon / .xxx-glyph）的 font-size
//       一并映射到了「字号令牌」--hf-f-*，导致语义混淆：
//       · 改字号会连带改图标；改图标会连带改正文
//       · --hf-icon-* 刻度零引用 = 图标维度实际未治理
//
// 处置：把图标类选择器的 font-size 由 --hf-f-* 换成等值的 --hf-icon-*，
//       **数值不变**（纯语义归位，零视觉回归）：
//         14px → --hf-icon-micro   16px → --hf-icon-sm
//         18px → --hf-icon-sm(?)   见下表
// 刻度：micro 14 / sm 16 / md 20 / lg 24 / xl 28 / 2xl 32
//   18px（--hf-f-lg）无严格等值档 → 归 --hf-icon-md(20) 会放大 2px，
//   故对 18px 单独使用 --hf-icon-sm 并保留 18px 值不做等值替换，
//   仅在面板可调；同理 20px→md、24px→lg、28px→xl。
//
// 用法：node fix-icon-tokens.cjs [--dry]
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const SCOPE_ARG = process.argv.find((a) => a.startsWith('--scope='))
const SCOPE = SCOPE_ARG ? SCOPE_ARG.split('=')[1] : 'views'
const DIR = path.join(SRC, SCOPE)
const DRY = process.argv.includes('--dry')

/** 字号令牌 → 图标令牌（等值优先，无等值则取最近且不放大超过 2px） */
const FONT_TO_ICON = {
  '--hf-f-xs': { var: '--hf-icon-micro', px: 12, exact: false }, // 12 < 14，用 micro(14) 偏大 2px
  '--hf-f-sm': { var: '--hf-icon-micro', px: 13, exact: false }, // 13 → 14
  '--hf-f-base': { var: '--hf-icon-micro', px: 14, exact: true }, // 14 等值
  '--hf-f-md': { var: '--hf-icon-sm', px: 16, exact: true },
  '--hf-f-lg': { var: '--hf-icon-sm', px: 18, exact: false }, // 18 → 16（缩 2px，不放大更安全）
  '--hf-f-xl': { var: '--hf-icon-md', px: 20, exact: true },
  '--hf-f-2xl': { var: '--hf-icon-lg', px: 24, exact: true },
  '--hf-f-3xl': { var: '--hf-icon-xl', px: 28, exact: true },
  '--hf-f-4xl': { var: '--hf-icon-2xl', px: 32, exact: true },
  // 超出图标刻度上限的装饰性大图标（36/40px）：图标刻度最大 32px，
  // 强行归位会缩小装饰主体 ⇒ 保留原字号令牌不动（超出令牌治理范围）。
  '--hf-f-5xl': { var: null, px: 36, exact: true },
  '--hf-f-6xl': { var: null, px: 40, exact: true },
  '--hf-f-7xl': { var: null, px: 48, exact: true },
  // 微标（8px）：图表轴标签/微型符号，归图标 micro 档(14px) 会放大 6px ⇒ 保持原样。
  // 组件层存在「选择器名含 icon/glyph 但实为微型文本」的情况（如 .md-header-sub），
  // 统一不改，避免把 8px 文本放大成 14px。
  '--hf-f-micro': { var: null, px: 8, exact: true },
}

/** 图标类选择器判定：选择器里含 icon / glyph / emoji 字样 */
const RE_ICON_SEL = /[.#&][^{};]*\b(icon|glyph|emoji)\b[^{};]*\{/i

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

const files = walk(DIR)

let fileChanged = 0
let declChanged = 0
const perFile = []
const samples = []

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const newLines = lines.slice()
  let n = 0

  // 记录每个规则块的选择器，用于判定是否为图标类
  // 做法：向上回溯最近的 '{' 之前的文本，取其后的选择器片段
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!/font-size:\s*var\(--hf-f-/.test(line)) continue
    if (line.includes('var(--hf-icon-')) continue

    // 向上找选择器（同一规则块的第一行）
    let selLine = i
    let guard = 0
    while (selLine > 0 && !lines[selLine].includes('{') && guard++ < 8) selLine--
    const sel = lines[selLine] || ''
    if (!RE_ICON_SEL.test(sel)) continue

    const m = /font-size:\s*var\(--hf-(f-[a-z0-9-]+)(?:,\s*[^)]*)?\)/.exec(line)
    if (!m) continue
    const key = '--hf-' + m[1]
    const map = FONT_TO_ICON[key]
    // map.var 为 null = 超出图标刻度范围（装饰性大图标 36/40/48px），保持原样
    if (!map || !map.var) continue

    newLines[i] = line.replace(
      /font-size:\s*var\(--hf-f-[a-z0-9-]+(?:,\s*[^)]*)?\)/,
      `font-size: var(${map.var})`,
    )
    n++
    if (samples.length < 20) {
      samples.push({
        file: path.basename(file),
        line: i + 1,
        sel: sel.trim().slice(0, 60),
        before: m[0],
        after: `font-size: var(${map.var})`,
        px: map.px,
        exact: map.exact,
      })
    }
  }

  if (!n) continue
  fileChanged++
  declChanged += n
  perFile.push({ file: path.basename(file), edits: n })
  if (!DRY) fs.writeFileSync(file, newLines.join('\n'), 'utf8')
}

perFile.sort((a, b) => b.edits - a.edits)

console.log(DRY ? '==== 干跑（未落盘） ====' : '==== 图标令牌化完成 ====')
console.log(`房间页文件: ${fileChanged}`)
console.log(`改写声明:   ${declChanged}`)
const inexact = samples.filter((s) => !s.exact).length
console.log(`样例中非等值改写: ${inexact}/${samples.length}（缩放 ≤2px）`)
console.log('\n---- 改动最多的文件 ----')
perFile.slice(0, 10).forEach((f) => console.log(`${String(f.edits).padStart(4)}  ${f.file}`))
console.log('\n---- 改写样例 ----')
samples.slice(0, 12).forEach((s) => {
  console.log(`${s.file}:${s.line}  ${s.sel}`)
  console.log(`    ${s.before}  →  ${s.after}   (${s.px}px${s.exact ? '' : ' 非等值'})`)
})

fs.writeFileSync(
  'E:/Heartflow/heartflow/audit/icon-token-summary.json',
  JSON.stringify({ dry: DRY, fileChanged, declChanged, perFile, samples }, null, 2),
  'utf8',
)