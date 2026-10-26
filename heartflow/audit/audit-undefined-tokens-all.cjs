#!/usr/bin/env node
/**
 * 全站「无 fallback 且未定义」自定义属性引用审计（不限 --hf-*）。
 * 定义来源：静态声明（--x:）/ setProperty('--x') / Vue 样式对象键 '--x':。
 * 用法：node audit/audit-undefined-tokens-all.cjs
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

// ---- 收集所有定义 ----
const defined = new Set()
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  for (const m of s.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) defined.add(m[1])
  for (const m of s.matchAll(/setProperty\(\s*['"](--[a-zA-Z0-9_-]+)['"]/g)) defined.add(m[1])
  for (const m of s.matchAll(/['"](--[a-zA-Z0-9_-]+)['"]\s*:/g)) defined.add(m[1])
}

// ---- 收集无 fallback 引用 ----
const missing = new Map()
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  for (const m of s.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
    const name = m[1]
    if (defined.has(name)) continue
    if (!missing.has(name)) missing.set(name, new Map())
    const rel = path.relative(ROOT, f).replace(/\\/g, '/')
    missing.get(name).set(rel, (missing.get(name).get(rel) || 0) + 1)
  }
}

const totalUses = [...missing.values()].reduce((a, fm) => a + [...fm.values()].reduce((x, y) => x + y, 0), 0)
console.log(`全站无 fallback 且未定义的自定义属性引用: ${missing.size} 个 / ${totalUses} 处`)
for (const [name, fm] of [...missing.entries()].sort((a, b) => b[1].size - a[1].size)) {
  const n = [...fm.values()].reduce((x, y) => x + y, 0)
  console.log(`  ${name} × ${n}  [${fm.size} files]`)
  for (const [f, c] of [...fm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)) {
    console.log(`      ${String(c).padStart(2)}× ${f}`)
  }
}
