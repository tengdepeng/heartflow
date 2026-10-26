// W2 浅底归因：浅底探针 items 不带 scopeId ⇒ 用「类名 → CSS 定义所在文件」反查。
// 口径说明（报告 §八已载明）：类名跨文件重名会重复归属，故以「CSS 定义所在文件」为准，
// 且对多文件命中的类标注歧义标记（*），此类不作为本批目标。
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const FRONT = 'E:/Heartflow/heartflow/project/frontend'
const SRC = path.join(FRONT, 'src')
const [,, probeF, scopeF, dirtyF, tag = 'L'] = process.argv
const probe = JSON.parse(fs.readFileSync(probeF, 'utf8'))
const scope = JSON.parse(fs.readFileSync(scopeF, 'utf8'))
const dirty = new Set(fs.readFileSync(dirtyF, 'utf8').split('\n').map(s => s.trim()).filter(Boolean))

// ① 建「类名 → 文件集合」索引：扫所有 .vue/.css 的样式块，取 `.cls {` 形式的选择器类名。
const files = []
;(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(vue|css)$/.test(e.name)) files.push(p)
  }
})(SRC)

const clsIndex = new Map() // cls -> Set(relPath)
const SEL = /\.(-?[_a-zA-Z][\w-]*)/g
for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const txt = fs.readFileSync(f, 'utf8')
  // 只取样式区（<style ...> ... </style> 或 .css 全文）
  const blocks = []
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g
  let m
  while ((m = re.exec(txt))) blocks.push(m[1])
  if (/\.css$/.test(f)) blocks.push(txt)
  for (const b of blocks) {
    let mm
    SEL.lastIndex = 0
    while ((mm = SEL.exec(b))) {
      const c = mm[1]
      if (!clsIndex.has(c)) clsIndex.set(c, new Set())
      clsIndex.get(c).add(rel)
    }
  }
}

// ② 归因
const agg = new Map()
let total = 0, resolved = 0
for (const [route, items] of Object.entries(probe)) {
  for (const it of items) {
    if (!it.wcagFail) continue
    total++
    const cls = it.cls
    let candidates = clsIndex.get(cls)
    let via = 'css'
    if (!candidates || candidates.size === 0) {
      // 退回 scopeId（浅底没有 scope 字段时无法用）——跳过
      continue
    }
    const clean = [...candidates].filter(c => !dirty.has(c))
    if (clean.length === 0) continue
    resolved++
    // 多文件命中 → 歧义：若深底同 cls 的 scope 归属唯一，取之
    let chosen = null
    if (clean.length === 1) chosen = clean[0]
    else {
      // 用深底 scopeMap 反查该 cls 在该 route 的归属
      const sm = scope[route] || {}
      for (const it2 of (probe[route] || [])) void it2
      chosen = null
      // 在深底 scopeMap 里找 cls 对应的 scope→file
      const deepProbe = JSON.parse(fs.readFileSync(path.join(FRONT, 'audit/ui_probe_deep_v4.json'), 'utf8'))
      const dItems = (deepProbe[route] || []).filter(x => x.cls === cls && x.scope)
      const files2 = new Set(dItems.map(x => sm[x.scope]).filter(Boolean).map(f => f.replace(/.*frontend[\\/]src[\\/]/, '')))
      const cleanHit = [...files2].filter(c => clean.includes(c))
      if (cleanHit.length === 1) chosen = cleanHit[0]
      else if (cleanHit.length > 1) chosen = cleanHit.sort().join('|')
      else {
        // 歧义：标 * 前缀，不作为目标
        chosen = '*AMBIG:' + clean.sort().join('|')
      }
    }
    if (!agg.has(chosen)) agg.set(chosen, { n: 0, cls: {}, routes: new Set(), ambig: chosen.startsWith('*') })
    const a = agg.get(chosen)
    a.n++; a.routes.add(route); a.cls[cls] = (a.cls[cls] || 0) + 1
  }
}
console.log(`[${tag}] 总 wcagFail ${total} | 归到 CLEAN 文件 ${resolved}`)
const list = [...agg.entries()].filter(([, a]) => !a.ambig).sort((a, b) => b[1].n - a[1].n)
console.log(`--- [${tag}] CLEAN 归因（歧义已剔除）---`)
for (const [f, a] of list) {
  const top = Object.entries(a.cls).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([c, n]) => `${c}:${n}`).join(' ')
  console.log(String(a.n).padStart(4), f.padEnd(44), [...a.routes].join(',').padEnd(16), top)
}
const amb = [...agg.entries()].filter(([, a]) => a.ambig)
if (amb.length) {
  console.log(`--- 歧义类（未计入）${amb.length} 组 ---`)
  for (const [f, a] of amb.slice(0, 12)) console.log(String(a.n).padStart(4), f.slice(0, 70))
}
