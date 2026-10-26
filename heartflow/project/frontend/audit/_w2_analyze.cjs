// W2 residual analyzer: aggregate deep-probe violations to pick next batch.
const fs = require('fs')
const path = require('path')

const file = process.argv[2] || 'audit/ui_probe_deep_v3.json'
const d = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))

let total = 0, textN = 0, glyphN = 0, wcagText = 0
const byColor = {}      // declared fg color -> {text, glyph, wcagText}
const byColorWcag = {}  // declared fg color -> wcagFail count (all)
const byCls = {}        // cls -> count
const byRoute = {}      // route -> {text, glyph}

for (const route of Object.keys(d)) {
  const arr = Array.isArray(d[route]) ? d[route] : []
  byRoute[route] = { text: 0, glyph: 0 }
  for (const v of arr) {
    total++
    const isGlyph = !!v.isGlyph
    const col = v.color || 'unknown'
    const wcag = !!v.wcagFail
    if (isGlyph) { glyphN++; byRoute[route].glyph++ }
    else { textN++; byRoute[route].text++; if (wcag) wcagText++ }
    byColor[col] = byColor[col] || { text: 0, glyph: 0, wcagText: 0 }
    byColor[col].text += isGlyph ? 0 : 1
    byColor[col].glyph += isGlyph ? 1 : 0
    if (wcag) byColor[col].wcagText++
    byCls[v.cls || 'unknown'] = (byCls[v.cls || 'unknown'] || 0) + 1
  }
}

console.log('=== TOTALS ===')
console.log('total violations :', total)
console.log('text (non-glyph) :', textN, ' (wcagFail:', wcagText, ')')
console.log('glyph/decorative :', glyphN)
console.log('routes           :', Object.keys(d).length)

console.log('\n=== TOP 25 declared FG colors (by TEXT count) ===')
const cols = Object.entries(byColor).sort((a, b) => b[1].text - a[1].text)
for (const [c, o] of cols.slice(0, 25)) {
  console.log(`${String(o.text).padStart(4)} text | ${String(o.glyph).padStart(4)} glyph | ${String(o.wcagText).padStart(4)} wcag | ${c}`)
}

console.log('\n=== TOP 15 classes (by total count) ===')
const cls = Object.entries(byCls).sort((a, b) => b[1] - a[1])
for (const [c, n] of cls.slice(0, 15)) console.log(`${String(n).padStart(4)}  ${c}`)

console.log('\n=== Per-route TEXT / GLYPH ===')
for (const r of Object.keys(byRoute)) {
  console.log(`${String(byRoute[r].text).padStart(4)} text | ${String(byRoute[r].glyph).padStart(4)} glyph | ${r}`)
}
