const fs = require('fs')
function load(p) { return JSON.parse(fs.readFileSync(p, 'utf8')) }
const b = load(process.argv[2])
const a = load(process.argv[3])
const route = process.argv[4] || 'garden'
const bArr = b[route] || [], aArr = a[route] || []
function key(v) { return `${v.cls}|${v.text}|${v.color}|${v.bgChain}|${v.fontSize}` }
const bKeys = new Set(bArr.map(key))
const added = aArr.filter(v => !bKeys.has(key(v)))
console.log(`route=${route}  before=${bArr.length} after=${aArr.length}  NEW(added)=${added.length}`)
for (const v of added) {
  console.log(JSON.stringify({ cls: v.cls, text: v.text, color: v.color, ratio: v.ratio, wcagFail: v.wcagFail, isGlyph: v.isGlyph, bgChain: v.bgChain, fontSize: v.fontSize, opSelf: v.opSelf }))
}
// also show removed for context
const aKeys = new Set(aArr.map(key))
const removed = bArr.filter(v => !aKeys.has(key(v)))
console.log(`REMOVED=${removed.length}`)
for (const v of removed.slice(0, 10)) console.log('  -', JSON.stringify({ cls: v.cls, text: v.text, color: v.color, ratio: v.ratio }))
