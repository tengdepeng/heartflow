#!/usr/bin/env node
/**
 * 缓动函数令牌化：裸 timing-function → --hf-ease-* 令牌（值守恒）。
 *
 * 映射（见 design-tokens.css 精确定义，关键字取浏览器规范 cubic-bezier 值）：
 *   关键字：ease→base / ease-in→in / ease-out→out / ease-in-out→in-out / linear→linear
 *   cubic-bezier（仅精确匹配高频/规范值，参数去空格归一化）：
 *     0.22,1,0.36,1→smooth | 0.34,1.56,0.64,1→spring | 0.4,0,0.2,1→soft |
 *     0.16,1,0.3,1→expo | 0.45,0,0.55,1→sine | 0.25,1,0.5,1→out-soft |
 *     0.42,0,0.58,1→in-out(==ease-in-out 规范) | 0.25,0.1,0.25,1→base(==ease 规范)
 *   其余罕见 cubic-bezier 保留字面量（值守恒，不强行入刻度）。
 *
 * 范围：.vue <style> 块 + .css。排除 .ts（运行时动态值无 --hf-* 上下文）。
 * 排除：assets/design-tokens.css（令牌源，含裸定义会递归）、git 未跟踪 ??、git 当前改动 M/A（他人并发）。
 * 用法：node audit/rewrite-ease-tokens.cjs [--dry] [--file=相对src路径] [--verbose]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

const KW_MAP = new Map([
  ['ease', 'base'], ['ease-in', 'in'], ['ease-out', 'out'],
  ['ease-in-out', 'in-out'], ['linear', 'linear'],
])
const CB_MAP = new Map([
  ['0.22,1,0.36,1', 'smooth'],
  ['0.34,1.56,0.64,1', 'spring'],
  ['0.4,0,0.2,1', 'soft'],
  ['0.16,1,0.3,1', 'expo'],
  ['0.45,0,0.55,1', 'sine'],
  ['0.25,1,0.5,1', 'out-soft'],
  ['0.42,0,0.58,1', 'in-out'],
  ['0.25,0.1,0.25,1', 'base'],
])

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** git status --porcelain 解析：kind=untracked(??) 或 modified(任意非??非空的改动码) */
function statusSet(kind) {
  const out = new Set()
  try {
    const raw = execSync('git status --porcelain', {
      cwd: 'E:/Heartflow', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    for (const line of raw.split('\n')) {
      if (line.length < 4) continue
      const code = line.slice(0, 2)
      if (kind === 'untracked' && code === '??') out.add(line.slice(3).trim())
      else if (kind === 'modified' && code !== '??' && code.trim() !== '') out.add(line.slice(3).trim())
    }
  } catch { /* git 不可用退化为不排除 */ }
  return out
}

const untracked = statusSet('untracked')
const modified = statusSet('modified')

const files = walk(SRC, [])
  .filter((f) => !ONLY || f.replace(/\\/g, '/').endsWith(ONLY))
  .filter((f) => {
    const rel = path.relative(SRC, f).replace(/\\/g, '/')
    const relToRepo = 'heartflow/project/frontend/src/' + rel
    if (rel === 'assets/design-tokens.css') return false // 令牌源，含裸定义会递归
    if (untracked.has(relToRepo)) return false
    if (modified.has(relToRepo)) return false
    return true
  })

const CB_RE = /cubic-bezier\(\s*([^)]*?)\s*\)/g
const KW_RE = /(?<![a-zA-Z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![a-zA-Z0-9_-])/g

/**
 * 返回匹配点所在「最近未闭合 var(」的首参名；不在任何 var( 内则返回 null。
 * 与颜色脚本 enclosingVarName 同范式（所有圆括号参与配平）。
 *
 * ⚠️ 第二十二波实证：缺此保护时 `var(--hf-ease-base, ease)` 的 fallback 裸 `ease`
 *    被 KW_RE 命中 ⇒ 生成 `var(--hf-ease-base, var(--hf-ease-base))` 循环引用
 *    ⇒ 令牌定义缺失时（风格包不内联/浅底翻转）计算值失效 ⇒ 样式丢失。
 *    第十二波实证结论：fallback 内替换**其他**令牌安全（计算值不变），
 *    唯一危险是「拟引入令牌名 === 该 var() 首参名」⇒ 一律跳过（对齐颜色脚本 skippedSelfRef）。
 */
function enclosingVarName(head) {
  let depth = 0
  for (let i = head.length - 1; i >= 0; i--) {
    const c = head[i]
    if (c === ')') depth++
    else if (c === '(') {
      if (depth > 0) { depth--; continue }
      // 只认 var( ；cubic-bezier( 等开括号不是 fallback 边界
      if (head.slice(Math.max(0, i - 3), i) === 'var') {
        const m = head.slice(i + 1).match(/^\s*(--[A-Za-z0-9_-]+)/)
        return m ? m[1] : ''
      }
    }
  }
  return null
}

/** 单行替换：先 cubic-bezier 后关键字；匹配点前含 /* 视为注释内跳过（与字重脚本同范式） */
function mapLine(line) {
  let out = '', last = 0, hits = 0, m
  CB_RE.lastIndex = 0
  while ((m = CB_RE.exec(line))) {
    if (line.slice(0, m.index).includes('/*')) continue
    const key = CB_MAP.get(m[1].replace(/\s+/g, ''))
    if (!key) { cbUnmapped.set(m[0], (cbUnmapped.get(m[0]) || 0) + 1); continue }
    if (enclosingVarName(line.slice(0, m.index)) === `--hf-ease-${key}`) {
      skippedSelfRef++
      if (selfRefSamples.length < 12) selfRefSamples.push((CURFILE || '?') + ' | ' + line.trim().slice(0, 110))
      continue
    }
    out += line.slice(last, m.index) + `var(--hf-ease-${key})`
    last = m.index + m[0].length; hits++
  }
  if (hits > 0) { line = out + line.slice(last); out = ''; last = 0; hits = 0 }
  KW_RE.lastIndex = 0
  while ((m = KW_RE.exec(line))) {
    if (line.slice(0, m.index).includes('/*')) continue
    const key = KW_MAP.get(m[0])
    if (!key) continue
    if (enclosingVarName(line.slice(0, m.index)) === `--hf-ease-${key}`) {
      skippedSelfRef++
      if (selfRefSamples.length < 12) selfRefSamples.push((CURFILE || '?') + ' | ' + line.trim().slice(0, 110))
      continue
    }
    out += line.slice(last, m.index) + `var(--hf-ease-${key})`
    last = m.index + m[0].length; hits++
  }
  if (hits > 0) line = out + line.slice(last)
  return line
}

const cbUnmapped = new Map()
let total = 0
const changed = []
const skipped = []
let skippedSelfRef = 0
const selfRefSamples = []
let CURFILE = ''

for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const isVue = f.endsWith('.vue')
  let text = fs.readFileSync(f, 'utf8')
  const hasCRLF = text.includes('\r\n')
  const lines = text.split(/\r?\n/)
  let inStyle = false, inComment = false, fileHits = 0
  CURFILE = rel
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      if (/^\s*(\/\*|\*)/.test(line)) continue
    } else {
      let probe = line
      while (probe) {
        if (inComment) {
          const e2 = probe.indexOf('*/')
          if (e2 === -1) { probe = ''; break }
          inComment = false; probe = probe.slice(e2 + 2)
        } else {
          const s2 = probe.indexOf('/*')
          if (s2 === -1) { probe = ''; break }
          inComment = true; probe = probe.slice(s2 + 2)
        }
      }
      if (/^\s*(\/\*|\*)/.test(line) || inComment || (line.includes('/*') && !line.includes('*/'))) continue
    }
    if (!inStyle && !f.endsWith('.css')) continue
    const nl = mapLine(line)
    if (nl !== line) { lines[i] = nl; fileHits++ }
  }
  if (fileHits > 0) {
    total += fileHits
    changed.push([rel, fileHits])
    if (!DRY) fs.writeFileSync(f, lines.join(hasCRLF ? '\r\n' : '\n'), 'utf8')
  }
}

console.log(`${DRY ? '[dry] ' : ''}缓动令牌化：${changed.length} 文件 / ${total} 处`)
if (VERBOSE || DRY) {
  for (const [rel, n] of changed.sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(3)}  ${rel}`)
}
if (skipped.length) {
  console.log(`跳过：${skipped.length} 文件`)
  for (const s of skipped) console.log(`  ${s}`)
}
if (skippedSelfRef > 0) {
  console.log(`跳过自引用（var(--hf-ease-X, …→var(--hf-ease-X)) 循环引用，保留原样）：${skippedSelfRef} 处`)
  for (const s of selfRefSamples) console.log(`  ? | ${s}`)
}
if (cbUnmapped.size) {
  console.log('cubic-bezier 未映射（保留字面量，值守恒）：')
  for (const [k, v] of [...cbUnmapped.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${k} ×${v}`)
}
