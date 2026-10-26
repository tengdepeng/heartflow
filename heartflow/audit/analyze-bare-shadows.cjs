#!/usr/bin/env node
/**
 * 裸投影层清单：box-shadow 中未用 --hf-shadow-* 的「黑色 + y 偏移」层。
 * 用途：阴影刻度收敛第二阶段的收敛对象盘点。
 * 用法：node audit/analyze-bare-shadows.cjs [--min=N]
 */
const fs = require('fs')
const path = require('path')

const ROOT = 'E:/Heartflow/heartflow/project/frontend/src'
const minCount = Number((process.argv.find((a) => a.startsWith('--min=')) || '').split('=')[1] || 1)

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p)
  }
  return out
}

function splitTop(s) {
  const out = []
  let d = 0, c = ''
  for (const ch of s) {
    if (ch === '(') d++
    if (ch === ')') d--
    if (ch === ',' && d === 0) { out.push(c.trim()); c = ''; continue }
    c += ch
  }
  if (c.trim()) out.push(c.trim())
  return out
}

const BARE_RE = /^-?\d*\.?\d*(?:px)?\s+-?\d*\.?\d*(?:px)?\s+-?\d*\.?\d*(?:px)?\s+(rgba?\(\s*0,\s*0,\s*0|#000|black)/

const files = walk(ROOT, [])
const bare = new Map()
const byFile = new Map()
let scannedDecls = 0

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const re = /box-shadow\s*:\s*([^;}]+)/g
  let m
  while ((m = re.exec(s))) {
    scannedDecls++
    const v = m[1].trim().replace(/\s+/g, ' ').replace(/\s!important$/, '')
    for (const layer of splitTop(v)) {
      if (layer.startsWith('inset') || /^var\(/.test(layer)) continue
      if (!BARE_RE.test(layer)) continue
      const rel = path.relative(ROOT, f).replace(/\\/g, '/')
      if (!bare.has(layer)) bare.set(layer, new Map())
      const fm = bare.get(layer)
      fm.set(rel, (fm.get(rel) || 0) + 1)
    }
  }
}

const totalUses = [...bare.values()].reduce((a, fm) => a + [...fm.values()].reduce((x, y) => x + y, 0), 0)
console.log(`扫描声明: ${scannedDecls} | 裸投影层 distinct: ${bare.size} | uses: ${totalUses}`)
console.log('--- 按频次（每层一行，后跟消费文件）---')
const sorted = [...bare.entries()].sort((a, b) => {
  const na = [...a[1].values()].reduce((x, y) => x + y, 0)
  const nb = [...b[1].values()].reduce((x, y) => x + y, 0)
  return nb - na
})
for (const [layer, fm] of sorted) {
  const n = [...fm.values()].reduce((x, y) => x + y, 0)
  if (n < minCount) continue
  console.log(`${String(n).padStart(3)}  ${layer}`)
  for (const [f, c] of [...fm.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`      ${String(c).padStart(2)}× ${f}`)
  }
}
