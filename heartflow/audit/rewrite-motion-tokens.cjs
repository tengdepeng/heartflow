#!/usr/bin/env node
/**
 * 动效令牌化：transition / animation 时长字面量 → --hf-motion-* 派生令牌（值守恒）。
 *
 * 第二十一波扩展（2026-10-24，相对第五波初版）：
 *   1. 幂等修复：保护「calc(...)-with-var(...)」既有组合跨度（第五波产物
 *      calc(var(--hf-motion-xs) - 50ms) 内的裸 50ms 会被二次包裹 ⇒ 非幂等）；
 *   2. 覆盖面向外扩展：animation 简写 + transition/animation 的 duration/delay
 *      长形式（初版仅 transition 简写，注释声明「animation 后续波次」即本波）；
 *   3. 标识符边界防护：时长数字前加 (?<![\w.]) 负向前查，防动画名内
 *      `xxx2s` 片段被误当时长；
 *   4. 并发排除实时化：弃用硬编码 SKIP_CONCURRENT 快照（第十六波教训），
 *      改为实时 git status --porcelain 全量推导（任何出现于 porcelain 的文件即跳过）；
 *   5. .vue <style> 内注释跟踪（与 .css 一致）；
 *   6. 一行多声明支持：每行全局匹配所有 transition/animation 声明并从右向左
 *      逐处改写（Scar.vue 等粒子规则 `duration; delay` 同行，初版只改前者）；
 *   7. 偏移表按「出现即收录」方法论（与第五波建表同构）补收本波干净 scope 内的
 *      窗口内离群值：40/60/80（xs 侧）、340/380/440/480（xl/2xl 侧）；
 *   8. 内置「还原恒等」自校验：每处改写前后做 canonical 化（令牌表达式与裸字面量
 *      统一归一为 @毫秒@ 标记）比对，不等即全局中止、不落盘。
 *
 * 档位（基名 --hf-duration-*，派生名 --hf-motion-* = calc(基名 ÷ --hf-animate-speed)）：
 *   xs 100 / sm 150 / md 200 / lg 250 / xl 300 / 2xl 400 / 3xl 600（ms）
 * 精确档位 → var(--hf-motion-KEY)；离群值 → calc(var(--hf-motion-KEY) ± Nms)（值守恒）；
 * ≥1000ms 的氛围/电影级时序（1.2s 淡入、30s 日循环等）保留字面量（艺术方向，非 UI 刻度）。
 * var(...) 跨度（含兜底）与 calc(...)-with-var 组合一律不碰（既有令牌化意图产物）。
 * 负值延迟（动画中途起始）与 0/1ms（reduced-motion 兜底）天然不在表内 ⇒ 保留。
 *
 * var(--transition) legacy 消费：
 *   全局（style.ts 内联 0.2s ease 胜出）→ var(--hf-motion-md) ease
 *   Bag.vue / Rest.vue（根容器局部 0.25s ease）→ var(--hf-motion-lg) ease
 *
 * 范围：.vue <style> 与 .css 的 transition/animation 声明（含跨行）、.vue <script> 中
 * :style 绑定的 transition/animation 字符串。不含 .ts（生成产物字符串无令牌上下文）。
 *
 * 用法：node audit/rewrite-motion-tokens.cjs [--dry] [--file=相对src路径] [--verbose]
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const REPO = 'E:/Heartflow'
const DRY = process.argv.includes('--dry')
const ONLY = (process.argv.find((a) => a.startsWith('--file=')) || '').slice('--file='.length) || null
const VERBOSE = process.argv.includes('--verbose')

// ---- 档位表 ----
const TIERS = [
  ['xs', 100], ['sm', 150], ['md', 200], ['lg', 250],
  ['xl', 300], ['2xl', 400], ['3xl', 600],
]
const TIER_MS = new Map(TIERS)
// 离群值 → [档位, 偏移ms]（偏移 = 原值 - 档位值，值守恒）。
// 第二十一波按「出现即收录」方法论（与第五波建表同构）补收本波干净 scope 内的
// 窗口内离群值：40/60/80（xs 侧，房间入场交错首元素与 view-entrance 阶梯）、
// 340/380/440/480（xl/2xl 侧，msg-in/粒子时效）。30/70ms（Scar 粒子单发艺术值）
// 与 900ms（3xl+300 超出 ±100 窗口）不在表内 ⇒ 保留字面量。
const OFFSETS = new Map([
  [40, ['xs', -60]], [50, ['xs', -50]], [60, ['xs', -40]], [80, ['xs', -20]],
  [120, ['sm', -30]], [140, ['sm', -10]], [160, ['sm', 10]],
  [180, ['md', -20]],
  [220, ['lg', -30]], [240, ['md', 40]], [260, ['lg', 10]], [280, ['xl', -20]],
  [320, ['xl', 20]], [340, ['xl', 40]], [350, ['xl', 50]],
  [380, ['2xl', -20]],
  [420, ['2xl', 20]], [440, ['2xl', 40]], [450, ['2xl', 50]], [480, ['2xl', 80]], [500, ['2xl', 100]], [550, ['3xl', -50]],
  [700, ['3xl', 100]], [800, ['3xl', 200]],
])
const AMBIENT_MIN = 1000 // ≥ 此值保留字面量（氛围/电影级时序）
const LEGACY_LG_FILES = new Set(['views/Bag.vue', 'views/Rest.vue']) // 根容器局部 0.25s

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** 实时并发排除：git status --porcelain 中出现的任何路径（M/A/D/R/?? 等）一律跳过。
 *  第十六波教训：禁硬编码快照（他人两文件当时 clean、现已被并发改写 ⇒ dry 假阳）。
 *  路径相对 repo toplevel（E:/Heartflow），与 porcelain 输出一致。 */
