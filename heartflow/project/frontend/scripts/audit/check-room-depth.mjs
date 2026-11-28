#!/usr/bin/env node
// ============================================================
// 房间完善深度审计（静态门禁）
// ------------------------------------------------------------
// 逐路由评估「房间完善深度」，识别空壳 / 薄委托失真 / 占位堆积。
// 评分计入「视图 + 直接引用的本地子组件」子树——项目大量房间采用
// 薄委托架构（视图仅壳 + 若干 Panel），只看视图行数会严重低估深度。
//
// 两个历史坑已规避：
//   ① 模板切片用 lastIndexOf('</template>')：嵌套 slot 的首个闭合标签
//      会把模板截到几十行，导致 interactions/vFor 恒 0 的假象。
//   ② 逻辑外置到 composable/module 的房间（如 knowledge-graph）视图很短，
//      score 低但非空壳——此类需人工精读模块引擎，脚本不据此判失败。
//
// 用法：node scripts/audit/check-room-depth.mjs [--json <path>] [--gate]
//   --json   写出逐房间明细 JSON（默认不写）
//   --gate   门禁模式：存在缺失组件视图（score=-1）时退出码 1；
//            纯低分不阻断（薄委托/模块外置属正常架构），仅打印告警。
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SRC = path.join(ROOT, 'src')
const ROUTER = path.join(SRC, 'router/index.ts')

const args = process.argv.slice(2)
const jsonIdx = args.indexOf('--json')
const jsonPath = jsonIdx >= 0 ? args[jsonIdx + 1] : null
const gate = args.includes('--gate')

// 从 router 提取 path → component 文件映射（跳过动态路由）
const routerText = fs.readFileSync(ROUTER, 'utf8')
const map = [...routerText.matchAll(/path: '(\/[^']+)'[\s\S]*?import\('\.\.\/([^']+\.vue)'\)/g)]
  .filter((m) => !m[1].includes(':'))
  .map((m) => ({ route: m[1], file: path.join(SRC, m[2]) }))

const count = (s, re) => (s.match(re) || []).length
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')
const tplOf = (s) => s.slice(0, s.lastIndexOf('</template>') > 0 ? s.lastIndexOf('</template>') : s.length)

const SHELL = new Set(['RoomLayout.vue', 'EmptyState.vue', 'RoomHeader.vue'])
function localChildren(file, s) {
  const out = []
  const re = /from\s+'([^']+\.vue)'/g
  let m
  while ((m = re.exec(s))) {
    const p = path.normalize(path.join(path.dirname(file), m[1]))
    if (!fs.existsSync(p) || SHELL.has(path.basename(p))) continue
    out.push(p)
  }
  return [...new Set(out)]
}

const rows = []
for (const { route, file } of map) {
  if (!fs.existsSync(file)) { rows.push({ route, file: path.relative(ROOT, file), missing: true, score: -1 }); continue }
  const s = read(file)
  const viewLines = s.split('\n').length
  const children = localChildren(file, s)
  const tree = [file, ...children]
  let lines = 0, dataOps = 0, interactions = 0, vFor = 0
  for (const f of tree) {
    const c = read(f)
    lines += c.split('\n').length
    dataOps += count(c, /\b(?:getKV|setKV|getConfig|setConfig|storage\.[a-zA-Z]+)\s*\(/g)
      + count(c, /\b(?:use[A-Z]\w*|add[A-Z]\w*|save[A-Z]\w*|create[A-Z]\w*|record[A-Z]\w*)\s*\(/g)
    const t = tplOf(c)
    interactions += count(t, /@(?:click|change|input|keydown|submit|blur|focus|pointerdown|mouseenter)\b/g)
      + count(t, /v-model(?:[.:][\w.]+)?\s*=/g)
    vFor += count(t, /v-for\s*=/g)
  }
  const placeholders = count(s, /TODO|FIXME|待实现|敬请期待|暂未开放|占位|开发中/gi)
    + children.reduce((a, f) => a + count(read(f), /TODO|FIXME|待实现|敬请期待|暂未开放|占位|开发中/gi), 0)
  const raw = (dataOps >= 12 ? 3 : dataOps >= 4 ? 2 : dataOps >= 1 ? 1 : 0)
    + (interactions >= 15 ? 3 : interactions >= 6 ? 2 : interactions >= 1 ? 1 : 0)
    + (vFor >= 4 ? 2 : vFor >= 1 ? 1 : 0)
    + (children.length >= 4 ? 2 : children.length >= 1 ? 1 : 0)
    - (placeholders >= 3 ? 2 : placeholders >= 1 ? 1 : 0)
  const score = Math.min(10, Math.max(0, Math.round(raw)))
  rows.push({
    route, file: path.basename(file), viewLines, childCount: children.length,
    lines, dataOps, interactions, vFor, placeholders, score,
  })
}

rows.sort((a, b) => a.score - b.score)
const pad = (v, n) => String(v).padStart(n)
console.log('SCORE VIEWLINES CHILD TREELINES DATA INTER VFOR PH  ROUTE                 FILE')
for (const r of rows) {
  console.log(`${pad(r.score,5)} ${pad(r.viewLines,9)} ${pad(r.childCount,5)} ${pad(r.lines,9)} ${pad(r.dataOps,4)} ${pad(r.interactions,5)} ${pad(r.vFor,4)} ${pad(r.placeholders,2)}  ${r.route.padEnd(24)} ${r.file || 'MISSING'}`)
}
const b = { '浅(0-3)': 0, '中(4-6)': 0, '深(7-10)': 0 }
rows.forEach((r) => { if (r.score >= 0 && r.score <= 3) b['浅(0-3)']++; else if (r.score <= 6) b['中(4-6)']++; else if (r.score > 6) b['深(7-10)']++ })
console.log('\n=== 分布 ===', JSON.stringify(b), '总计', rows.length)

if (jsonPath) {
  fs.writeFileSync(path.resolve(ROOT, jsonPath), JSON.stringify(rows, null, 2))
  console.log('明细已写出:', jsonPath)
}

const missing = rows.filter((r) => r.missing)
const shallow = rows.filter((r) => r.score >= 0 && r.score <= 3)
if (missing.length) console.log('\n[FAIL] 缺失视图组件:', missing.map((r) => r.route).join(', '))
if (shallow.length) {
  console.log('\n[WARN] 低分房间（逻辑多外置到 module，需人工精读，不直接判失败）:')
  shallow.forEach((r) => console.log(`  ${r.route}  score=${r.score} view=${r.viewLines}行 children=${r.childCount}`))
}
if (gate && missing.length) process.exit(1)
