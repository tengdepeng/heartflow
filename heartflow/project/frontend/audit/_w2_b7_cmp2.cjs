const fs = require('fs')
const load = f => JSON.parse(fs.readFileSync(f,'utf8'))
for (const [bf, af, label] of [['_w2_b7after_deep.json','_w2_b7final_deep.json','DEEP'],['_w2_b7after_light.json','_w2_b7final_light.json','LIGHT']]) {
  const B = load(bf), A = load(af)
  const cnt = (D) => { const m = new Map(); for (const [r,items] of Object.entries(D)) for (const it of items) if (it.wcagFail) { const k=r+'|'+it.cls; m.set(k,(m.get(k)||0)+1) } return m }
  const bc = cnt(B), ac = cnt(A)
  const up = [], down = []
  for (const [k,v] of ac) { const p = bc.get(k)||0; if (v>p) up.push([k,p,v]) }
  for (const [k,v] of bc) { const p = ac.get(k)||0; if (v>p) down.push([k,v,p]) }
  console.log(`=== ${label} === 计数上升 ${up.length} 项 / 计数下降 ${down.length} 项`)
  for (const [k,p,v] of up) console.log('  ↑', k, p, '->', v)
}
