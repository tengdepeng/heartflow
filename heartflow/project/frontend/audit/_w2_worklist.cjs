// 生成每文件修复工作单：探针实测数据 + 源文件里该类的实际 CSS 规则文本。
// 用法：node audit/_w2_worklist.cjs <groupName> <file1> [file2 ...]
const fs = require('fs')
const path = require('path')
const map = require('./_w2_attr_map3.json')
const SRC = 'E:/Heartflow/heartflow/project/frontend/src'

const [,, group, ...files] = process.argv
if (!group || !files.length) { console.error('usage: node _w2_worklist.cjs <group> <file...>'); process.exit(1) }

// 取出该类在源文件里的 CSS 规则片段
function ruleOf(file, cls) {
  const p = path.join(SRC, file)
  if (!fs.existsSync(p)) return '(文件不存在)'
  const txt = fs.readFileSync(p, 'utf8')
  const re = new RegExp('\\.' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])', 'g')
  const out = []
  let m, n = 0
  while ((m = re.exec(txt)) && n < 2) {
    const i = m.index
    let start = txt.lastIndexOf('}', i)
    start = start === -1 ? 0 : start + 1
    let end = txt.indexOf('}', i)
    if (end === -1) end = Math.min(txt.length, i + 300)
    const frag = txt.slice(start, end + 1).trim()
    // 只保留 style 块内的片段
    if (frag.includes('{') && frag.length < 700) { out.push(frag); n++ }
    else if (out.length === 0) { out.push(frag.slice(0, 400)); n++ }
  }
  return out.length ? out.join('\n   …\n   ') : '(未在 .vue 内找到 .cls 选择器 —— 可能在共享 .css 或由父组件继承)'
}

const lines = []
lines.push(`# W2 第十批-C 修复工作单 · ${group}\n`)
lines.push(`> 通用规则（务必逐条遵守）：\n`)
lines.push(`> 1. **只改本工作单列出的文件**，不要碰任何其他文件（其余为并发脏文件，严禁触碰）。\n`)
lines.push(`> 2. **只改浅底**：深底必须逐字节不变。\n`)
lines.push(`> 3. 修法二选一：\n`)
lines.push(`>    (a) 元素自带 \`opacity: X\`（X < 0.75）且文字色是继承/深墨 ⇒ **不动 color，只加浅底覆写**：\n`)
lines.push(`>        \`\`\`css\n[data-bg="light"] .cls { opacity: 0.75; }\n\`\`\`\n`)
lines.push(`>        （基线 \`opacity\` 保持原值不动，深底不变；浅底提到 0.75）\n`)
lines.push(`>    (b) 规则里写死了偏浅的 \`color\` ⇒ 改用组件级令牌 + 浅底后代选择器翻深：\n`)
lines.push(`>        \`\`\`css\n.cls { color: var(--<前缀>-<类名>-fg, <原色>); }\n[data-bg="light"] .cls { --<前缀>-<类名>-fg: <深色>; }\n\`\`\`\n`)
lines.push(`>        （fallback 就是原色 ⇒ 深底逐字节不变）\n`)
lines.push(`> 4. **浅底覆写必须用后代选择器** \`[data-bg="light"] .cls\`（裸选择器会被编译成 \`[data-v-xxx]\` 永不匹配）。\n`)
lines.push(`> 5. 令牌前缀用类名本身避免冲突，例如 \`.tlp-chip-x\` ⇒ \`--tlp-chip-x-fg\`。\n`)
lines.push(`> 6. **不要改全局令牌**（design-tokens.css / stores/style.ts 已在第十批-B 收编，勿动）。\n`)
lines.push(`> 7. 不要改 \`:root\`（深底）值，不要改深底专属规则，不要删改现有注释语义。\n`)
lines.push(`> 8. 若某类的实际规则与本单描述**不一致**（例如颜色已不是所列值），**不要猜**：跳过该类并在最终报告里列出。\n`)
lines.push(`> 9. **不要 git add / 不要 commit**，只改文件；提交由主理人统一执行。\n`)
lines.push(`> 10. 改完自查：\`grep -n "data-bg=\\"light\\"" <file>\` 应能看到你新增的覆写块。\n`)

let total = 0
for (const file of files) {
  const recs = map[file]
  if (!recs) { lines.push(`\n## ${file}\n\n（当前归因地图中无该文件记录 —— 跳过，不要凭猜测改动）\n`); continue }
  const byCls = {}
  for (const r of recs) {
    const k = r.cls
    if (!byCls[k]) byCls[k] = { n: 0, ratio: r.ratio, need: r.need, color: r.color, op: r.opSelf, opT: r.opTotal, bg: r.bgColor, glyph: r.isGlyph, routes: new Set() }
    byCls[k].n++; byCls[k].routes.add(r.route)
  }
  lines.push(`\n## ${file}   （失败元素 ${recs.length}）\n`)
  for (const [cls, v] of Object.entries(byCls)) {
    total += v.n
    lines.push(`\n### .${cls}  ×${v.n}  路由:${[...v.routes].join(',')}`)
    lines.push(`- 实测：color=${v.color}  opacity=${v.op}  祖先opacity乘积=${v.opT}  底色=${v.bg}  ratio=${v.ratio}  门槛=${v.need}  纯符号=${v.glyph}`)
    lines.push(`- 源文件现有规则：\n\`\`\`css\n   ${ruleOf(file, cls)}\n   \`\`\``)
  }
}
lines.push(`\n---\n本工作单失败元素合计：${total}\n`)
const out = `E:/Heartflow/heartflow/project/frontend/audit/_w2_worklist_${group}.md`
fs.writeFileSync(out, lines.join('\n'))
console.log('written:', out, '| elements:', total)
