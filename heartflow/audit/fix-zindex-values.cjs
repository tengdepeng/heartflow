// z-index 表达式反解：把 var(--hf-z-*) / calc(...) 还原为原始数值
// 目的：纠正「值被悄悄改成档位默认」的改写（守恒校验抓到 64 处）
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const REPO = 'E:/Heartflow'

const TIERS = { base: 0, raised: 1, local: 10, panel: 100, dialog: 1000, overlay: 2000, toast: 10000 }

/**
 * 目标表达式：优先令牌化 + 值守恒。
 *  - 值恰等于某档默认 ⇒ var(--hf-z-X)
 *  - 否则 ⇒ calc(var(--hf-z-X) ± offset)，offset = 值 - 档位默认
 *  - 偏移过大（>900）⇒ 保持裸数字（罕见，跨语义带）
 */
function toExpr(v) {
  const entries = Object.entries(TIERS)
  // 精确匹配档位默认
  for (const [k, def] of entries) if (v === def) return `var(--hf-z-${k})`
  // 选偏移最小的档位
  let best = null
  for (const [k, def] of entries) {
    const off = v - def
    if (Math.abs(off) > 900) continue
    if (!best || Math.abs(off) < Math.abs(best.off)) best = { k, def, off }
  }
  if (!best) return null
  if (best.off === 0) return `var(--hf-z-${best.k})`
  const sign = best.off > 0 ? '+' : '-'
  return `calc(var(--hf-z-${best.k}) ${sign} ${Math.abs(best.off)})`
}

/** 表达式 → 数值（无法求值返回 null） */
function evalExpr(raw) {
  const s = raw.trim()
  const p = /^(-?\d+)$/.exec(s)
  if (p) return parseInt(p[1])
  const vm = /^var\(--hf-z-(\w+)\)$/.exec(s)
  if (vm) return TIERS[vm[1]]
  const cm = /^calc\(var\(--hf-z-(\w+)\)\s*([+-])\s*(\d+)\)$/.exec(s)
  if (cm) return TIERS[cm[1]] + (cm[2] === '+' ? 1 : -1) * parseInt(cm[3])
  return null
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
let fixedFiles = 0, fixedDecls = 0
const details = []

for (const f of files) {
  const rel = path.relative(SRC, f).split(path.sep).join('/')
  let head = null
  try {
    head = execSync(`git show HEAD:heartflow/project/frontend/src/${rel}`, {
      cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch { continue } // 新文件（他人并发）不动

  const collect = (text) => {
    const out = []
    const re = /z-index\s*:\s*([^;{}\n]+)/g
    let m
    while ((m = re.exec(text)) !== null) out.push({ raw: m[1].trim(), index: m.index, len: m[0].length })
    return out
  }
  const cur = fs.readFileSync(f, 'utf8')
  const curList = collect(cur)
  const headList = collect(head)
  if (curList.length !== headList.length) continue

  let out = cur
  let n = 0
  // 倒序替换，避免索引位移
  for (let i = curList.length - 1; i >= 0; i--) {
    const c = curList[i]
    const h = headList[i]
    const cv = evalExpr(c.raw)
    const hv = evalExpr(h.raw)
    if (cv === null || hv === null) continue

    // 目标：令牌化 + 值守恒。
    // ① 裸数字 ⇒ 一律令牌化（用 toExpr 从正确值反推 var/calc 表达式）
    // ② 已是表达式但值不等于 HEAD ⇒ 用 HEAD 的正确值重新反推
    const isBare = /^\s*-?\d+\s*$/.test(c.raw)
    if (!isBare && cv === hv) continue

    const expr = toExpr(hv)
    const replacement = expr === null ? 'z-index: ' + h.raw : 'z-index: ' + expr
    const start = c.index
    const end = c.index + c.len
    out = out.slice(0, start) + replacement + out.slice(end)
    n++
    details.push({ file: rel, from: c.raw, to: replacement.replace('z-index: ', ''), was: cv, should: hv })
  }
  if (n) {
    fs.writeFileSync(f, out, 'utf8')
    fixedFiles++
    fixedDecls += n
  }
}

console.log(`修正文件: ${fixedFiles}，修正声明: ${fixedDecls}`)
console.log('\n---- 修正明细（前 20）----')
details.slice(0, 20).forEach((d) => {
  console.log(`  ${d.file}`)
  console.log(`    ${d.from}  (计算=${d.was})  →  ${d.to}  (应为=${d.should})`)
})
