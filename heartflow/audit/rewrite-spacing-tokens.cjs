#!/usr/bin/env node
/**
 * 第二十波 · 间距令牌化（left/right/top/bottom/inset/margin/padding/gap）
 *
 * 做什么：把「属性值 == :root 段 --hf-s-* 定义值」的裸尺寸换为 var(--hf-s-*)：
 *           top: 8px;    ->  top: var(--hf-s-sm);
 *           padding: 0 8px; -> padding: 0 var(--hf-s-sm);   （复合值逐 token）
 *
 * 为什么：design-tokens.css 注释明示「这套刻度是设计管理模块的权威尺寸源」。
 *   而 margin/padding/gap 早已 100% 走令牌（全站 20833 处），
 *   定位偏移（top/left/right/bottom/inset）却仍有裸值 —— 与相邻同类声明不一致。
 *   已实证存在 8 处「偏移用 var(--hf-s-*)」先例（PhotoDiary* 系列）⇒ 项目惯例容许。
 *
 * ⚠️ 安全前提（本波逐条实证，与第十七波同一纪律）：
 *   1. 令牌动态性核查：--hf-s-* 未被任何运行时机制改写 ——
 *      deriveVars（风格包内联）无、LIGHT_FLIP 无、setProperty 无、
 *      density 走的是 `root.style.zoom` 整窗缩放而非改间距令牌（style.ts:208 实证）。
 *      ⇒ 映射在当前**值守恒**（计算值逐字相等）。
 *   2. 令牌语义意向：注释写明这套刻度供「用户在设计管理面板改 → 全站跟随」。
 *      即映射后这些偏移将跟随未来的用户间距设置 —— **这是令牌化的意图而非缺陷**，
 *      与既有 20833 处间距令牌用法同质（故接受，不视为值不守恒）。
 *   3. width / height **不予收敛**：虽存在同值 --hf-icon-*，但 `width: 24px` 未必是
 *      图标（可能是按钮/分隔线/边框）⇒ 语义不可机械判定，归设计决策。
 *   4. 圆角 --hf-r-* 与字号 --hf-f-* 实测 0 处同值可映射（代码圆角全用 50% 语义圆、
 *      字号全用 rem 小数而令牌族为 px）⇒ 本波不涉及。
 *
 * ⚠️ 工程约束（沿用第十二波脚本架构）：
 *   · 只收 :root 段；浅底段重定义的同名令牌排除（防止浅底取异值）
 *   · 含 var( / calc( / ) 的声明跳过（自引用 + 函数值防护）
 *   · 负值跳过；0 与 auto 天然不在值槽
 *   · 不改 design-tokens.css、不改 ?? 未跟踪与他人并发文件（实时 git status）
 *   · 仅处理 .vue 的 <style> 块与 .css 全文件；行级处理并保证 CRLF 不翻转
 *
 * 用法：node audit/rewrite-spacing-tokens.cjs [--dry] [--file=xxx.vue] [--verbose]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const TOKENS_CSS = path.join(SRC, 'assets', 'design-tokens.css')
const DRY = process.argv.includes('--dry')
const INCLUDE_DIRTY = process.argv.includes('--include-dirty')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

/** 解析 :root 段的 --hf-s-* 间距令牌（作用域按开块选择器行判定，忌关键词匹配） */
function buildSpacingTokens() {
  const lines = fs.readFileSync(TOKENS_CSS, 'utf8').split(/\r?\n/)
  const root = []
  const light = new Set()
  let scope = 'other'
  for (const line of lines) {
    const t = line.trim()
    if (t.startsWith('/*') || t.startsWith('*')) continue
    const sel = line.match(/^([^{}]+?)\s*\{/)
    if (sel) {
      const s = sel[1].trim()
      if (/\[data-bg\s*=\s*["']?light/i.test(s)) scope = 'light'
      else if (/^:root\b/.test(s)) scope = 'root'
      else scope = 'other'
      continue
    }
    const m = line.match(/(--hf-s-[a-z0-9]+)\s*:\s*(-?[0-9.]+(?:px|rem|em)?)\s*;/)
    if (!m) continue
    if (scope === 'root') root.push([m[1], m[2]])
    else if (scope === 'light') light.add(m[1])
  }
  const map = new Map()
  const excluded = []
  for (const [name, val] of root) {
    if (light.has(name)) { excluded.push(name); continue }
    if (!map.has(val)) map.set(val, name)   // 同值取文件序首个（--hf-s-* 内无同值，仅为稳健）
  }
  return { map, excluded, rootCount: root.length }
}

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** 实时推导他人并发集（第十六波教训：拒硬编码快照，会腐烂） */
function statusSet(kind) {
  const out = new Set()
  try {
    const raw = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    for (const line of raw.split('\n')) {
      if (line.length < 4) continue
      const code = line.slice(0, 2)
      const p = line.slice(3).trim().replace(/^"|"$/g, '')
      if (kind === 'untracked' && code === '??') out.add(p)
      else if (kind === 'modified' && code !== '??' && code.trim() !== '') out.add(p)
    }
  } catch { /* git 不可用时退化为不排除 */ }
  return out
}

const { map: SPACING, excluded, rootCount } = buildSpacingTokens()
const untracked = statusSet('untracked')
const modified = statusSet('modified')

let files = walk(SRC, [])
if (ONLY) files = files.filter((f) => f.replace(/\\/g, '/').endsWith(ONLY))
files = files.filter((f) => {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  if (rel === 'assets/design-tokens.css') return false
  const relRepo = 'heartflow/project/frontend/src/' + rel
  if (INCLUDE_DIRTY) return true
  if (untracked.has(relRepo)) return false
  if (modified.has(relRepo)) return false
  return true
})

/**
 * 白名单属性（仅空间语义；width/height 不收 —— 见文件头第 3 条）
 * 顺序：长名在前，配合 (?<![\w-]) 前缀防护，避免 `margin-top` 被 `top` 拆开命中。
 */
const PROPS = [
  'inset', 'inset-block', 'inset-block-start', 'inset-block-end',
  'inset-inline', 'inset-inline-start', 'inset-inline-end',
  'inset-(?:top|right|bottom|left)',
  'margin-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end)', 'margin',
  'padding-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end)', 'padding',
  'row-gap', 'column-gap', 'gap',
  'top', 'right', 'bottom', 'left',
].join('|')
const DECL_RE = new RegExp('(?<![\\w-])(' + PROPS + ')\\s*:\\s*([^;{}]+)', 'g')

let skippedVar = 0
let skippedFn = 0
const perTok = new Map()
/** 令牌名 -> 定义值（自校验用：把改后行的 var() 还原回字面量，必须与改前行恒等） */
const NAME2VAL = new Map([...SPACING].map(([v, n]) => [n, v]))

/** 单个声明值的替换：复合值逐 token 处理；含 var()/函数/负值一律跳过 */
function mapValue(val) {
  if (/var\s*\(/.test(val)) { skippedVar++; return { v: val, n: 0 } }
  if (/[()/]/.test(val)) { skippedFn++; return { v: val, n: 0 } }   // calc() / var() / 逗号层级
  const parts = val.split(/\s+/)
  let n = 0
  const out = parts.map((p) => {
    if (p.startsWith('-')) return p                 // 负偏移：保留字面量
    const tok = SPACING.get(p)
    if (!tok) return p
    n++
    perTok.set(tok, (perTok.get(tok) || 0) + 1)
    return 'var(' + tok + ')'
  })
  return { v: out.join(' '), n }
}

function mapLine(line) {
  let hits = 0
  const out = line.replace(DECL_RE, (m, prop, val) => {
    const r = mapValue(val.trim())
    if (!r.n) return m
    hits += r.n
    return prop + ': ' + r.v
  })
  return { line: out, hits }
}

let total = 0
const changed = []
const badLines = []

for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const isVue = f.endsWith('.vue')
  const text = fs.readFileSync(f, 'utf8')
  const hasCRLF = text.includes('\r\n')
  const lines = text.split(/\r?\n/)
  let inStyle = false
  let fileHits = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*(\/\*|\*)/.test(line)) continue
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      if (!inStyle) continue
    }
    const before = line
    const r = mapLine(line)
    if (r.hits > 0) {
      // 自校验（强判据）：**两侧同时**把既有/新增的 var(--hf-s-*) 还原为定义值，
      // 再比较（只做此优化的对称处理，避免把行内原有令牌误判为差异 —— L111 实证）。
      const red = (s) => s.replace(/var\((--hf-s-[a-z0-9]+)\)/g, (mm, name) =>
        NAME2VAL.has(name) ? NAME2VAL.get(name) : mm)
      if (red(r.line).replace(/\s+/g, ' ') !== red(before).replace(/\s+/g, ' ')) {
        badLines.push(rel + ':' + (i + 1))
      }
      lines[i] = r.line
      fileHits += r.hits
    }
  }
  if (fileHits > 0) {
    total += fileHits
    changed.push([rel, fileHits])
    if (!DRY) fs.writeFileSync(f, lines.join(hasCRLF ? '\r\n' : '\n'), 'utf8')
  }
}

console.log(`${DRY ? '[dry] ' : ''}第二十波 间距令牌化：${changed.length} 文件 / ${total} 处`)
console.log(`  可用 --hf-s-* 值槽 ${SPACING.size} 个（:root 段共 ${rootCount} 个；浅底段重定义已排除：${excluded.join(', ') || '无'}）`)
console.log(`  跳过：含 var() 声明 ${skippedVar} 处 / 含括号或 calc() ${skippedFn} 处`)
if (badLines.length) console.log(`  ⚠️ 自校验不符行 ${badLines.length} 条：${badLines.slice(0, 5).join(', ')}`)
else console.log(`  自校验（除替换段外逐字一致）：OK`)
if (VERBOSE || DRY) {
  console.log('  ---- 按令牌 ----')
  for (const [k, n] of [...perTok.entries()].sort((a, b) => b[1] - a[1])) {
    const val = [...SPACING.entries()].find(([, t]) => t === k)
    console.log(`    ${String(n).padStart(4)}  ${k} (${val ? val[0] : '?'})`)
  }
  console.log('  ---- 按文件（前 20）----')
  for (const [rel, n] of changed.sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`    ${String(n).padStart(3)}  ${rel}`)
}
