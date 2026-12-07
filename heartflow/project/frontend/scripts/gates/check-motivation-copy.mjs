#!/usr/bin/env node
// ============================================================
// 动机图谱 · 指标文案闸门（R2）
// 1) FORBIDDEN_METRIC_WORDS 在 metrics.ts / query.ts 的字符串字面量中零命中；
// 2) 指标函数返回类型与对象字面量不含 todo / reminder / suggestion / advice 字段。
// 用 TypeScript AST 扫描，只看字符串字面量与类型标注，不误扫注释。
// 用法：node scripts/gates/check-motivation-copy.mjs
// ============================================================

import { readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TYPES = join(ROOT, 'src/modules/motivation/types.ts')
const TARGETS = [
  'src/modules/motivation/metrics.ts',
  'src/modules/motivation/query.ts',
]
const ACTION_FIELD = /\b(todo|reminder|suggestion|advice|nextAction)\b/i

function extractForbiddenWords() {
  const source = readFileSync(TYPES, 'utf-8')
  const match = source.match(/FORBIDDEN_METRIC_WORDS\s*=\s*\[([\s\S]*?)\]/)
  if (!match) throw new Error('无法从 types.ts 提取 FORBIDDEN_METRIC_WORDS')
  return [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1])
}

const forbidden = extractForbiddenWords()
const issues = []
let scannedStrings = 0

for (const target of TARGETS) {
  const full = join(ROOT, target)
  const text = readFileSync(full, 'utf-8')
  const sf = ts.createSourceFile(target, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)

  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      scannedStrings += 1
      for (const word of forbidden) {
        if (node.text.includes(word)) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
          issues.push(`${target}:${line} 命中禁用词「${word}」：${node.text}`)
        }
      }
    }
    // 指标函数的显式返回类型不得含行动字段
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.type) {
      const annotation = node.type.getText(sf)
      if (ACTION_FIELD.test(annotation)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
        issues.push(`${target}:${line} 返回类型含行动字段：${annotation}`)
      }
    }
    // 对象字面量属性名同样禁止行动字段（防止隐式返回）
    if (ts.isPropertyAssignment(node) || ts.isPropertySignature(node)) {
      const name = node.name.getText(sf).replace(/['"]/g, '')
      if (ACTION_FIELD.test(name)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
        issues.push(`${target}:${line} 出现行动字段：${name}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}

console.log(`指标文案闸门 · 扫描 ${TARGETS.length} 个文件 / ${scannedStrings} 个字符串字面量 / ${forbidden.length} 个禁用词`)
if (issues.length === 0) {
  console.log('✓ 指标文案与返回类型均无行动字段')
  process.exit(0)
}
for (const issue of issues) console.error(`  ${issue}`)
console.error(`✗ 指标文案闸门未通过（${issues.length} 处）`)
process.exit(1)
