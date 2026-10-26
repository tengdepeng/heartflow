#!/usr/bin/env node
/** 幂等检验：对本波我方改动文件重跑改写逻辑，期望 0 命中。
 *  ⚠️ 不能用全树 --dry 代替：全树 dry 会跳过(dirty)我方文件 ⇒ 假 0。
 */
const fs = require('fs'), path = require('path')
const M = require('./rewrite-rgba-base-tokens.cjs')
const list = fs.readFileSync(path.join(__dirname, '_wave12_my_files.txt'), 'utf8')
  .split('\n').map((s) => s.trim()).filter(Boolean)

let files = 0, hits = 0, sample = []
for (const rel of list) {
  const abs = path.join('E:/Heartflow', rel)
  if (!fs.existsSync(abs)) { console.log('  ❌ 文件不存在:', rel); continue }
  const isVue = abs.endsWith('.vue')
  const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/)
  let inStyle = false
  for (const line of lines) {
    if (/^\s*(\/\*|\*)/.test(line)) continue
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      if (!inStyle) continue
    }
    const r = M.mapLine(line)
    if (r.hits > 0) { hits += r.hits; if (sample.length < 5) sample.push(rel.split('/').pop() + ': ' + line.trim().slice(0, 90)) }
  }
  files++
}
console.log(`幂等检验：扫描 ${files} 个我方文件 ⇒ 残留可替换 ${hits} 处`)
for (const s of sample) console.log('   ', s)
process.exit(hits === 0 ? 0 : 1)
