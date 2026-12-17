// ============================================================
// 装饰预算守卫（2026-12 审美治理 · 第 2 项）
// ------------------------------------------------------------
// 只管「常驻装饰」的三条红线，阈值只降不升（ratchet）：
//   1. infinite 动画声明总数 ≤ INFINITE_BUDGET；
//   2. backdrop-filter 声明总数 ≤ BACKDROP_FILTER_BUDGET；
//   3. 被 infinite 引用的 @keyframes 只允许动 transform / opacity /
//      color / background-color / fill / stroke / stroke-opacity /
//      stroke-dash* / visibility，例外必须在 ALLOWED 白名单里写明理由。
// 白名单只收「功能性/事件态」，氛围装饰不允许无限动画高开销属性。
// 改阈值须同步 DESIGN.md「装饰预算」一节。
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SRC = path.join(FRONTEND, 'src')

export const INFINITE_BUDGET = 315
export const BACKDROP_FILTER_BUDGET = 236

/** 允许的高开销 infinite 例外（功能/事件态，非常驻氛围装饰） */
export const ALLOWED_HIGH_COST = new Set([
  'assets/states.css :: hf-shimmer-move',            // 骨架屏加载占位
  'components/RouteProgress.vue :: rp-shimmer',      // 路由切换进度条
  'components/data-sovereignty/LanQrScanner.vue :: lqs-scan', // 扫码扫描线（功能）
  'components/AnchorCelebration.vue :: celebRipple', // 庆祝事件涟漪（仅事件态出现）
])

const SAFE_PROPS = new Set([
  'transform', 'opacity', 'color', 'background-color',
  'fill', 'stroke', 'stroke-opacity', 'stroke-dashoffset', 'stroke-dasharray', 'visibility',
  'animation', 'animation-timing-function',
])

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '__tests__') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css|scss)$/.test(e.name)) out.push(p)
  }
  return out
}

function blockAt(s, startIdx, openIdx) {
  let i = openIdx + 1, depth = 1
  while (i < s.length && depth > 0) {
    if (s[i] === '{') depth++
    else if (s[i] === '}') depth--
    i++
  }
  return s.slice(startIdx, i)
}

export function scan() {
  const files = walk(SRC)
  const rel = (p) => path.relative(SRC, p).replace(/\\/g, '/')
  const kfMap = new Map()
  for (const p of files) {
    const s = fs.readFileSync(p, 'utf8')
    for (const m of s.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
      const block = blockAt(s, m.index, m.index + m[0].length - 1)
      if (!kfMap.has(m[1])) kfMap.set(m[1], [])
      kfMap.get(m[1]).push({ file: rel(p), block })
    }
  }
  const badProps = (block) => {
    const props = new Set()
    for (const m of block.matchAll(/([a-z-]+)\s*:\s*[^;{}]+/g)) props.add(m[1])
    return [...props].filter((x) => !SAFE_PROPS.has(x))
  }
  const flags = new Set()
  let infiniteCount = 0
  let backdropCount = 0
  for (const p of files) {
    const s = fs.readFileSync(p, 'utf8')
    const r = rel(p)
    // 仅统计真正启用毛玻璃的声明：排除 -webkit- 同规则重复前缀、backdrop-filter: none
    // 重置值，以及 @supports 能力查询里的探测表达式（三者都不产生常驻模糊开销）。
    for (const m of s.matchAll(/(^|[^\w-])backdrop-filter\s*:\s*([^;{}]+)/g)) {
      const value = m[2].trim().toLowerCase()
      if (value === 'none' || value.startsWith('none ')) continue
      const lineStart = s.lastIndexOf('\n', m.index) + 1
      if (/@supports/.test(s.slice(lineStart, m.index))) continue
      backdropCount++
    }
    for (const m of s.matchAll(/animation(?:-name)?\s*:\s*([^;{}]+)/g)) {
      const decl = m[1]
      if (!/infinite/.test(decl)) continue
      infiniteCount++
      const names = new Set()
      for (const part of decl.split(',')) {
        const n = part.trim().split(/\s+/)[0]
        if (n && !/^\d/.test(n)) names.add(n)
      }
      for (const n of names) {
        for (const d of kfMap.get(n) || []) {
          const bad = badProps(d.block)
          if (bad.length) flags.add(`${r} :: ${n} -> ${d.file} :: ${bad.join(' ')}`)
        }
      }
    }
    infiniteCount += (s.match(/animation-iteration-count\s*:\s*infinite/g) || []).length
  }
  return { infiniteCount, backdropCount, flags: [...flags].sort() }
}

export function check() {
  const errors = []
  const { infiniteCount, backdropCount, flags } = scan()
  if (infiniteCount > INFINITE_BUDGET) {
    errors.push(`infinite 声明 ${infiniteCount} 超预算 ${INFINITE_BUDGET}`)
  }
  if (backdropCount > BACKDROP_FILTER_BUDGET) {
    errors.push(`backdrop-filter 声明 ${backdropCount} 超预算 ${BACKDROP_FILTER_BUDGET}`)
  }
  for (const f of flags) {
    const key = f.split(' -> ')[0]
    if (!ALLOWED_HIGH_COST.has(key)) {
      errors.push(`高开销 infinite 未在白名单: ${f}`)
    }
  }
  return { errors, infiniteCount, backdropCount, flags }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const { errors, infiniteCount, backdropCount, flags } = check()
  if (errors.length) {
    console.error('✗ check-decor-budget 失败:')
    for (const e of errors) console.error('  - ' + e)
    process.exit(1)
  }
  console.log(`✓ check-decor-budget 通过（infinite=${infiniteCount}/${INFINITE_BUDGET}，backdrop=${backdropCount}/${BACKDROP_FILTER_BUDGET}，白名单例外 ${flags.length} 条）`)
}
