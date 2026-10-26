const { execSync } = require('child_process')
const d = require('./ui_probe_light_v5_fresh.json')
const ROOT = 'E:/Heartflow/heartflow/project/frontend'
const SRCDIR = ROOT + '/src'

const status = execSync('git status --short', { cwd: 'E:/Heartflow' }).toString().split('\n').filter(Boolean).map(l => l.split(/\s+/).pop())
const dirty = new Set(status.map(f => f.replace('heartflow/project/frontend/src/', '')))

const generic = new Set(['span', 'p', 'small', 'h3', 'div', 'i', 'b', 'strong', 'em', 'a'])
const clsSet = new Set()
for (const r of Object.keys(d)) for (const x of d[r]) if (x.wcagFail && x.cls && !generic.has(x.cls)) clsSet.add(x.cls)

const clsFiles = {}
for (const cls of clsSet) {
  let out = ''
  try { out = execSync(`grep -rl "\\.${cls}[ {,:>.]" src --include=*.vue`, { cwd: ROOT }).toString().trim() } catch (e) {}
  const files = out.split('\n').filter(Boolean).map(f => f.replace(ROOT + '/', ''))
  clsFiles[cls] = files
}

const fileMap = {}
for (const [cls, files] of Object.entries(clsFiles)) {
  for (const f of files) {
    if (dirty.has(f)) continue
    ;(fileMap[f] = fileMap[f] || new Set()).add(cls)
  }
}

const cleanFiles = Object.keys(fileMap).sort()
let totalClean = 0
for (const f of cleanFiles) {
  const n = fileMap[f].size
  totalClean += n
  console.log(`${f}  (${n})  ${[...fileMap[f]].join(', ')}`)
}
console.log('\n=== CLEAN files:', cleanFiles.length, ' CLEAN failing classes:', totalClean, ' ===')
console.log('=== DIRTY files skipped:', [...new Set([].concat(...Object.values(clsFiles).filter(f => f.some(x => dirty.has(x))))).filter(f => dirty.has(f))].length, '===')
