// W2 第23批 · v2（修正 v1 违反「深底值守恒」的问题）
//
// v1 失误：把 rgba(255,255,255,0.9) 这类「深底本已达标(约15:1)、仅浅底失败」的白字
// 也全局换成令牌 ⇒ 深底被无谓调暗（0.9→--text-medium 0.64）。违反：只治浅底却动了深底。
// v2 修正：按 alpha 分治——
//   低 alpha (<=0.45)：深底也不达标 ⇒ 全局换令牌（深底提亮），属修复非回归。
//   高 alpha (>=0.50)：深底达标 ⇒ base 值原样保留（深底值守恒），
//                      另追加 [data-bg="light"] 覆写使其浅底翻深墨。
// 另：移除 opacity 稀释文字（改由 alpha 承载的弱化令牌表达层级）。
const fs = require('node:fs')
const FILE = process.argv[2]
let src = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n')
const before = src

// ① 低 alpha 白字 → 令牌（深底提亮 + 浅底翻深，一处解决双主题）
let nLow = 0
src = src.replace(/color:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/g, (m, x) => {
  if (parseFloat(x) <= 0.45) { nLow++; return 'color: var(--text-dim)' }
  return m
})

// ② 移除 opacity 稀释（两种形态）
let nOp = 0
src = src.replace(/opacity:\s*0\.5\d?;\s*(?=[^}]*color:\s*var\(--text-(secondary|dim|medium)\))/g, () => { nOp++; return '' })

if (src === before) { console.log('NO CHANGE'); process.exit(1) }

// ③ 追加浅底覆写块（仅浅底生效，深底逐字节不变）
const nStyle = (src.match(/<\/style>/g) || []).length
if (nStyle !== 1) { console.log(`预期 1 个 </style>，实际 ${nStyle}，中止`); process.exit(1) }
const LIGHT_BLOCK = `
/* ── W2 第23批：浅底适配（深底值守恒版） ──────────────────────────────
   下列类在深底用写死白字 rgba(255,255,255,0.5~0.9)，深底本已达标（≈5~15:1）
   ⇒ base 值原样保留，不动深底。但白色不随主题翻转 ⇒ 浅底近白字压浅卡
   （bw-title/overview-label 等实测 1.02~1.18）⇒ 此处仅 [data-bg="light"] 翻深墨。 */
[data-bg="light"] .bw-title,
[data-bg="light"] .bw-overview-label,
[data-bg="light"] .bw-summary-val,
[data-bg="light"] .bw-history-sutra,
[data-bg="light"] .bw-note-item,
[data-bg="light"] .bw-imagery-summary,
[data-bg="light"] .bw-feeling-btn:hover,
[data-bg="light"] .bw-cancel-btn:hover { color: var(--text-primary); }
`
src = src.replace(/\n<\/style>/, LIGHT_BLOCK + '</style>')
fs.writeFileSync(FILE, src)
console.log(`OK ${FILE}`)
console.log(`  低alpha白字→var(--text-dim): ${nLow} 处`)
console.log(`  移除 opacity 稀释: ${nOp} 处`)
console.log(`  追加浅底覆写: 1 块（8 个选择器，深底不动）`)
