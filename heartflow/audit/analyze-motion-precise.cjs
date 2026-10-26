#!/usr/bin/env node
/**
 * transition 时长精确分布（仅 .vue/.css，排除 .ts 噪音）。
 * 用法：node audit/analyze-motion-precise.cjs
 */
const fs = require('fs')
const path = require('path')

const ROOT = 'E:/Heartflow/heartflow/project/frontend/src'

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

const files = walk(ROOT, [])
const decls = [] // {file, line, raw}
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const lines = s.split('\n')
  const re = /transition\s*:\s*([^;}]+)/g
  let m
  while ((m = re.exec(s))) {
    const line = s.slice(0, m.index).split('\n').length
    decls.push({ file: path.relative(ROOT, f).replace(/\\/g, '/'), line, raw: m[1].trim() })
  }
}

// 每段的时长字面量（含 var(--transition) 计数）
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

const durOf = (seg) => {
  const vm = seg.match(/var\(\s*--transition\s*\)/)
  if (vm) return 'VAR_TRANSITION'
  const dm = seg.match(/(\d*\.?\d+)(ms|s)\b/)
  if (!dm) return null
  return dm[2] === 's' ? Math.round(parseFloat(dm[1]) * 1000) + 'ms' : dm[1] + 'ms'
}

const counts = new Map()
const perFile = new Map()
for (const d of decls) {
  for (const seg of splitTop(d.raw)) {
    const dur = durOf(seg)
    if (dur === null) continue
    counts.set(dur, (counts.get(dur) || 0) + 1)
    if (!perFile.has(dur)) perFile.set(dur, new Map())
    perFile.get(dur).set(d.file, (perFile.get(dur).get(d.file) || 0) + 1)
  }
}

console.log(`transition 声明（vue/css）: ${decls.length}`)
console.log(`时长段合计: ${[...counts.values()].reduce((a, b) => a + b, 0)} / distinct ${counts.size}`)
console.log('--- 全量时长分布 ---')
for (const [k, v] of [...counts.entries()].sort((a, b) => {
  const na = parseInt(a[0]), nb = parseInt(b[0])
  if (isNaN(na) || isNaN(nb)) return b[1] - a[1]
  return na - nb
})) {
  const files = perFile.get(k)
  console.log(`  ${String(v).padStart(4)}  ${k}  [${files.size} files]`)
}
