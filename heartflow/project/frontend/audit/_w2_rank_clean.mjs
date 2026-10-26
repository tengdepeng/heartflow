// Rank CLEAN-lane files by deep-theme wcagFail count, using live probe + scope map.
import fs from 'node:fs'

const all = JSON.parse(fs.readFileSync('audit/ui_probe_deep_v5.json', 'utf8'))
const scopeMaps = JSON.parse(fs.readFileSync('audit/ui_probe_deep_v5_scope.json', 'utf8'))
const assignedClean = JSON.parse(fs.readFileSync('audit/_w2_assigned_clean.json', 'utf8'))
const dirty = new Set(fs.readFileSync('audit/_w2_dirty_now.txt', 'utf8').split('\n').map(s => s.trim().toLowerCase().replace(/^.*?heartflow\/project\/frontend\//, '')).filter(Boolean))

// normalize assigned_clean ("components/X.vue" / "views/X.vue" -> "src/components/X.vue")
const cleanSet = new Set(assignedClean.map(s => ('src/' + s.replace(/^(src\/)?\.?\//, '')).toLowerCase()))

// scopeId -> file for each route
const failByFile = {} // file -> { count, classes:Set }
const unmap = []
for (const [route, fails] of Object.entries(all)) {
  const sm = scopeMaps[route] || {}
  for (const f of fails) {
    if (!f.wcagFail) continue
    const file = f.scope ? sm[f.scope] : null
    if (!file) { unmap.push(f); continue }
    const norm = file.replace(/\\/g, '/').toLowerCase().replace(/^.*?heartflow\/project\/frontend\//, '')
    if (!cleanSet.has(norm)) continue // not my lane (concurrent/dirty/other)
    if (dirty.has(norm)) continue
    const e = failByFile[norm] || (failByFile[norm] = { count: 0, classes: new Set(), ratios: [] })
    e.count++; e.classes.add(f.cls); e.ratios.push(f.ratio)
  }
}

const rows = Object.entries(failByFile).map(([file, e]) => ({ file, count: e.count, classes: [...e.classes].sort() }))
rows.sort((a, b) => b.count - a.count)
console.log(`CLEAN-lane deep WCAG fails -> ${rows.reduce((s, r) => s + r.count, 0)} across ${rows.length} files\n`)
for (const r of rows) {
  console.log(`${String(r.count).padStart(4)}  ${r.file}`)
  console.log(`        cls: ${r.classes.join(', ')}`)
}
console.log(`\n-- unmapped (scope null / no file): ${unmap.length} --`)
