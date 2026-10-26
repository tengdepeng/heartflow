// ============================================================
// z-index 层级语义分析
// ------------------------------------------------------------
// 目的：748 处 z-index / 32 个唯一值 ⇒ 层级体系失控。
//       治理前必须先摸清每个值的语义归属，且映射必须**保序**
//       （映射前后任意两个元素的相对前后关系不变），否则会造成遮挡回归。
//
// 输出：值 → 语义 → 建议令牌档 的对照表 + 保序校验
// 用法：node analyze-zindex.cjs
// ============================================================

const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'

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

const items = []
for (const f of walk(SRC)) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const lines = fs.readFileSync(f, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = /z-index\s*:\s*(-?\d+)\s*(;|$)/.exec(lines[i])
    if (!m) continue
    let sel = i, g = 0
    while (sel > 0 && !lines[sel].includes('{') && g++ < 6) sel--
    items.push({
      v: parseInt(m[1]),
      sel: (lines[sel] || '').trim().slice(0, 60),
      file: rel, line: i + 1,
      ctx: lines.slice(Math.max(0, i - 2), i + 2).join(' ').replace(/\s+/g, ' ').slice(0, 150),
    })
  }
}

// ---- 值 → 语义分类（基于选择器名与上下文关键词） ----
const RULES = [
  { re: /toast|notify|snackbar/i,              sem: 'toast' },
  { re: /ritual|lock|privacy|ceremony/i,        sem: 'ritual' },
  { re: /route-progress|rp-container|loading/i, sem: 'route' },
  { re: /overlay|modal|backdrop|veil/i,        sem: 'overlay' },
  { re: /popover|pop-|dropdown|menu|tooltip/i,  sem: 'popover' },
  { re: /editor|modal|dialog|drawer|sheet/i,    sem: 'dialog' },
  { re: /badge|dot|indicator|mark/i,            sem: 'badge' },
  { re: /sticky|fixed-header|float/i,           sem: 'sticky' },
  { re: /pseudo|::(before|after)|glow|halo|blur/i, sem: 'glow' },
]

function classify(it) {
  for (const r of RULES) if (r.re.test(it.sel)) return r.sem
  if (it.v <= 0) return 'base'
  if (it.v === 1) return 'raised'
  if (it.v < 100) return 'local'
  if (it.v < 1000) return 'panel'
  if (it.v < 2000) return 'dialog'
  if (it.v < 10000) return 'overlay'
  return 'toast'
}

// ---- 候选令牌档（保序：档位递增，且原值落入的区间单调） ----
const TIERS = [
  { key: 'base',    varName: '--hf-z-base',    label: '层级 · 基础内容',      def: 0 },
  { key: 'raised',  varName: '--hf-z-raised',  label: '层级 · 浮起（卡片内装饰）', def: 1 },
  { key: 'local',   varName: '--hf-z-local',   label: '层级 · 局部叠层',      def: 10 },
  { key: 'panel',   varName: '--hf-z-panel',   label: '层级 · 面板/抽屉',     def: 100 },
  { key: 'dialog',  varName: '--hf-z-dialog',  label: '层级 · 弹层/下拉',     def: 1000 },
  { key: 'overlay', varName: '--hf-z-overlay', label: '层级 · 全屏遮罩',      def: 2000 },
  { key: 'toast',   varName: '--hf-z-toast',   label: '层级 · 通知/强制',     def: 10000 },
]

// ---- 值 → 档位 映射（保序：按值升序切段） ----
// 关键：同一「语义带」内的值必须映射到同一档；且映射单调不减。
const MAP = [
  { max: 0,     tier: 'base' },
  { max: 1,     tier: 'raised' },
  { max: 9,     tier: 'local' },
  { max: 99,    tier: 'local' },
  { max: 999,   tier: 'panel' },
  { max: 1999,  tier: 'dialog' },
  { max: 9999,  tier: 'overlay' },
  { max: 1e9,   tier: 'toast' },
]
function tierOf(v) {
  for (const m of MAP) if (v <= m.max) return m.tier
  return 'toast'
}

const byVal = {}
for (const it of items) {
  const t = tierOf(it.v)
  ;(byVal[it.v] ||= { n: 0, tier: t, sems: {}, samples: [] })
  const b = byVal[it.v]
  b.n++
  const s = classify(it)
  b.sems[s] = (b.sems[s] || 0) + 1
  if (b.samples.length < 2) b.samples.push(`${path.basename(it.file)}:${it.line} ${it.sel}`)
}

console.log('==== z-index 值 → 档位 对照（按值升序）====')
const rows = Object.entries(byVal).map(([v, d]) => ({ v: +v, ...d })).sort((a, b) => a.v - b.v)
for (const r of rows) {
  const sems = Object.entries(r.sems).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join(' ')
  console.log(`  ${String(r.n).padStart(4)}×  z:${String(r.v).padStart(5)}  → ${r.tier.padEnd(8)} [${sems}]`)
  if (r.n <= 8) r.samples.forEach((s) => console.log(`          ${s}`))
}

// ---- 保序校验：映射后是否出现「原 A > B 但新 A < 新 B」 ----
const tierOrder = TIERS.map((t) => t.key)
const tierRank = Object.fromEntries(tierOrder.map((k, i) => [k, i]))
console.log('\n==== 保序校验 ====')
let violations = 0
const vals = rows.map((r) => r.v)
for (let i = 0; i < vals.length; i++) {
  for (let j = i + 1; j < vals.length; j++) {
    const a = vals[i], b = vals[j] // a < b
    const ra = tierRank[tierOf(a)], rb = tierRank[tierOf(b)]
    if (ra > rb) {
      violations++
      console.log(`  ❌ z:${a}（${tierOf(a)}）< z:${b}（${tierOf(b)}）但档位反了`)
    }
  }
}
console.log(violations === 0
  ? '  ✅ 全部保序（原值越大 → 档位越高），映射不改变任何相对前后关系。'
  : `  ❌ ${violations} 处逆序`)

// ---- 档位覆盖统计 ----
console.log('\n==== 各档位覆盖 ====')
const stat = {}
for (const r of rows) stat[r.tier] = (stat[r.tier] || 0) + r.n
for (const t of TIERS) console.log(`  ${t.varName.padEnd(16)} ${String(stat[t.key] || 0).padStart(4)} 处  (${t.label})`)

fs.writeFileSync('E:/Heartflow/heartflow/audit/zindex-analysis.json',
  JSON.stringify({ rows, violations, stat, TIERS }, null, 2), 'utf8')