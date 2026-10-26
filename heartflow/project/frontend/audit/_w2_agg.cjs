const d = require('./ui_probe_light_v5_fresh.json')
const target = process.argv.slice(2).length ? process.argv.slice(2) : null
const agg = {}
for (const route of Object.keys(d)) {
  for (const x of d[route]) {
    if (!x.wcagFail || !x.cls) continue
    if (target && !target.includes(x.cls)) continue
    ;(agg[x.cls] = agg[x.cls] || []).push(x)
  }
}
const clsList = target || Object.keys(agg).sort((a, b) => agg[b].length - agg[a].length)
for (const cls of clsList) {
  const arr = agg[cls]
  if (!arr) continue
  // collect distinct colors and min ratio
  const colors = new Set()
  let minRatio = 99, minLin = 99
  for (const x of arr) {
    if (x.color) colors.add(x.color)
    if (typeof x.ratio === 'number') minRatio = Math.min(minRatio, x.ratio)
    if (typeof x.ratioLin === 'number') minLin = Math.min(minLin, x.ratioLin)
  }
  const sample = arr[0]
  console.log(`\n### .${cls}  (failing instances=${arr.length}, minRatio=${minRatio.toFixed(2)}, minLin=${minLin.toFixed(2)})`)
  console.log(`   colors: ${[...colors].slice(0, 6).join(', ')}`)
  console.log(`   sample route=${sample.route || ''} text="${(sample.text || '').slice(0, 24)}" opSelf=${sample.opSelf} opTotal=${sample.opTotal} bg=${sample.bgColor} isGlyph=${sample.isGlyph}`)
}
console.log(`\n=== total classes with failures: ${Object.keys(agg).length} ===`)
