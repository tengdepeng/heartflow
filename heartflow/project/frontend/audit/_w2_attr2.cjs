// W2 双主题归因（CSS 定义所在文件为准 + scopeId 消歧）。
// 口径（报告 §八「归因工具的已知局限」）：
//   · scopeId 会把「无 scoped 样式的组件内元素」误归给外层 scoped 组件 ⇒ 不可单独采信；
//   · 类名跨文件重名会重复归属 ⇒ 需 scope 消歧。
//   本脚本：① 建「类名 → 定义文件集合」索引（扫所有 .vue/.css 的样式块）；
//   ② 对每个违规类：若 CSS 索引唯一命中 ⇒ 直接归属；多命中 ⇒ 用 scopeMap 消歧；
//      scopeMap 也不唯一或缺失 ⇒ 标 *AMBIG（不作为目标）。
// 用法：node audit/_w2_attr2.cjs <probeJson> <scopeJson> <dirtyList> <tag>
const fs = require('fs')
const path = require('path')

const FRONT = 'E:/Heartflow/heartflow/project/frontend'
const SRC = path.join(FRONT, 'src')
const [,, probeF, scopeF, dirtyF, tag = 'X'] = process.argv
const probe = JSON.parse(fs.readFileSync(probeF, 'utf8'))
const scope = JSON.parse(fs.readFileSync(scopeF, 'utf8'))
const dirty = new Set(fs.readFileSync(dirtyF, 'utf8').split('\n').map(s => s.trim()).filter(Boolean))

// ① CSS 类名索引
const files = []
;(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(vue|css)$/.test(e.name)) files.push(p)
  }
})(SRC)
const clsIndex = new Map()
const SEL = /\.(-?[_a-zA-Z][\w-]*)/g
for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const txt = fs.readFileSync(f, 'utf8')
  const blocks = []
  if (/\.css$/.test(f)) blocks.push(txt)
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g
  let m
  while ((m = re.exec(txt))) blocks.push(m[1])
  for (const b of blocks) {
    let mm; SEL.lastIndex = 0
    while ((mm = SEL.exec(b))) {
      const c = mm[1]
      if (!clsIndex.has(c)) clsIndex.set(c, new Set())
      clsIndex.get(c).add(rel)
    }
  }
}

// ② 归因
const agg = new Map()
let total = 0, resolved = 0, ambigN = 0
for (const [route, items] of Object.entries(probe)) {
  for (const it of items) {
    if (!it.wcagFail) continue
    total++
    const cls = it.cls
    const cand = clsIndex.get(cls)
    if (!cand || cand.size === 0) continue
    const clean = [...cand].filter(c => !dirty.has(c))
    if (clean.length === 0) continue
    let chosen = null
    if (clean.length === 1) chosen = clean[0]
    else {
      const sm = scope[route] || {}
      const hit = new Set()
      for (const k of Object.keys(sm)) {
        const rel = sm[k].replace(/.*frontend[\\/]src[\\/]/, '')
        if (clean.includes(rel)) hit.add(rel)
      }
      // scope 命中可能多个（多个组件同名类），再用该 route 的 probe items 反查
      const scopeHits = new Set()
      for (const it2 of items) {
        if (it2.cls !== cls || !it2.scope) continue
        const rel = (sm[it2.scope] || '').replace(/.*frontend[\\/]src[\\/]/, '')
        if (rel && clean.includes(rel)) scopeHits.add(rel)
      }
      if (scopeHits.size === 1) chosen = [...scopeHits][0]
      else if (scopeHits.size > 1) chosen = '*AMBIG:' + [...scopeHits].sort().join('|')
      else chosen = '*AMBIG:' + clean.sort().join('|')
    }
    if (chosen.startsWith('*AMBIG:')) { ambigN++; continue }
    resolved++
    if (!agg.has(chosen)) agg.set(chosen, { n: 0, cls: {}, routes: new Set() })
    const a = agg.get(chosen)
    a.n++; a.routes.add(route); a.cls[cls] = (a.cls[cls] || 0) + 1
  }
}
console.log(`[${tag}] 总 wcagFail ${total} | 归属到 CLEAN 文件 ${resolved} | 歧义剔除 ${ambigN}`)
const list = [...agg.entries()].sort((a, b) => b[1].n - a[1].n)
for (const [f, a] of list) {
  const top = Object.entries(a.cls).sort((x, y) => y[1] - x[1]).slice(0, 7).map(([c, n]) => `${c}:${n}`).join(' ')
  console.log(String(a.n).padStart(4), f.padEnd(44), [...a.routes].join(',').padEnd(16), top)
}
