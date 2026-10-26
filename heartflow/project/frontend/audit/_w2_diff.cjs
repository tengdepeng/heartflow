// W2 双探针 before/after 逐元素差分：确认「零新增违规类 + 逐条修复」+ 定位残留。
// 用法：node audit/_w2_diff.cjs <beforeProbe> <afterProbe> [tag]
const fs = require('fs')
const [,, beforeF, afterF, tag = 'X'] = process.argv
const B = JSON.parse(fs.readFileSync(beforeF, 'utf8'))
const A = JSON.parse(fs.readFileSync(afterF, 'utf8'))
const key = (r, it) => `${r}|${it.cls}|${(it.text || '').slice(0, 24)}|${it.color}|${it.bgColor}`

const bs = new Map(), as = new Map()
let bt = 0, at = 0
for (const [r, items] of Object.entries(B)) for (const it of items) { if (it.wcagFail) { bt++; bs.set(key(r, it), it) } }
for (const [r, items] of Object.entries(A)) for (const it of items) { if (it.wcagFail) { at++; as.set(key(r, it), it) } }

const fixed = [...bs.keys()].filter(k => !as.has(k))
const added = [...as.keys()].filter(k => !bs.has(k))
console.log(`=== ${tag} === before=${bt} after=${at} 修复=${fixed.length} 新增=${added.length}`)

if (added.length) {
  console.log('-- ⚠️ 新增失败（回退）--')
  for (const k of added.slice(0, 40)) {
    const it = as.get(k)
    console.log('  ', k, 'ratio=' + it.ratio, 'need=' + it.need, 'op=' + it.opTotal)
  }
}
// 按类聚合修复分布
const byCls = {}
for (const k of fixed) { const c = k.split('|')[1]; byCls[c] = (byCls[c] || 0) + 1 }
console.log('-- 修复分布（按类）--')
Object.entries(byCls).sort((a, b) => b[1] - a[1]).forEach(([c, n]) => console.log('  ', c.padEnd(26), n))

// 按路由聚合
const byRoute = {}
for (const k of fixed) { const r = k.split('|')[0]; byRoute[r] = (byRoute[r] || 0) + 1 }
console.log('-- 修复分布（按路由）--')
Object.entries(byRoute).sort((a, b) => b[1] - a[1]).forEach(([r, n]) => console.log('  ', r.padEnd(26), n))
