// z-index 归并风险评估：同文件内同档多值 ⇒ 相对关系可能变化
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
function tier(v) {
  if (v <= 0) return 'base'
  if (v === 1) return 'raised'
  if (v < 100) return 'local'
  if (v < 1000) return 'panel'
  if (v < 2000) return 'dialog'
  if (v < 10000) return 'overlay'
  return 'toast'
}

const items = []
for (const f of walk(SRC)) {
  const rel = path.relative(SRC, f).split(path.sep).join('/')
  const lines = fs.readFileSync(f, 'utf8').split('\n')
  lines.forEach((L, i) => {
    const m = /z-index\s*:\s*(-?\d+)/.exec(L)
    if (!m) return
    let sel = i, g = 0
    while (sel > 0 && !lines[sel].includes('{') && g++ < 6) sel--
    items.push({ v: +m[1], sel: (lines[sel] || '').trim().slice(0, 42), f: rel, l: i + 1 })
  })
}

const byFile = {}
items.forEach((x) => { (byFile[x.f] ||= []).push(x) })

const risk = []
for (const [f, arr] of Object.entries(byFile)) {
  const tiers = {}
  arr.forEach((x) => { (tiers[tier(x.v)] ||= []).push(x) })
  for (const [t, g] of Object.entries(tiers)) {
    const vs = [...new Set(g.map((x) => x.v))]
    if (vs.length > 1) risk.push({ f, tier: t, vs, items: g })
  }
}

console.log('同文件内同档多值的文件: ' + risk.length + ' 个')
console.log('（这些文件里，归并后原本有先后关系的两个元素会变成同层）\n')
risk.slice(0, 15).forEach((r) => {
  console.log('  ' + r.f + '  [' + r.tier + ']  值: ' + r.vs.join(','))
  r.items.slice(0, 5).forEach((x) => console.log('      z:' + x.v + '  ' + x.sel))
  console.log('')
})
