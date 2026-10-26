#!/usr/bin/env node
/**
 * 颜色令牌化：把「与 design-tokens.css 既有令牌定义完全同值」的裸颜色字面量
 * 收敛为 var(--token) 引用（A 类）。
 *
 * 为什么只改「完全同值」的：
 *   · 同值 ⇒ 默认（深底）主题下计算值逐字一致 ⇒ 零视觉变更；
 *   · 不同值的色（装饰色 / 艺术色）无法用既有令牌表达，强行映射会改视觉。
 *
 * ⚠️ 绝不改「用户数据色」（stores/ 的标签/关系人配色池，如 #8a9a7a / #c46a5a）：
 *    那是用户可自定义的内容，改成令牌会锁死用户选择（违反宪法第二条超级自定义）。
 *    本脚本只处理 .vue/.css（.ts 不在范围），并对数据色池做显式 DENY。
 *
 * 浅底主题说明：浅底段定义的同值色（如 rgba(31,27,22,0.7) = 浅底 --text-dim）
 *   替换后，深底主题下会跟随令牌取深底值 —— 这是「修正主题不跟随」，非零变化，
 *   故单独统计并在报告中标注。
 *
 * 范围：.vue <style> 块 + .css。
 * 排除：assets/design-tokens.css（令牌源，防递归）、git 未跟踪 ??、他人并发 M/A。
 * 用法：node audit/rewrite-color-tokens.cjs [--dry] [--file=相对src路径] [--verbose]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const TOKENS_CSS = path.join(SRC, 'assets/design-tokens.css')
const DRY = process.argv.includes('--dry')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

/** 语义令牌白名单：只允许这些前缀的令牌被引用（排除 --brand-* / --amber-* 调色板定义） */
const TOKEN_ALLOW = [
  '--text-', '--bg-', '--accent', '--accent2', '--accent-blue', '--accent-cyan',
  '--accent-purple', '--success', '--success-light', '--warning', '--error', '--danger',
  '--card-bg', '--card-border', '--border-light', '--hf-text', '--hf-bg', '--hf-surface',
  '--hf-overlay-', '--hf-white',
]

/**
 * 用户数据色池（stores/ 标签/关系人配色）：即便同值也**绝不**令牌化 ——
 * 改成令牌会锁死用户可选的配色（违宪法第二条「超级自定义」）。
 *
 * ⚠️ 必须**运行时从源码推导**，不能只靠硬编码清单：
 *    第十波硬编码了 4 个，漏掉 `#f0c040` —— 它既是 `--warning` 的定义值，
 *    又出现在 `stores/advisor.ts` 的关系人配色池里；第十三波 dry 才发现
 *    （18 处），若替换就会把用户可选的关系人颜色锁死。
 */
