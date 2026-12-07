#!/usr/bin/env node
// ============================================================
// 动机图谱 · 单一查询层闸门（R8）
// 视图文件禁止直接访问 graph.edges / graph.nodes，必须走 MotivationQuery。
// 当前尚无消费图谱的视图文件：零命中时正常通过（vacuous pass），不误报。
// 用法：node scripts/gates/check-motivation-query.mjs
// 退出码：0 = 无违规；1 = 发现视图直接遍历图谱
// ============================================================

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(ROOT, 'src')

function collectViews(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      collectViews(full, out)
      continue
    }
    if (/\.(vue|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) out.push(full)
  }
  return out
}

/** 去掉注释，避免注释里的示例代码造成误报 */
function stripComments(code) {
  return code
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const DIRECT_ACCESS = /\b(graph|motivationGraph|graphData|motivation\w*Graph)\s*\??\s*\.\s*(edges|nodes)\b/g
/** 只约束消费动机图谱的视图；其他图的 graph.nodes 属于既有模块，不误伤 */
const MOTIVATION_VIEW = /modules\/motivation|MotivationQuery|MotivationGraphData|motivationGraph/
const views = collectViews(SRC)
const violations = []
let motivationViews = 0

for (const file of views) {
  const raw = readFileSync(file, 'utf-8')
  if (!MOTIVATION_VIEW.test(raw)) continue
  motivationViews += 1
  const text = stripComments(raw)
  for (const match of text.matchAll(DIRECT_ACCESS)) {
    const before = text.slice(0, match.index).split('\n').length
    violations.push(`${relative(ROOT, file).replace(/\\/g, '/')}:${before} → ${match[0]}`)
  }
}

console.log(`单一查询层闸门 · 扫描 ${views.length} 个视图文件（.vue / .tsx），其中 ${motivationViews} 个消费动机图谱`)
if (violations.length === 0) {
  console.log(motivationViews === 0
    ? '✓ 无视图文件消费动机图谱（vacuous pass）'
    : '✓ 视图未直接访问 graph.edges / graph.nodes')
  process.exit(0)
}
console.error(`✗ 发现 ${violations.length} 处视图直接遍历图谱，必须改走 MotivationQuery：`)
for (const item of violations) console.error(`  ${item}`)
process.exit(1)
