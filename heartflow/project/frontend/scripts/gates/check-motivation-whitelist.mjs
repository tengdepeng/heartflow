#!/usr/bin/env node
// ============================================================
// 动机图谱 · 白名单与落库闸门（R14 / R9）
// 1) 节点写入 API 必须执行白名单校验；
// 2) 推导边 kind 不得出现在持久化写入调用中，也不得出现在 graph-mutations.ts；
// 3) 不得由自动/推导/迁移函数创建 conflict 边。
// 用法：node scripts/gates/check-motivation-whitelist.mjs
// ============================================================

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(ROOT, 'src')
const TYPES = join(SRC, 'modules/motivation/types.ts')
const MUTATIONS = join(SRC, 'modules/motivation/graph-mutations.ts')

function collectSources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      collectSources(full, out)
      continue
    }
    if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full)
    }
  }
  return out
}

function arrayLiterals(source, name) {
  const match = source.match(new RegExp(`${name}\\s*=\\s*\\[([\\s\\S]*?)\\]`))
  if (!match) throw new Error(`无法从 types.ts 提取 ${name}`)
  return [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1])
}

const derivable = arrayLiterals(readFileSync(TYPES, 'utf-8'), 'DERIVABLE_EDGE_KINDS')
const mutationText = readFileSync(MUTATIONS, 'utf-8')
const issues = []

/** 写入 API 的显式校验调用必须存在 */
for (const required of ['assertNodeAllowed(node)', 'assertEdgeAllowed(full)', 'isNodeKind(patch.kind)']) {
  if (!mutationText.includes(required)) issues.push(`graph-mutations.ts 缺少白名单校验：${required}`)
}

/** graph-mutations.ts 的字符串字面量不得出现任何推导 kind */
const mutationSf = ts.createSourceFile('graph-mutations.ts', mutationText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const visitStrings = (sf, onString) => {
  const walk = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) onString(node.text)
    ts.forEachChild(node, walk)
  }
  walk(sf)
}
visitStrings(mutationSf, (text) => {
  if (derivable.includes(text)) issues.push(`graph-mutations.ts 出现推导边 kind：${text}`)
})

/** 全仓扫描 addEdge 调用：推导 kind 零落库；自动建 conflict 边零命中 */
const files = collectSources(SRC)
let addEdgeCalls = 0
for (const file of files) {
  const text = readFileSync(file, 'utf-8')
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const ancestors = []
  const walk = (node) => {
    if (ts.isFunctionLike(node)) ancestors.push(node.name?.getText(sf) ?? '(anonymous)')
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sf)
      if (/^(addEdge|createEdge|insertEdge)$/.test(callee)) {
        addEdgeCalls += 1
        const arg = node.arguments[0]
        if (arg && ts.isObjectLiteralExpression(arg)) {
          for (const prop of arg.properties) {
            if (!ts.isPropertyAssignment(prop) || prop.name.getText(sf) !== 'kind') continue
            const value = prop.initializer
            if (ts.isStringLiteral(value)) {
              if (derivable.includes(value.text)) {
                issues.push(`${rel} 的 ${callee} 写入推导边 kind：${value.text}`)
              }
              if (value.text === 'conflict' && ancestors.some((name) => /auto|derive|migrat|infer/i.test(name))) {
                issues.push(`${rel} 的 ${ancestors.join(' > ')} 自动创建 conflict 边`)
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, walk)
    if (ts.isFunctionLike(node)) ancestors.pop()
  }
  walk(sf)
}

console.log(`白名单闸门 · 扫描 ${files.length} 个源文件 / ${addEdgeCalls} 处 addEdge 调用 / ${derivable.length} 类推导边`)
if (issues.length === 0) {
  console.log('✓ 节点白名单生效、推导边零落库、自动 conflict 边零创建')
  process.exit(0)
}
for (const issue of issues) console.error(`  ${issue}`)
console.error(`✗ 白名单闸门未通过（${issues.length} 处）`)
process.exit(1)