function dirtySet() {
  const out = new Set()
  try {
    const raw = execSync('git status --porcelain', {
      cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    })
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue
      let p = line.slice(3).trim()
      if (p.includes(' -> ')) p = p.slice(p.lastIndexOf(' -> ') + 4) // rename 取新路径
      if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1) // 少量 quoted 路径
      out.add(p)
    }
  } catch { /* git 不可用时退化为不排除 */ }
  return out
}

/** 时长字面量 → ms（s 记为整数 ms）；无法解析返回 null */
function toMs(num, unit) {
  const n = parseFloat(num)
  if (!Number.isFinite(n)) return null
  return unit === 's' ? Math.round(n * 1000) : Math.round(n)
}

/** ms → 令牌表达式；保留字面量返回 null */
function mapMs(ms) {
  if (ms >= AMBIENT_MIN) return null
  for (const [key, v] of TIERS) if (v === ms) return `var(--hf-motion-${key})`
  const off = OFFSETS.get(ms)
  if (off) {
    const [key, delta] = off
    const sign = delta < 0 ? ' - ' : ' + '
    return `calc(var(--hf-motion-${key})${sign}${Math.abs(delta)}ms)`
  }
  return null
}

// 时长字面量：数字前必须是边界（行首/空白/逗号/括号/运算符），
// 防动画名 `xxx2s` 内的 `2s` 被误匹配（第二十一波新增负向前查）。
const DUR_RE = /(?<![\w.])(-?\d*\.?\d+)(ms|s)\b/g

/** 括号感知的跨度收集（所有圆括号/方括号都参与配平，var(...) 的内层括号也算） */
function spansOf(text, opener) {
  const spans = []
  const re = new RegExp(opener.replace(/[()]/g, '\\$&'), 'g')
  let m
  while ((m = re.exec(text))) {
    let depth = 1
    let j = m.index + opener.length
    while (j < text.length && depth > 0) {
      const c = text[j]
      if (c === '(' || c === '[') depth++
      else if (c === ')' || c === ']') depth--
      j++
    }
    if (depth === 0) {
      spans.push([m.index, j])
      re.lastIndex = j
    } else break
  }
  return spans
}

/** var(...) 跨度（fallback 里可能含 cubic-bezier(...) 等嵌套括号） */
function varSpans(text) {
  return spansOf(text, 'var(')
}

