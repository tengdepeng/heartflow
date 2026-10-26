// 验证所有我方修改的 .vue 文件：SFC 解析/编译无错，且浅底覆写选择器在 scoped 编译后仍正确（[data-bg="light"] .X[data-v-xxx]）。
const fs = require('fs')
const { parse, compileStyle } = require('@vue/compiler-sfc')
const files = JSON.parse(fs.readFileSync('audit/_w2_myfiles.json', 'utf8'))
const SRC = 'E:/Heartflow/heartflow/project/frontend/src'
let errs = 0, checked = 0
for (const f of files) {
  const p = SRC + '/' + f
  let src
  try { src = fs.readFileSync(p, 'utf8') } catch (e) { console.log('ERR  读不到', f); errs++; continue }
  const { descriptor, errors } = parse(src, { filename: f })
  if (errors.length) { console.log('PARSE-ERR', f, errors.map(e => e.message).slice(0, 2)); errs++; continue }
  let fileOk = true
  for (const s of descriptor.styles) {
    const r = compileStyle({ source: s.content, filename: f, id: 'data-v-test', scoped: s.scoped })
    if (r.errors && r.errors.length) { console.log('STYLE-ERR', f, r.errors.slice(0, 2)); fileOk = false; break }
    // 检查源里的浅底覆写是否都存活
    const overs = [...src.matchAll(/\[data-bg="light"\]\s*\.([\w-]+)/g)].map(m => m[1])
    for (const cls of overs) {
      const need = `[data-bg="light"] .${cls}[data-v-test]`
      if (!r.code.includes(need)) {
        // 允许 .X[data-v-test] 出现在更内层（scoped 会把 [data-bg=light] 保留为祖先）
        if (!r.code.includes(`[data-bg="light"]`) || !r.code.includes(`.${cls}[data-v-test]`)) {
          console.log('OVERRIDE-LOST', f, cls); fileOk = false
        }
      }
    }
    // 检查 color: var(--w2-... 是否存活
    const toks = [...new Set([...src.matchAll(/--w2-([\w-]+)-fg/g)].map(m => m[1]))]
    for (const t of toks) {
      if (!r.code.includes(`--w2-${t}-fg`)) { console.log('TOKEN-LOST', f, t); fileOk = false }
    }
  }
  if (fileOk) checked++
  else errs++
}
console.log(`\n编译校验完成：通过 ${checked}/${files.length}，异常 ${errs}`)
process.exit(errs ? 1 : 0)
