// Compare before/after probe JSONs per route: flag any route whose text or wcag count INCREASED.
const fs = require('fs')
function load(p) {
  const d = JSON.parse(fs.readFileSync(p, 'utf8'))
  const out = {}
  for (const r of Object.keys(d)) {
    const a = Array.isArray(d[r]) ? d[r] : []
    let text = 0, glyph = 0, wcag = 0
    for (const v of a) { if (v.isGlyph) glyph++; else text++; if (v.wcagFail) wcag++ }
    out[r] = { text, glyph, wcag }
  }
  return out
}
const before = load(process.argv[2])
const after = load(process.argv[3])
const routes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
let regress = 0, improved = 0
console.log('route'.padEnd(20), 'textΔ'.padStart(8), 'wcagΔ'.padStart(8), 'glyphΔ'.padStart(8))
for (const r of routes.sort()) {
  const b = before[r] || { text: 0, glyph: 0, wcag: 0 }
  const a = after[r] || { text: 0, glyph: 0, wcag: 0 }
  const dt = a.text - b.text, dw = a.wcag - b.wcag, dg = a.glyph - b.glyph
  const flag = (dt > 0 || dw > 0) ? '  <-- REGRESS' : ''
  if (dt > 0 || dw > 0) regress++
  if (dt < 0) improved++
  if (dt !== 0 || dw !== 0) console.log(r.padEnd(20), String(dt).padStart(7), String(dw).padStart(8), String(dg).padStart(8), flag)
}
console.log('\nroutes improved:', improved, '| routes regressed:', regress)