/** 受保护跨度 = var(...) ∪ {含 var( 的 calc(...)}，合并相交。
 *  后者是第五波既有产物（calc(var(--hf-motion-xs) - 50ms) 等）与手写组合，
 *  其内部的裸时长若再映射会二次包裹 ⇒ 非幂等（第二十一波修复）。 */
function protectedSpans(text) {
  const spans = varSpans(text)
  for (const [a, b] of spansOf(text, 'calc(')) {
    if (text.slice(a, b).includes('var(')) spans.push([a, b])
  }
  spans.sort((x, y) => x[0] - y[0])
  const merged = []
  for (const [a, b] of spans) {
    if (merged.length && a <= merged[merged.length - 1][1]) {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b)
    } else merged.push([a, b])
  }
  return merged
}

/** 把一段 CSS 值里的时长字面量替换为令牌；跳过受保护跨度。
 *  返回 { text, hits } */
function rewriteValue(text) {
  const spans = protectedSpans(text)
  let out = ''
  let last = 0
  let hits = 0
  const rewriteChunk = (chunk) => {
    let co = ''
    let cl = 0
    let m
    DUR_RE.lastIndex = 0
    while ((m = DUR_RE.exec(chunk))) {
      const ms = toMs(m[1], m[2])
      if (ms === null) continue
      const expr = mapMs(ms)
      if (expr === null) continue
      co += chunk.slice(cl, m.index) + expr
      cl = m.index + m[0].length
      hits++
    }
    return co + chunk.slice(cl)
  }
  for (const [a, b] of spans) {
    out += rewriteChunk(text.slice(last, a)) + text.slice(a, b)
    last = b
  }
  out += rewriteChunk(text.slice(last))
  return { text: out, hits }
}

/** var(--transition) / var(--transition, fallback) → 派生令牌（保留段内其余部分；补 ease 兜底） */
function rewriteLegacyTransition(text, useLg) {
  const key = useLg ? 'lg' : 'md'
  let out = ''
  let last = 0
  let hits = 0
  for (const [a, b, span] of varSpans(text)) {
    // 仅替换名为 --transition 的引用（--transition-x 之类前缀名不匹配）
    if (!/^var\(\s*--transition\s*(,|\))/.test(span)) continue
    const after = text.slice(b)
    const expr = hasEaseAfter(after) ? `var(--hf-motion-${key})` : `var(--hf-motion-${key}) ease`
    out += text.slice(last, a) + expr
    last = b
    hits++
  }
  out += text.slice(last)
  return { text: out, hits }
}

