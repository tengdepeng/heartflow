#!/usr/bin/env node
/**
 * 第十二波 · RGBA 基色令牌化
 *
 * 做什么：把「基色通道与既有 -rgb 令牌完全同值」的硬编码 rgba
 *         rgba(232,224,216, 0.55)  →  rgba(var(--text-primary-rgb), 0.55)
 *
 * 为什么：第十波只收敛了「完全同值」的实色；带 alpha 的变体被漏掉了 ——
 *   而它们恰恰是最高频的写法（rgba(232,224,216,0.55) 一处就 359 次）。
 *   这些是「硬编码的令牌引用」：用户改 --text-primary 后，其半透明变体不跟随
 *   ⇒ 静默缺陷。改为 rgba(var(--x-rgb), α) 后，基色跟随令牌、alpha 由使用处决定
 *   ⇒ 基色维与叠加强度维解耦（第十一波「alpha 维缺失」的深化）。
 *
 * 值守恒：通道值逐字取自令牌定义，alpha 字面量原样保留 ⇒ 计算值逐字相等。
 *
 * ⚠️ 关键安全约束（逐条来自前十波教训）：
 *   1. 只收 :root 深底段定义的 -rgb 值。浅底段重定义的同名令牌一律排除 ——
 *      浅底作用域内替换会取浅底值 ⇒ 视觉变化（第十波教训）。
 *      （实测：浅底段只重定义了 --text-medium-rgb: 31,27,22 ⇒ 本波排除它。）
 *   2. 通道值与「用户数据色」(stores/ 标签/关系人配色) 若有交集则拒用 ——
 *      改成令牌会锁死用户自定义（宪法第二条）。实测无交集。
 *   3. var(--x, <fallback>) 内的颜色**可以**替换（替换后是新令牌，非自引用），
 *      但必须检测自引用：若最近的未闭合 var( 的首参名 === 引入令牌名 ⇒ 跳过
 *      （否则 var(--x, var(--x)) 循环引用 ⇒ 计算值失效 ⇒ 样式丢失）。
 *   4. box-shadow / drop-shadow 声明内的颜色不替换（归投影刻度，第十一波约定）。
 *   5. 绝不改 design-tokens.css（令牌源，防递归）、?? 未跟踪、他人并发 M/A。
 *   6. 行级处理 + CRLF 保持（块内偏移拼装曾写坏 89 文件）。
 *
 * 用法：node audit/rewrite-rgba-base-tokens.cjs [--dry] [--file=xxx.vue] [--verbose]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const TOKENS_CSS = path.join(SRC, 'assets', 'design-tokens.css')
const DRY = process.argv.includes('--dry')
/** 幂等自检用：不排除工作区已改文件（正常改写时必须排除他人并发，故默认关闭） */
const INCLUDE_DIRTY = process.argv.includes('--include-dirty')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

/**
 * 解析 design-tokens.css 的 --*-rgb 通道令牌。
 * ⚠️ 作用域按「开块选择器行」解析（不能关键词匹配：L29 注释里就写了 [data-bg="light"]）。
 */
function buildRgbTokens() {
  const lines = fs.readFileSync(TOKENS_CSS, 'utf8').split(/\r?\n/)
  const root = []   // [name, [r,g,b]]  深底段
  const light = new Set()  // 浅底段重定义的名字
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
    const m = line.match(/(--[a-zA-Z0-9_-]+-rgb)\s*:\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*;/)
    if (!m) continue
    const triple = [+m[2], +m[3], +m[4]]
    if (scope === 'root') root.push([m[1], triple])
    else if (scope === 'light') light.add(m[1])
  }
  // 值 → 令牌（按文件顺序取首个命中；排除浅底段重定义者）
  const map = new Map()
  const excluded = []
  for (const [name, triple] of root) {
    if (light.has(name)) { excluded.push(name); continue }
    const key = triple.join(',')
    if (!map.has(key)) map.set(key, { token: name, triple })
  }
  return { map, excluded, rootCount: root.length }
}

/** 用户数据色通道值（stores/*.ts，排除 style.ts）：即便同值也绝不令牌化 */
function userDataTriples() {
  const dir = path.join(SRC, 'stores')
  const out = new Set()
  if (!fs.existsSync(dir)) return out
  for (const fn of fs.readdirSync(dir)) {
    if (!fn.endsWith('.ts') || fn === 'style.ts') continue
    // ⚠️ 测试夹具色不是用户数据（第十九波：与 rewrite-color-tokens.cjs 同型修复，
    //    .test.ts 曾令 DENY 多 7 色，--success 的 #34d399 仅存于夹具 ⇒ 过度屏蔽）
    if (/\.(test|spec)\.ts$/.test(fn)) continue
    const t = fs.readFileSync(path.join(dir, fn), 'utf8')
    for (const m of t.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
      const h = m[1].toLowerCase()
      out.add([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)].join(','))
    }
  }
  return out
}

