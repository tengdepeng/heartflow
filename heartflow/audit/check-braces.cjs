// 花括号配平检查（只查 <style> 块，避开模板插值与脚本字面量）
const fs = require('fs')
const path = require('path')
const SRC = 'E:/Heartflow/heartflow/project/frontend/src'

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

let bad = 0, checked = 0
for (const f of walk(SRC)) {
  const t = fs.readFileSync(f, 'utf8')
  const blocks = []
  if (f.endsWith('.css')) {
    blocks.push(t)
  } else {
    const re = /<style[^>]*>([\s\S]*?)<\/style>/gi
    let m
    while ((m = re.exec(t)) !== null) blocks.push(m[1])
  }
  for (const b of blocks) {
    checked++
    // 去掉注释与字符串
    const clean = b
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1')
      .replace(/'[^'\n]*'/g, "''")
      .replace(/"[^"\n]*"/g, '""')
    const open = (clean.match(/{/g) || []).length
    const close = (clean.match(/}/g) || []).length
    if (open !== close) {
      bad++
      if (bad <= 8) console.log(`  ❌ ${path.relative(SRC, f).split(path.sep).join('/')}  { ${open} vs } ${close}`)
    }
  }
}
console.log(bad === 0 ? `  ✅ 全部配平（检查 ${checked} 个样式块）` : `  异常 ${bad} 个样式块`)
