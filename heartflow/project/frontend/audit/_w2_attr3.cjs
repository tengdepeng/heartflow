// W2 精确归因 v2：单遍扫描 .vue/.css 抽取类选择器定义集，
// 唯一定义文件直接采纳；多定义用 scope 交集消歧；零定义则跳过（不猜）。
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const ROOT = 'E:/Heartflow/heartflow/project/frontend'
const SRCDIR = ROOT + '/src'
const d = require('./ui_probe_light_v5_scoped.json')
const scopeMap = require('./ui_probe_light_v5_scoped_scope.json')

const status = execSync('git status --short', { cwd: 'E:/Heartflow' }).toString().split('\n').filter(Boolean).map(l => l.split(/\s+/).pop())
const dirty = new Set(status.map(f => f.replace('heartflow/project/frontend/src/', '')).filter(Boolean))
const isDirty = (f) => dirty.has(f.replace(SRCDIR + '/', ''))

const generic = new Set(['span', 'p', 'small', 'h3', 'div', 'i', 'b', 'strong', 'em', 'a'])
const clsSet = new Set()
for (const route of Object.keys(d)) for (const x of d[route]) if (x.wcagFail && x.cls && !generic.has(x.cls)) clsSet.add(x.cls)

// ---- 单遍扫描：收集每个文件里出现的所有 ".cls" 选择器 ----
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name).replace(/\\/g, '/')
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}
const files = walk(SRCDIR)
const defFiles = {} // cls -> [files]
for (const f of files) {
  let txt = ''
  try { txt = fs.readFileSync(f, 'utf8') } catch (e) { continue }
  const seen = new Set()
  const re = /\.([A-Za-z_][A-Za-z0-9_-]*)/g
  let m
  while ((m = re.exec(txt))) {
    const c = m[1]
    if (!clsSet.has(c) || seen.has(c)) continue
    seen.add(c)
    ;(defFiles[c] = defFiles[c] || []).push(f.replace(SRCDIR + '/', ''))
  }
}

// ---- 归因 ----
const fileMap = {}
let skipped = 0
for (const route of Object.keys(d)) {
  const sm = scopeMap[route] || {}
  for (const x of d[route]) {
    if (!x.wcagFail || !x.cls || generic.has(x.cls)) continue
    const defs = defFiles[x.cls] || []
    if (!defs.length) { skipped++; continue }           // 定义在扫描范围外 → 不猜
    let file
    if (defs.length === 1) file = defs[0]
    else {
      const cand = [...new Set((x.scopes || []).map(s => sm[s]).filter(Boolean))]
      const hit = cand.filter(f => defs.includes(f))
      file = hit[0] || null
      if (!file) { skipped++; continue }                 // 多定义且 scope 无法消歧 → 跳过
    }
    if (isDirty(file)) continue
    ;(fileMap[file] = fileMap[file] || []).push({
      route, cls: x.cls, ratio: x.ratio, color: x.color,
      opSelf: x.opSelf, opTotal: x.opTotal, bgColor: x.bgColor,
      isGlyph: x.isGlyph, text: x.text, need: x.need,
    })
  }
}

const list = Object.keys(fileMap).sort()
let total = 0
for (const f of list) total += fileMap[f].length
console.log(`=== CLEAN 可编辑失败地图: ${list.length} 文件 / ${total} 元素（跳过无法归因 ${skipped}） ===\n`)
for (const f of list) {
  const recs = fileMap[f]
  const byCls = {}
  for (const r of recs) { const k = r.cls; (byCls[k] = byCls[k] || { n: 0, ratio: r.ratio, color: r.color, bg: r.bgColor, op: r.opSelf, routes: new Set() }); byCls[k].n++; byCls[k].routes.add(r.route) }
  const detail = Object.entries(byCls).map(([c, v]) => `${c}×${v.n}[${v.color}|${v.bg}|op${v.op}|r${v.ratio}]`).join('  ')
  console.log(`${String(recs.length).padStart(3)}  ${f}\n      ${detail}`)
}
fs.writeFileSync(ROOT + '/audit/_w2_attr_map3.json', JSON.stringify(fileMap, null, 2))
console.log('\nwrote _w2_attr_map3.json')