const { map: RGB_MAP, excluded, rootCount } = buildRgbTokens()
const DENY = userDataTriples()
// 交叉校验：令牌通道值若命中用户数据色 ⇒ 该令牌不可用于改写
const BLOCKED = new Set()
for (const [k, v] of RGB_MAP) if (DENY.has(k)) BLOCKED.add(v.token)

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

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
  } catch { /* git 不可用退化为不排除 */ }
  return out
}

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


// rgba() 基色 + alpha；alpha 原样保留（支持 .55 / 0.55 / 55%）
const RGBA_RE = /rgba\(\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9.]+%?)\s*\)/g

/**
 * 返回包裹该匹配点的「最近未闭合 var(」的首参名；不在 fallback 内则返回 null。
 * ⚠️ 只需判断自引用：首参名 === 拟引入的令牌名 ⇒ 跳过（避免 var(--x, var(--x))）。
 */
function enclosingVarName(head) {
  let depth = 0
  for (let i = head.length - 1; i >= 0; i--) {
    const c = head[i]
    if (c === ')') depth++
    else if (c === '(') {
      if (depth > 0) { depth--; continue }
      if (head.slice(Math.max(0, i - 3), i) === 'var') {
        const m = head.slice(i + 1).match(/^\s*(--[A-Za-z0-9_-]+)/)
        return m ? m[1] : ''
      }
    }
  }
  return null
}

// 计数器置于模块级：被测函数（mapLine）也依赖它们，放到 return 之后会 TDZ
const perPair = new Map()
let skippedSelfRef = 0
let skippedData = 0
let total = 0
const changed = []

// 探针 require 时：只导出函数与映射，不跑全树（顶层 return 在 CJS 中合法）
if (require.main !== module) {
  module.exports = { RGB_MAP, BLOCKED, DENY, excluded, rootCount, enclosingVarName, mapLine, RGBA_RE, files }
  return
}

function mapLine(line) {
  let hits = 0
  // ⚠️ 投影声明内的颜色不替换（归投影刻度，第十一波约定）
  if (/\bbox-shadow\s*:/.test(line) || /drop-shadow\s*\(/.test(line)) return { line, hits }
  const out = line.replace(RGBA_RE, (m, r, g, b, a, off, whole) => {
    const key = [+r, +g, +b].join(',')
    const hit = RGB_MAP.get(key)
    if (!hit) return m
    if (BLOCKED.has(hit.token)) { skippedData++; return m }
    // ⚠️ 自引用检测：var(--text-primary-rgb, rgba(232,224,216,.5)) 若替换为
    //    var(--text-primary-rgb, rgba(var(--text-primary-rgb), .5)) ⇒ 循环引用
    const owner = enclosingVarName(whole.slice(0, off))
    if (owner === hit.token) { skippedSelfRef++; return m }
    hits++
    const k = hit.token + '|' + a
    perPair.set(k, (perPair.get(k) || 0) + 1)
    return 'rgba(var(' + hit.token + '), ' + a + ')'
  })
  return { line: out, hits }
}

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
    const r = mapLine(line)
    if (r.hits > 0) { lines[i] = r.line; fileHits += r.hits }
  }
  if (fileHits > 0) {
    total += fileHits
    changed.push([rel, fileHits])
    if (!DRY) fs.writeFileSync(f, lines.join(hasCRLF ? '\r\n' : '\n'), 'utf8')
  }
}

console.log(`${DRY ? '[dry] ' : ''}第十二波 RGBA 基色令牌化：${changed.length} 文件 / ${total} 处`)
console.log(`  可用 -rgb 令牌 ${RGB_MAP.size} 个（:root 段共 ${rootCount} 个；浅底段重定义已排除：${excluded.join(', ') || '无'}）`)
console.log(`  用户数据色通道 ${DENY.size} 个（交叉冲突：${[...BLOCKED].join(', ') || '无'}）`)
console.log(`  跳过自引用 ${skippedSelfRef} 处 / 跳过数据色 ${skippedData} 处`)
if (VERBOSE || DRY) {
  console.log('  ---- 按 (令牌, alpha) ----')
  for (const [k, n] of [...perPair.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    const [tok, a] = k.split('|')
    console.log(`    ${String(n).padStart(4)}  rgba(var(${tok}), ${a})`)
  }
  console.log('  ---- 按文件（前 20）----')
  for (const [rel, n] of changed.sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`    ${String(n).padStart(3)}  ${rel}`)
}
