#!/usr/bin env node
/**
 * 探针 2：逐行对比「全文正则」与「行级+样式块」视角，精确列出漏匹配的声明行。
 */
const fs = require('fs')
const path = require('path')

const SRC = 'E:/Heartflow/heartflow/project/frontend/src'

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(e.name)) out.push(p)
  }
  return out
}

const DUR_RE = /(-?\d*\.?\d+)(ms|s)\b/g

function hasBareDuration(value) {
  const stripped = value.replace(/var\(\s*--[a-zA-Z0-9_-]+[^)]*\)/g, '')
  DUR_RE.lastIndex = 0
  return DUR_RE.test(stripped)
}

const files = walk(SRC, [])
const missed = []
let fullCount = 0, lineCount = 0

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const rel = path.relative(SRC, f).replace(/\\/g, '/')
  const lines = s.split('\n')
  const lineOf = (idx) => s.slice(0, idx).split('\n').length

  // 全文视角：每个含时长声明的起始行号
  const fullLines = new Set()
  const re = /transition\s*:\s*([^;}]+)/g
  let m
  while ((m = re.exec(s))) {
    if (hasBareDuration(m[1])) { fullCount++; fullLines.add(lineOf(m.index)) }
  }

  // 行级视角
  const lineLines = new Set()
  let inStyle = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (f.endsWith('.vue')) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
    }
    if (f.endsWith('.vue') && !inStyle) continue
    const tm = line.match(/(?:^|[;{\s])((?:-webkit-)?transition)\s*:\s*(.*)$/)
    if (!tm) continue
    let decl = tm[2]
    if (!decl.includes(';')) {
      for (let j = i + 1; j < lines.length && j <= i + 8; j++) {
        decl += '\n' + lines[j]
        if (lines[j].includes(';')) break
      }
    }
    const semi = decl.indexOf(';')
    const valuePart = semi >= 0 ? decl.slice(0, semi) : decl
    if (hasBareDuration(valuePart)) { lineCount++; lineLines.add(i + 1) }
  }

  for (const ln of fullLines) {
    if (!lineLines.has(ln)) missed.push(`${rel}:${ln}  ${(lines[ln - 1] || '').trim().slice(0, 95)}`)
  }
}

console.log(`全文视角: ${fullCount} | 行级视角: ${lineCount} | 漏匹配: ${missed.length}`)
missed.slice(0, 50).forEach((x) => console.log('  ' + x))
