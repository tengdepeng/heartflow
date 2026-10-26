#!/usr/bin/env node
/**
 * transition 声明盘点：时长 / 缓动 / 属性组合的碎片化分布。
 * 用法：node audit/analyze-motion.cjs
 */
const fs = require('fs')
const path = require('path')

const ROOT = 'E:/Heartflow/heartflow/project/frontend/src'

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p)
  }
  return out
}

const files = walk(ROOT, [])

// 时长令牌化判定：transition 属性值里出现的时长字面量
const DUR_RE = /(\d*\.?\d+)(m?s)\b/g
const EASE_RE = /\b(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier\([^)]*\))\b/g

let declCount = 0
const durCounts = new Map()   // '150ms' -> n
const easeCounts = new Map()  // 'ease' -> n
const propCounts = new Map()  // 'opacity' -> n
const multiCount = { single: 0, multi: 0 }
const dynamicVar = new Map()  // var(--transition) 等已有令牌消费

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

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const re = /transition\s*:\s*([^;}]+)/g
  let m
  while ((m = re.exec(s))) {
    declCount++
    const v = m[1].trim().replace(/\s+/g, ' ')
    const segs = splitTop(v)
    if (segs.length > 1) multiCount.multi++
    else multiCount.single++
    for (const seg of segs) {
      // 时长
      let dm
      DUR_RE.lastIndex = 0
      while ((dm = DUR_RE.exec(seg))) {
        // 归一化：s → ms（保留原始也计数）
        const raw = dm[1] + dm[2]
        const ms = dm[2] === 's' ? Math.round(parseFloat(dm[1]) * 1000) + 'ms' : raw
        durCounts.set(ms, (durCounts.get(ms) || 0) + 1)
      }
      // 缓动
      let em
      EASE_RE.lastIndex = 0
      while ((em = EASE_RE.exec(seg))) {
        easeCounts.set(em[1], (easeCounts.get(em[1]) || 0) + 1)
      }
      // 属性（段首标识符）
      const pm = seg.match(/^([a-zA-Z-]+)/)
      if (pm) propCounts.set(pm[1], (propCounts.get(pm[1]) || 0) + 1)
      // 已有令牌消费
      const vm = seg.match(/var\((--[a-zA-Z0-9_-]+)\)/)
      if (vm) dynamicVar.set(vm[1], (dynamicVar.get(vm[1]) || 0) + 1)
    }
  }
}

const totalDur = [...durCounts.values()].reduce((a, b) => a + b, 0)
console.log(`transition 声明: ${declCount}（单属性 ${multiCount.single} / 多属性 ${multiCount.multi}）`)
console.log(`时长字面量: ${totalDur} 处 / ${durCounts.size} 个不同值`)
console.log('--- 时长分布（归一化为 ms，前 25）---')
for (const [k, v] of [...durCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
  console.log(`  ${String(v).padStart(4)}  ${k}`)
}
console.log(`--- 缓动分布（${easeCounts.size} 个）---`)
for (const [k, v] of [...easeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
  console.log(`  ${String(v).padStart(4)}  ${k}`)
}
console.log('--- 被过渡的属性（前 15）---')
for (const [k, v] of [...propCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
  console.log(`  ${String(v).padStart(4)}  ${k}`)
}
console.log('--- 已用令牌的 transition ---')
for (const [k, v] of dynamicVar) console.log(`  ${String(v).padStart(4)}  var(${k})`)