function buildDeny() {
  const out = new Set(['#8a9a7a', '#c46a5a', '#e0a96d', '#d98c7a'])
  const dir = path.join(SRC, 'stores')
  if (!fs.existsSync(dir)) return out
  for (const fn of fs.readdirSync(dir)) {
    if (!fn.endsWith('.ts') || fn === 'style.ts') continue // style.ts = 风格包主题定义，非用户数据
    // ⚠️ 测试夹具色不是用户数据（第十九波实证：.test.ts 让 DENY 见 34 色，真实仅 27，
    //    #34d399 仅存于 advisor.test.ts 夹具 ⇒ --success 被过度屏蔽 62 处）
    if (/\.(test|spec)\.ts$/.test(fn)) continue
    const t = fs.readFileSync(path.join(dir, fn), 'utf8')
    for (const m of t.matchAll(/#[0-9a-fA-F]{6}\b/g)) out.add(m[0].toLowerCase())
  }
  return out
}
const DENY = buildDeny()

function normHex(h) {
  const s = h.toLowerCase()
  if (s.length === 4) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]
  return s
}
function normRgba(inner) {
  return 'rgba(' + inner.replace(/\s+/g, '') + ')'
}
/**
 * 数值规范化 rgba 键：解析每个分量为浮点再重组，消除「.05」vs「0.05」、
 * 「255, 255, 255」vs「255,255,255」之类书写差异导致的匹配失败。
 * ⚠️ 第十四波修复：源码常写 `rgba(255, 255, 255, .05)`（alpha 无前导零），
 *    而 design-tokens.css 写 `rgba(255, 255, 255, 0.05)`，原 normRgba 只去空格
 *    不补前导零 ⇒ 键不匹配 ⇒ 同值叠加色漏转。canon 后两侧一致。
 */
function canonRgba(inner) {
  const p = inner.split(',').map((s) => parseFloat(s.trim()))
  const a = p.length > 3 ? p[3] : 1
  return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')'
}

/**
 * 解析 design-tokens.css：值 → 令牌名（按文件顺序取首个命中白名单者）
 * 同时记录该值出自哪个主题段（root=深底 / light=浅底）——用于如实统计。
 */
function buildValueMap() {
  const src = fs.readFileSync(TOKENS_CSS, 'utf8')
  const lines = src.split(/\r?\n/)
  const map = new Map()
  const byName = new Map()
  // ⚠️ 作用域必须按「开块选择器行」解析，不能用关键词匹配：
  //    文件 L29 的注释里就出现了 [data-bg="light"] 字样，关键词匹配会误判，
  //    导致 42% 的色值被错标为「浅底同值」（实测：--accent/--warning 实际在深底段）。
  let scope = 'root' // root(深底) | light(浅底) | other
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith('/*') || trimmed.startsWith('*')) continue
    const sel = line.match(/^\s*([^{}]+?)\s*\{/)
    if (sel) {
      const s = sel[1].trim()
      if (/\[data-bg\s*=\s*["']?light/i.test(s)) scope = 'light'
      else if (/^:root\b/.test(s)) scope = 'root'
      else scope = 'other'
      continue
    }
    const m = line.match(/(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;/)
    if (!m) continue
    const name = m[1]
    if (!TOKEN_ALLOW.some((p) => name.startsWith(p))) continue
    let key
    if (m[2].startsWith('#')) key = normHex(m[2])
    else key = canonRgba(m[2].slice(m[2].indexOf('(') + 1, m[2].lastIndexOf(')')))
    if (DENY.has(key)) continue
    // ⚠️ 只收「深底段（:root）定义」的值：浅底段的值若被替换，替换后在**默认深底主题**
    //    会取深底值 → 默认主题出现视觉变化（如 0.6 → 0.03 的表面层）。
    //    为守住「值守恒 / 零视觉变更」，浅底段同值一律不替换（保留字面量）。
    if (scope === 'light') continue
    if (scope === 'root') byName.set(name, key)
    if (!map.has(key)) map.set(key, { token: name, light: false })
  }
  return { map, byName }
}

const { map: RAW_VALUE_MAP, byName: ROOT_BY_NAME } = buildValueMap()

/**
 * 运行时推导「被 stores/style.ts 翻转的令牌」⇒ 从 VALUE_MAP 剔除（字面量保留）。
 *
 * ⚠️ 第二十二波实证（回滚 7 处）：--bg-surface 的 :root 定义 rgba(255,255,255,0.03)，
 *    但 deriveVars 内联 `colors.bgSecondary`（默认包 #141218）、浅底包硬编码
 *    'rgba(255,255,255,0.5)' ⇒ 三条运行时路径**全部不守恒** ⇒ 本波误收 7 处后回滚。
 *    对齐第十九波「三查」结论：CSS 浅底段 / deriveVars / LIGHT_FLIP 任一翻转且值不同
 *    ⇒ 该令牌的 rgba 字面量永久保留。
 *
 * 判定规则（保守方向：宁可保留字面量，不可破坏守恒）：
 *   - style.ts 中该令牌的值为动态表达式（colors.xxx / ${} 模板 / 变量）⇒ 翻转
 *   - 值为字面量但与 :root 定义不同（含 :root 无定义）⇒ 翻转
 */
function buildFlippedTokens(byName) {
  const flipped = new Set()
  let src = ''
  try {
    src = fs.readFileSync('E:/Heartflow/heartflow/project/frontend/src/stores/style.ts', 'utf8')
  } catch { return flipped }
  const defRe = /'(--[a-zA-Z0-9_-]+)'\s*:\s*([^,\n]+)/g
  let m
  while ((m = defRe.exec(src))) {
    const name = m[1]
    if (!TOKEN_ALLOW.some((p) => name.startsWith(p))) continue
    const rawVal = m[2].trim().replace(/^['"`]|['"`]\s*$/g, '')
    if (/[$`]/.test(rawVal) || !/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))$/.test(rawVal)) {
      flipped.add(name) // 动态表达式 ⇒ 无法静态判定 ⇒ 保守视为翻转
      continue
    }
    const lit = rawVal.startsWith('#')
      ? normHex(rawVal)
      : canonRgba(rawVal.slice(rawVal.indexOf('(') + 1, rawVal.lastIndexOf(')')))
    if (byName.get(name) !== lit) flipped.add(name) // 字面量但与 :root 不同（含 :root 无定义）
  }
  return flipped
}

const FLIPPED_TOKENS = buildFlippedTokens(ROOT_BY_NAME)
const VALUE_MAP = new Map(
  [...RAW_VALUE_MAP].filter(([, v]) => !FLIPPED_TOKENS.has(v.token))
)

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** git status：untracked(??) 与 modified(他人并发 M/A) */
function statusSet(kind) {
  const out = new Set()
  try {
    const raw = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    for (const line of raw.split('\n')) {
      if (line.length < 4) continue
      const code = line.slice(0, 2)
      const p = line.slice(3).trim()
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
  const relToRepo = 'heartflow/project/frontend/src/' + rel
  if (rel === 'assets/design-tokens.css') return false // 令牌源，防递归
  if (untracked.has(relToRepo)) return false
  if (modified.has(relToRepo)) return false
  return true
})

/** 单行颜色字面量匹配：hex(3/6 位) 与 rgba()/rgb()；跳过 url(#id) 内的十六进制 */
const HEX_RE = /(?<![0-9A-Za-z#-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?![0-9A-Za-z-])/g
const RGBA_RE = /rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)/gi

/**
 * 返回包裹该匹配点的「最近未闭合 var(」的首参名；不在 fallback 内则返回 null。
 *
 * ⚠️ 策略演进（第十二波 `dac48e07` 实证推翻了第十波的一刀切做法）：
 *    fallback 内的同值替换**本身是安全的** —— 换进去的是另一个令牌，
 *    `var(--border-color, #fff)` → `var(--border-color, var(--hf-white))` 计算值不变。
 *    真正的危险**只有一种**：拟引入的令牌名 === 该 var() 的首参名 ⇒
 *    `var(--x, var(--x))` 循环引用 ⇒ 计算值失效 ⇒ 样式丢失（比留字面量严重得多）。
 *    第十波用「一刀切保护 fallback」规避该风险，代价是放弃 77% 的收成
 *    （第十二波实测 992 处里有 767 处在 fallback 内，跳过 0 处自引用）。
 */
function enclosingVarName(head) {
  let depth = 0
  for (let i = head.length - 1; i >= 0; i--) {
    const c = head[i]
    if (c === ')') depth++
    else if (c === '(') {
      if (depth > 0) { depth--; continue }
      // 只认 var( ；rgba( / calc( 等开括号不是 fallback 边界
      if (head.slice(Math.max(0, i - 3), i) === 'var') {
        const m = head.slice(i + 1).match(/^\s*(--[A-Za-z0-9_-]+)/)
        return m ? m[1] : ''
      }
    }
  }
  return null
}

function mapLine(line) {
  let out = line
  let hits = 0
  // ⚠️ box-shadow / drop-shadow 声明内的颜色**不替换**：投影应归投影刻度，
  //    不应引用「叠加」令牌（语义要精确）；且阴影值需整体设计决策。
  if (/\bbox-shadow\s*:/.test(line) || /drop-shadow\s*\(/.test(line)) {
    return { line, hits }
  }
  // 先处理 rgba（避免 hex 规则误伤）
  // ⚠️ 回调签名：正则有 4 个捕获组 ⇒ (m, r, g, b, a, offset, whole)
  out = out.replace(RGBA_RE, (m, r, g, b, a, off) => {
    const key = canonRgba([r, g, b, a === undefined ? '1' : a].join(','))
    const hit = VALUE_MAP.get(key)
    if (!hit) return m
    // ⚠️ 只在「拟引入令牌 === 该 var() 首参名」时跳过（防自引用循环）
    if (enclosingVarName(out.slice(0, off)) === hit.token) {
      skippedSelfRef++
      if (selfRefSamples.length < 12) selfRefSamples.push((CURFILE.v || '?') + ' | ' + line.trim().slice(0, 110))
      return m
    }
    hits++
    perValue.set(key, (perValue.get(key) || 0) + 1)
    if (hit.light) lightHits++
    return 'var(' + hit.token + ')'
  })
  // ⚠️ 回调签名：正则有 1 个捕获组 ⇒ (m, p1, offset, whole)
  //    早前误写为 (m, off) ⇒ off 实为捕获内容（字符串）⇒ slice 退化为 0
  //    ⇒ fallback 保护失效 ⇒ 生成 var(--x, var(--x)) 循环引用 ⇒ 样式丢失。
  out = out.replace(HEX_RE, (m, _hex, off) => {
    // url(#id) 内的十六进制不是颜色
    const before = out.slice(Math.max(0, off - 30), off)
    if (/url\(\s*['"]?#/.test(before)) return m
    const key = normHex(m)
    if (DENY.has(key)) return m
    const hit = VALUE_MAP.get(key)
    if (!hit) return m
    // ⚠️ 只在「拟引入令牌 === 该 var() 首参名」时跳过（防自引用循环）
    if (enclosingVarName(out.slice(0, off)) === hit.token) {
      skippedSelfRef++
      if (selfRefSamples.length < 12) selfRefSamples.push((CURFILE.v || '?') + ' | ' + line.trim().slice(0, 110))
      return m
    }
    hits++
    perValue.set(key, (perValue.get(key) || 0) + 1)
    if (hit.light) lightHits++
    return 'var(' + hit.token + ')'
  })
  return { line: out, hits }
}

const perValue = new Map()
let skippedSelfRef = 0
const selfRefSamples = []
const CURFILE = { v: null }
let total = 0
let lightHits = 0
const changed = []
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
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      if (/^\s*(\/\*|\*)/.test(line)) continue
    } else {
      if (/^\s*(\/\*|\*)/.test(line)) continue
    }
    if (!inStyle && !f.endsWith('.css')) continue
    const r = mapLine(line)
    if (r.hits > 0) {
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

console.log(`${DRY ? '[dry] ' : ''}颜色令牌化：${changed.length} 文件 / ${total} 处`)
console.log(`  可用同值色值：${VALUE_MAP.size} 个（白名单令牌 ${TOKEN_ALLOW.length} 类前缀，拒用数据色 ${DENY.size} 个）`)
console.log(`  因 style.ts 翻转排除令牌：${FLIPPED_TOKENS.size} 个（deriveVars/LIGHT_FLIP 与 :root 值不同 ⇒ 字面量保留）`)
console.log(`  其中「浅底段同值」${lightHits} 处：替换后在深底主题下会跟随令牌取深底值（修正主题不跟随，非零变化）`)
console.log(`  跳过自引用（var(--x, …→var(--x)) 会循环引用）：${skippedSelfRef} 处`)
if (selfRefSamples.length) { console.log('  ---- 自引用样例 ----'); for (const s of selfRefSamples) console.log('    ' + s) }
if (VERBOSE || DRY) {
  const rows = [...perValue.entries()].sort((a, b) => b[1] - a[1])
  console.log('  ---- 按色值（值 → 令牌，次数；* = 浅底段同值）----')
  for (const [k, n] of rows) {
    const hit = VALUE_MAP.get(k)
    console.log(`    ${String(n).padStart(4)}  ${k.padEnd(26)} → ${hit.token}${hit.light ? ' *' : ''}`)
  }
  console.log('  ---- 按文件（前 20）----')
  for (const [rel, n] of changed.sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`    ${String(n).padStart(3)}  ${rel}`)
}
