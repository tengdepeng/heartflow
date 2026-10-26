// ============================================================
// z-index 层级令牌化
// ------------------------------------------------------------
// 现状：748 处 z-index / 32 个唯一值 ⇒ 层级体系失控，
//       同一语义（遮罩）散落在 1~10000 十个层级。
//
// 治理原则（安全优先）：
//   ① **保序**：映射后任意两元素的相对前后关系不变（analyze-zindex.cjs 已校验）
//   ② **不提升**：不把低语义带的值提到高带 —— 会造成遮挡回归
//   ③ **同类归并**：仅当同语义带内的值差异属于「数值巧合」时才归并
//   ④ 遮罩类因跨度过大（1→10000）**保留原值**，只做「同值归并」不动语义
//
// 用法：node rewrite-zindex-tokens.cjs [--dry]
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')

/** 层级档位定义（与 modules/design-tokens/schema.ts 保持一致） */
const TIERS = [
  { key: 'base',    varName: '--hf-z-base',    def: 0 },
  { key: 'raised',  varName: '--hf-z-raised',  def: 1 },
  { key: 'local',   varName: '--hf-z-local',   def: 10 },
  { key: 'panel',   varName: '--hf-z-panel',   def: 100 },
  { key: 'dialog',  varName: '--hf-z-dialog',  def: 1000 },
  { key: 'overlay', varName: '--hf-z-overlay', def: 2000 },
  { key: 'toast',   varName: '--hf-z-toast',   def: 10000 },
]

/**
 * 值 → 档位 映射。
 * ⚠️ 关键：带边界必须**保序**且不跨越语义带。
 *    - z<=0   → base    （-1 的伪元素在内容之下）
 *    - z==1   → raised  （卡片内浮起/装饰，绝大多数）
 *    - 2..99  → local   （局部叠层、粘性条）
 *    - 100..999 → panel （面板/抽屉/遮罩）
 *    - 1000..1999 → dialog（弹层）
 *    - 2000..9999 → overlay（全屏浮层）
 *    - >=10000 → toast （通知/强制）
 */
function tierOf(v) {
  if (v <= 0) return 'base'
  if (v === 1) return 'raised'
  if (v < 100) return 'local'
  if (v < 1000) return 'panel'
  if (v < 2000) return 'dialog'
  if (v < 10000) return 'overlay'
  return 'toast'
}

/** 明确**不归并**的值（保序风险 / 语义特殊），保持原样 */
const KEEP_AS_IS = new Set([
  10001, // RouteProgress：比 ForgettingRitual(10000) 高 1，两者相邻须保持相对差
])

/**
 * 同档内多值的**微调保留**：
 * 归并到同一档会把原本有先后关系的元素变成同层（如 ClosetRoom 的 z:2/3/10/20/30
 * 全归 local(10)，"记忆点在标题之上"的层级关系会丢失）。
 *
 * 解法：用 calc(档位基准 + 偏移) 表达微调 —— 基准仍受令牌统一控制，
 * 偏移量保留原有的层内次序。
 *
 * ⚠️ 偏移上限：偏移越大，越可能与相邻档位混淆。这里放宽到 900，
 *    因为「模态遮罩 200 + 内容 210」这类成对模式本属 dialog 语义带，
 *    归到 dialog(1000) 后偏移 -800/-790 是安全的（仍远高于 panel 档）。
 */
function withOffset(tierVar, tierDefault, v) {
  const off = v - tierDefault
  if (off === 0) return `var(${tierVar})`
  const sign = off > 0 ? '+' : '-'
  const abs = Math.abs(off)
  if (abs > 900) return null // 交由调用方保持原样
  return `calc(var(${tierVar}) ${sign} ${abs})`
}

function walk(d, o = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue
      walk(p, o)
    } else if (e.name.endsWith('.vue') || e.name.endsWith('.css')) o.push(p)
  }
  return o
}

const files = walk(SRC)

