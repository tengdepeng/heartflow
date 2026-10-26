// Scan clean (ownable) .vue files for remaining accent-as-text forms.
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const cwd = process.cwd()
// dirty set read from precomputed file (git run outside node to avoid cmd.exe issues)
const dirty = new Set(
  fs.readFileSync(path.join(cwd, 'audit', '_w2_dirty.txt'), 'utf8')
    .split('\n').map(x => x.trim()).filter(Boolean)
)

function walk(d) {
  let r = []
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f)
    const s = fs.statSync(p)
    if (s.isDirectory()) r = r.concat(walk(p))
    else if (f.endsWith('.vue')) r.push(p)
  }
  return r
}

const files = walk(path.join(cwd, 'src'))
const forms = {
  'color: var(--accent)': /color:\s*var\(--accent\)/,
  'color: var(--accent-rgb)': /color:\s*var\(--accent-rgb\)/,
  'fill: var(--accent)': /fill:\s*var\(--accent\)/,
  'stroke: var(--accent)': /stroke:\s*var\(--accent\)/,
  'rgba(var(--accent-rgb)': /rgba\(\s*var\(--accent-rgb\)/,
  'other var(--accent)': /[^a-zA-Z-]var\(--accent\)/,
  'var(--accent-rgb) bare': /var\(--accent-rgb\)/,
}
const cleanHits = {}, dirtyFiles = new Set()
let cleanCount = 0
for (const f of files) {
  const rel = f.replace(/\\/g, '/').replace(/^.*?\/src\//, 'src/')
  if (dirty.has(rel)) { dirtyFiles.add(rel); continue }
  cleanCount++
  const txt = fs.readFileSync(f, 'utf8')
  for (const k in forms) { if (forms[k].test(txt)) (cleanHits[k] = cleanHits[k] || []).push(rel) }
}
console.log('total .vue scanned :', files.length)
console.log('clean (ownable)    :', cleanCount)
console.log('dirty (concurrent) :', dirtyFiles.size)
console.log('\n=== remaining accent-as-text forms in CLEAN files ===')
for (const k of Object.keys(forms)) {
  const n = (cleanHits[k] || []).length
  console.log(`${String(n).padStart(4)} files | ${k}`)
  if (n && n <= 12) console.log('        ', (cleanHits[k] || []).join(', '))
}