function hasEaseAfter(text) {
  return /^\s*(ease|linear|ease-in|ease-out|ease-in-out|step-start|step-end|cubic-bezier\()/.test(text)
}

// ---- 还原恒等自校验（第二十一波新增）----
// 令牌表达式 → @毫秒@；裸时长字面量 → @毫秒@。两侧 canonical 化后必须逐字相等，
// 否则说明改写引入了值变更或二次包裹 ⇒ 全局中止、不落盘。
const TOKEN_EXPR_RE = new RegExp(
  'calc\\(\\s*var\\(--hf-motion-([a-z0-9]+)\\)\\s*([+-])\\s*(\\d+)ms\\s*\\)' +
  '|var\\(--hf-motion-([a-z0-9]+)\\)' +
  '|var\\(--hf-duration-([a-z0-9]+)(?:,\\s*(\\d+)ms)?\\s*\\)', 'g')

function canonical(text) {
  let out = text.replace(TOKEN_EXPR_RE, (m, k1, sign, n, k2, k3, k4) => {
    if (k1 !== undefined) {
      const base = TIER_MS.get(k1)
      const d = parseInt(n, 10)
      return '@' + (sign === '-' ? base - d : base + d) + '@'
    }
    if (k2 !== undefined) return '@' + TIER_MS.get(k2) + '@'
    if (k3 !== undefined) return '@' + (k4 !== undefined ? parseInt(k4, 10) : TIER_MS.get(k3)) + '@'
    return m
  })
  DUR_RE.lastIndex = 0
  out = out.replace(DUR_RE, (m, num, unit) => '@' + toMs(num, unit) + '@')
  return out
}

// 属性模式（长形式在前；一行内可多次出现 ⇒ 全局匹配 + 从右向左逐处处理）
const PROP_RE = /(?:^|[;{\s])((?:-webkit-)?transition-duration|(?:-webkit-)?transition-delay|(?:-webkit-)?transition|(?:-webkit-)?animation-duration|(?:-webkit-)?animation-delay|(?:-webkit-)?animation)\s*:\s*/g

/** 注释块状态推进（.vue <style> 与 .css 通用；返回 true 表示本行处于/开启注释应跳过 */
function commentState(line, state) {
  let probe = line
  let started = false
  while (probe) {
    if (state.in) {
      const e = probe.indexOf('*/')
      if (e === -1) { probe = ''; break }
      state.in = false
      probe = probe.slice(e + 2)
    } else {
      const s = probe.indexOf('/*')
      if (s === -1) { probe = ''; break }
      state.in = true
      started = true
      probe = probe.slice(s + 2)
    }
  }
  return started || state.in || /^\s*(\/\*|\*\/|\*)/.test(line)
}

// ---- 主流程 ----
const dirty = dirtySet()
let files = walk(SRC, [])
if (ONLY) files = files.filter((f) => f.replace(/\\/g, '/').endsWith(ONLY))
files = files.filter((f) => {
  const relToRepo = 'heartflow/project/frontend/' + path.relative('E:/Heartflow/heartflow/project/frontend', f).replace(/\\/g, '/')
  return !dirty.has(relToRepo)
})
let totalHits = 0
const changedFiles = []
const unmapped = new Map()
const selfCheckFailures = []
const pendingWrites = [] // [file, newText]

for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const useLg = LEGACY_LG_FILES.has(rel)
  const isVue = f.endsWith('.vue')
  let text = fs.readFileSync(f, 'utf8')
  let fileHits = 0
  let fileChanged = false

  const lines = text.split('\n')
  let inStyle = false
  const cstate = { in: false }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; cstate.in = false; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
    }
    const inCss = inStyle || f.endsWith('.css')
    if (inCss && commentState(line, cstate)) continue
    if (!isVue && !f.endsWith('.css')) continue

    // 本行全部属性声明匹配（一行多声明：`.a { animation-duration: x; animation-delay: y; }`）
    const matches = []
    PROP_RE.lastIndex = 0
    let pm
    while ((pm = PROP_RE.exec(line))) {
      matches.push({ start: pm.index, valueStart: pm.index + pm[0].length, prop: pm[1] })
      if (PROP_RE.lastIndex === pm.index) PROP_RE.lastIndex++
    }
    if (matches.length === 0) continue

    // 从右向左逐处处理：左侧声明的索引不受右侧改写影响
    let extraLines = 0 // 多行声明 splice 产生的行数增量（仅行末声明可能跨行）
    for (let k = matches.length - 1; k >= 0; k--) {
      const { valueStart, prop } = matches[k]
      const nextStart = k + 1 < matches.length ? matches[k + 1].start : -1
      const prefix = line.slice(0, valueStart) // 行首到值起点（含 "transition: "），回写时必须保留
      const region = nextStart >= 0 ? line.slice(valueStart, nextStart) : line.slice(valueStart)
      const jsString = /^\s*(['"])([^'"\n]*)\1/.exec(region)

      if (!inStyle && isVue) {
        // Pass B：JS 字符串（:style 绑定）——仅当串内有时长字面量才改写
        if (jsString) {
          const inner = jsString[2]
          const r1 = rewriteValue(inner)
          if (r1.hits > 0) {
            if (canonical(inner) !== canonical(r1.text)) {
              selfCheckFailures.push(`${rel}:${i + 1} (js-string) ${prop}`)
              continue
            }
            const q = jsString[1]
            // 位置精确替换（保留 region 尾部如 `,`），不用 replace 首匹配
            const newRegion = region.slice(0, jsString.index) + q + r1.text + q + region.slice(jsString.index + jsString[0].length)
            line = prefix + newRegion + (nextStart >= 0 ? line.slice(nextStart) : '')
            fileHits += r1.hits
            fileChanged = true
          }
        }
        continue // script 区非字符串形态不碰
      }
      if (!inStyle && !f.endsWith('.css')) continue

      if (nextStart >= 0) {
        // 行内非末声明：区域必含 ';'（下一声明前缀即分隔符）⇒ 单行处理，
        // 整行回写 = 前缀 + 新声明 + 行尾剩余（不可整体 splice，否则吞掉后续声明）
        const semiIdx2 = region.indexOf(';')
        const valuePart = semiIdx2 >= 0 ? region.slice(0, semiIdx2) : region
        const tail = semiIdx2 >= 0 ? region.slice(semiIdx2) : ''
        const r1 = rewriteValue(valuePart)
        const r2 = rewriteLegacyTransition(r1.text, useLg)
        if (r1.hits > 0 || r2.hits > 0) {
          if (canonical(valuePart) !== canonical(r2.text)) {
            selfCheckFailures.push(`${rel}:${i + 1} ${prop}`)
            continue
          }
          line = prefix + (r2.text + tail) + line.slice(nextStart)
          fileHits += r1.hits + r2.hits
          fileChanged = true
        }
        continue
      }

      // Pass A：行末 CSS 声明（单行或跨行，拼到分号为止）
      let declText = region
      let endLine = i
      if (!declText.includes(';')) {
        for (let j = i + 1; j < lines.length && j <= i + 8; j++) {
          declText += '\n' + lines[j]
          endLine = j
          if (lines[j].includes(';')) break
        }
      }
      const semiIdx = declText.indexOf(';')
      const valuePart = semiIdx >= 0 ? declText.slice(0, semiIdx) : declText
      const tail = semiIdx >= 0 ? declText.slice(semiIdx) : ''

      // 1) 时长字面量 → 令牌
      const r1 = rewriteValue(valuePart)
      // 2) var(--transition)（含 fallback 形态）→ 派生令牌
      const r2 = rewriteLegacyTransition(r1.text, useLg)

      if (r1.hits > 0 || r2.hits > 0) {
        if (canonical(valuePart) !== canonical(r2.text)) {
          selfCheckFailures.push(`${rel}:${i + 1} ${prop}`)
          continue
        }
        const newDecl = r2.text + tail
        // 回写：前缀 + 新声明。改写是就地文本替换，\n 原样保留，
        // 故 (prefix + newDecl) 的行数与原跨度一致，跨行结构不塌。
        const newLines = (prefix + newDecl).split('\n')
        lines.splice(i, endLine - i + 1, ...newLines)
        line = lines[i] // 行首前缀不变，左侧声明的索引仍然有效
        extraLines += newLines.length - 1
        fileHits += r1.hits + r2.hits
        fileChanged = true
      }
    }
    lines[i] = line
    i += extraLines
  }

  if (fileChanged) {
    totalHits += fileHits
    changedFiles.push([rel, fileHits])
    pendingWrites.push([f, lines.join('\n')])
  }
}

if (selfCheckFailures.length > 0) {
  console.error('自校验失败（还原恒等不成立，已全局中止、未落盘）：')
  for (const s of selfCheckFailures) console.error('  ' + s)
  process.exit(1)
}

if (!DRY) {
  for (const [f, t] of pendingWrites) fs.writeFileSync(f, t, 'utf8')
}

console.log(`${DRY ? '[dry] ' : ''}动效令牌化：${changedFiles.length} 文件 / ${totalHits} 处`)
if (VERBOSE || DRY) {
  for (const [rel, n] of changedFiles.sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(3)}  ${rel}`)
  }
}
if (unmapped.size) {
  console.log('未映射（保留字面量）：')
  for (const [k, v] of unmapped) console.log(`  ${k} ×${v}`)
}
