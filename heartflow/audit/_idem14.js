// 第十四波幂等自检：对我方已改的 3 文件重放 mapLine，确认 0 二次改动。
const fs = require('fs')
const path = require('path')
const src = fs.readFileSync('audit/rewrite-color-tokens.cjs', 'utf8')
const a = src.indexOf('const SRC')
const b = src.indexOf('let total = 0')
const body = src.slice(a, b)
const factory = new Function('fs', 'path', body + '\nreturn { mapLine, VALUE_MAP }')
const { mapLine } = factory(fs, path)

const files = [
  'project/frontend/src/components/DeskSpaces.vue',
  'project/frontend/src/components/FloatingNavBar.vue',
  'project/frontend/src/views/Traditions.vue',
]
let total = 0
for (const rel of files) {
  const lines = fs.readFileSync(rel, 'utf8').split('\n')
  for (const ln of lines) {
    const r = mapLine(ln)
    if (r.hits > 0) {
      total += r.hits
      console.log('  二次改动:', rel, '|', ln.trim().slice(0, 90))
    }
  }
}
console.log(total === 0 ? '✅ 幂等：重放 0 处二次改动' : `❌ 幂等失败：${total} 处`)
