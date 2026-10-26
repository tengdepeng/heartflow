// W2 精确失败归因（v5b）：元素 scopes 数组 -> 文件（scopeMap），
// 与「定义 .cls 的文件」取交集，定位精确组件文件；排除并发脏文件。
const { execSync } = require('child_process')
const fs = require('fs')
const d = require('./ui_probe_light_v5_scoped.json')
const scopeMap = require('./ui_probe_light_v5_scoped_scope.json')
const ROOT = 'E:/Heartflow/heartflow/project/frontend'
const SRCDIR = ROOT + '/src'

const status = execSync('git status --short', { cwd: 'E:/Heartflow' }).toString().split('\n').filter(Boolean).map(l => l.split(/\s+/).pop())
const dirty = new Set(status.map(f => f.replace('heartflow/project/frontend/src/', '')).filter(Boolean))
const isDirty = (f) => dirty.has(f.replace(SRCDIR + '/', ''))

const generic = new Set(['span', 'p', 'small', 'h3', 'div', 'i', 'b', 'strong', 'em', 'a'])
const clsSet = new Set()
for (const route of Object.keys(d)) for (const x of d[route]) if (x.wcagFail && x.cls && !generic.has(x.cls)) clsSet.add(x.cls)

const clsFiles = {}
for (const cls of clsSet) {
  let out = ''
  try { out = execSync(`grep -rl "\\.${cls}[ {,:>.]" src --include=*.vue`, { cwd: ROOT }).toString().trim() } catch (e) {}
  clsFiles[cls] = out.split('\n').filter(Boolean).map(f => f.replace(ROOT + '/', ''))
}

const fileMap = {}
for (const route of Object.keys(d)) {
  const sm = scopeMap[route] || {}
  for (const x of d[route]) {
    if (!x.wcagFail || !x.cls || generic.has(x.cls)) continue
    const cand = [...new Set((x.scopes || []).map(s => sm[s]).filter(Boolean))]
    let file
    if (clsFiles[x.cls] && clsFiles[x.cls].length === 1) {
      file = clsFiles[x.cls][0] // 唯一定义文件优先（最可靠）
    } else {
      const defining = cand.filter(f => clsFiles[x.cls] && clsFiles[x.cls].includes(f))
      file = defining[0] || cand[0] || (clsFiles[x.cls] && clsFiles[x.cls][0]) || null
    }
    if (!file || isDirty(file)) continue
    ;(fileMap[file] = fileMap[file] || []).push({
      route, cls: x.cls, ratio: x.ratio, color: x.color,
      opSelf: x.opSelf, opTotal: x.opTotal, bgColor: x.bgColor,
      isGlyph: x.isGlyph, text: x.text, need: x.need,
    })
  }
}

const files = Object.keys(fileMap).sort()
let total = 0
const byRoute = {}
for (const f of files) {
  total += fileMap[f].length
  for (const r of fileMap[f]) byRoute[r.route] = (byRoute[r.route] || 0) + 1
}
console.log(`=== PRECISE CLEAN failure map: ${files.length} files, ${total} failing elements ===\n`)
for (const f of files) {
  const recs = fileMap[f]
  console.log(`\n## ${f}  (${recs.length})`)
  for (const r of recs) {
    console.log(`   [${r.route}] .${r.cls} ratio=${r.ratio} need=${r.need} glyph=${r.isGlyph} op=${r.opSelf}/${r.opTotal} color=${r.color} bg=${r.bgColor} "${(r.text || '').slice(0, 12)}"`)
  }
}
console.log('\n=== by route ===')
for (const r of Object.keys(byRoute).sort((a, b) => byRoute[b] - byRoute[a])) console.log(`   ${r}: ${byRoute[r]}`)
fs.writeFileSync(ROOT + '/audit/_w2_attr_map.json', JSON.stringify(fileMap, null, 2))
console.log('\nwrote _w2_attr_map.json')
