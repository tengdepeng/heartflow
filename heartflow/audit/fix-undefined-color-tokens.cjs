#!/usr/bin/env node
/**
 * 修复「无 fallback 且未定义」的语义色引用：
 *   var(--green)  → var(--success)  （#34d399，各处背景 rgba(52,211,153,*) 铁证）
 *   var(--yellow) → var(--warning)  （#f0c040，各处背景 rgba(240,192,64,*) 铁证）
 *   var(--red)    → var(--error)    （#ef4444，背景 rgba(239,68,68,*) 铁证）
 * 只替换无 fallback 的精确引用；var(--green-x) 之类前缀名不受影响。
 * 用法：node audit/fix-undefined-color-tokens.cjs [--dry]
 */
const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
const DRY = process.argv.includes('--dry')

const MAP = [
  [/var\(\s*--green\s*\)/g, '--success'],
  [/var\(\s*--yellow\s*\)/g, '--warning'],
  [/var\(\s*--red\s*\)/g, '--error'],
]

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p)
  }
  return out
}

let totalHits = 0
const files = walk(SRC, [])
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  let out = s
  let fileHits = 0
  for (const [re, target] of MAP) {
    out = out.replace(re, (m) => { fileHits++; return `var(${target})` })
  }
  if (fileHits === 0) continue
  totalHits += fileHits
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  if (DRY) {
    console.log(`[dry] ${rel}: ${fileHits} 处`)
  } else {
    fs.writeFileSync(f, out, 'utf8')
    console.log(`[fix] ${rel}: ${fileHits} 处`)
  }
}
console.log(DRY ? `---- dry 合计 ${totalHits} 处 ----` : `---- 已改写 ${totalHits} 处 ----`)
