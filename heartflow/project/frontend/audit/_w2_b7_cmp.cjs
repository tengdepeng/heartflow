const fs = require('fs')
const key = (r, it) => `${r}|${it.cls}|${(it.text||'').slice(0,24)}`
function load(f){ return JSON.parse(fs.readFileSync(f,'utf8')) }
for (const [beforeF, afterF, label] of [['_w2_b7after_deep.json','_w2_b7final_deep.json','DEEP'],['_w2_b7after_light.json','_w2_b7final_light.json','LIGHT']]) {
  const B = load(beforeF), A = load(afterF)
  const bs = new Map(), as = new Map()
  let bt=0, at=0
  for (const [r, items] of Object.entries(B)) for (const it of items) { if (it.wcagFail) { bt++; bs.set(key(r,it), it) } }
  for (const [r, items] of Object.entries(A)) for (const it of items) { if (it.wcagFail) { at++; as.set(key(r,it), it) } }
  const fixed = [...bs.keys()].filter(k => !as.has(k))
  const added = [...as.keys()].filter(k => !bs.has(k))
  console.log(`=== ${label} === before=${bt} after=${at} fixed=${fixed.length} added=${added.length}`)
  if (added.length) {
    console.log('-- 新增失败 --')
    for (const k of added.slice(0,40)) { const it = as.get(k); console.log('  ', k, 'ratio='+it.ratio, 'need='+it.need, 'color='+it.color, 'bg='+it.bgColor) }
  }
  const byCls = {}
  for (const k of fixed) { const c = k.split('|')[1]; byCls[c] = (byCls[c]||0)+1 }
  console.log('-- 修复分布 --', JSON.stringify(byCls))
}
