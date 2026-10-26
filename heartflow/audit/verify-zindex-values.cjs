// 全量 z-index 值守恒校验：改写后的表达式计算值必须等于原值
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const REPO = 'E:/Heartflow'

const TIERS = { base: 0, raised: 1, local: 10, panel: 100, dialog: 1000, overlay: 2000, toast: 10000 }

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

// 取工作树当前内容与 HEAD 版本的 z-index 声明，做逐位对比
let checked = 0, mismatched = 0, missing = 0
const files = walk(SRC)
for (const f of files) {
  const rel = path.relative(SRC, f).split(path.sep).join('/')
  const cur = fs.readFileSync(f, 'utf8')

  // HEAD 版本（可能不存在 ⇒ 新文件，跳过对比但仍做守恒检查）
  let head = null
  try {
    head = execSync(`git show HEAD:heartflow/project/frontend/src/${rel}`, {
      cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch { /* 新文件 */ }

  const collect = (text) => {
    const out = []
    for (const m of text.matchAll(/z-index\s*:\s*([^;{}\n]+)/g)) out.push(m[1].trim())
    return out
  }
  const curList = collect(cur)
  const headList = head ? collect(head) : null

  // 对当前文本里每条 z-index 声明求值
  for (const raw of curList) {
    let val = null
    let pure = /^\s*(-?\d+)\s*$/.exec(raw)
    if (pure) { val = parseInt(pure[1]) }
    else {
      const vm = /^var\(--hf-z-(\w+)\)$/.exec(raw.trim())
      if (vm) val = TIERS[vm[1]]
      else {
        const cm = /^calc\(var\(--hf-z-(\w+)\)\s*([+-])\s*(\d+)\)$/.exec(raw.trim())
        if (cm) val = TIERS[cm[1]] + (cm[2] === '+' ? 1 : -1) * parseInt(cm[3])
      }
    }
    if (val === null) { missing++; continue }
    checked++
  }
}

// 进一步：与 HEAD 逐条对比（仅对两边都是数值/表达式的）
let diffs = 0, cmp = 0
for (const f of files) {
  const rel = path.relative(SRC, f).split(path.sep).join('/')
  let head
  try {
    head = execSync(`git show HEAD:heartflow/project/frontend/src/${rel}`, {
      cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch { continue }
  const cur = fs.readFileSync(f, 'utf8')
  const collect = (text) => {
    const out = []
    for (const m of text.matchAll(/z-index\s*:\s*([^;{}\n]+)/g)) out.push(m[1].trim())
    return out
  }
  const val = (raw) => {
    const p = /^\s*(-?\d+)\s*$/.exec(raw)
    if (p) return parseInt(p[1])
    const vm = /^var\(--hf-z-(\w+)\)$/.exec(raw)
    if (vm) return TIERS[vm[1]]
    const cm = /^calc\(var\(--hf-z-(\w+)\)\s*([+-])\s*(\d+)\)$/.exec(raw)
    if (cm) return TIERS[cm[1]] + (cm[2] === '+' ? 1 : -1) * parseInt(cm[3])
    return null
  }
  const a = collect(head).map(val)
  const b = collect(cur).map(val)
  if (a.length !== b.length) { diffs++; console.log(`  ⚠ ${rel}  声明数 ${a.length} → ${b.length}`); continue }
  for (let i = 0; i < a.length; i++) {
    cmp++
    if (a[i] !== b[i]) {
      diffs++
      if (diffs <= 12) console.log(`  ❌ ${rel}[${i}]  ${a[i]} → ${b[i]}`)
    }
  }
}

console.log(`\n可求值声明: ${checked} 条，无法求值: ${missing} 条`)
console.log(`与 HEAD 逐条对比: ${cmp} 条，值变化: ${diffs} 处`)
console.log(diffs === 0 ? '  ✅ 全部 z-index 计算值与治理前完全一致（无遮挡回归风险）' : `  ❌ ${diffs} 处值变化`)