// ---- 预扫描：统计每个「文件 + 档位」内的值集合，判断是否需要偏移保留 ----
const perFileTierVals = {}
for (const file of files) {
  const rel = path.relative(SRC, file).replace(/\\/g, '/')
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = /z-index\s*:\s*(-?\d+)/.exec(lines[i])
    if (!m) continue
    const v = parseInt(m[1])
    if (KEEP_AS_IS.has(v)) continue
    const tier = tierOf(v)
    ;((perFileTierVals[rel] ||= {})[tier] ||= new Set()).add(v)
  }
}

let fileChanged = 0, declChanged = 0, kept = 0
const perFile = [], samples = []
const valueMap = {}

for (const file of files) {
  const rel = path.relative(SRC, file).replace(/\\/g, '/')
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  const newLines = lines.slice()
  let n = 0
  for (let i = 0; i < lines.length; i++) {
    const m = /z-index\s*:\s*(-?\d+)\s*(;?)/.exec(lines[i])
    if (!m) continue
    const v = parseInt(m[1])
    if (KEEP_AS_IS.has(v)) { kept++; continue }
    const tier = tierOf(v)
    const t = TIERS.find((x) => x.key === tier)

    // 同档内是否还有其它值？⇒ 需用 calc 偏移保留层内次序
    const siblings = (perFileTierVals[rel]?.[tier] || new Set([v]))
    const needOffset = siblings.size > 1
    // ⚠️ 关键：只有「值恰等于档位默认」才能用纯 var()。
    //    否则必须用 calc(档位 ± 偏移) 表达，否则数值会被悄悄改成档位默认
    //    （如 z:1100 落进 dialog 档后写成 var(--hf-z-dialog) 就变成了 1000）。
    const expr = (v === t.def)
      ? `var(${t.varName})`
      : withOffset(t.varName, t.def, v)
    if (expr === null) {
      // 偏移过大 ⇒ 该值本就跨语义带，保守保持原样
      kept++
      valueMap[v] = t.varName + ' (偏移过大，保持原值)'
      continue
    }
    newLines[i] = lines[i].replace(/z-index\s*:\s*-?\d+/, `z-index: ${expr}`)
    n++
    valueMap[v] = expr
    if (samples.length < 20) {
      let sel = i, g = 0
      while (sel > 0 && !lines[sel].includes('{') && g++ < 6) sel--
      samples.push({ file: rel, line: i + 1, from: v, to: expr, sel: (lines[sel] || '').trim().slice(0, 46) })
    }
  }
  if (!n) continue
  fileChanged++; declChanged += n
  perFile.push({ file: rel, edits: n })
  if (!DRY) fs.writeFileSync(file, newLines.join('\n'), 'utf8')
}

perFile.sort((a, b) => b.edits - a.edits)
console.log(DRY ? '==== 干跑（未落盘） ====' : '==== z-index 令牌化完成 ====')
console.log(`扫描文件: ${files.length}`)
console.log(`改写文件: ${fileChanged}`)
console.log(`改写声明: ${declChanged}`)
console.log(`刻意保留: ${kept} 处（10001，与 10000 保持相对差）`)
console.log('\n---- 值 → 令牌 对照 ----')
Object.entries(valueMap).sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
  .forEach(([v, t]) => console.log(`  z:${String(v).padStart(5)}  →  ${t}`))
console.log('\n---- 改动最多的文件（前 12）----')
perFile.slice(0, 12).forEach((f) => console.log(`${String(f.edits).padStart(4)}  ${f.file}`))
console.log('\n---- 样例 ----')
samples.slice(0, 10).forEach((s) => {
  console.log(`${s.file}:${s.line}  z:${s.from} → ${s.to}`)
  console.log(`   ${s.sel}`)
})

fs.writeFileSync('E:/Heartflow/heartflow/audit/zindex-rewrite-summary.json',
  JSON.stringify({ dry: DRY, fileChanged, declChanged, valueMap, perFile, samples }, null, 2), 'utf8')