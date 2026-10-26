#!/usr/bin/env node
/**
 * 探针：找出 rewrite-motion-tokens.cjs 行级逻辑漏掉的 transition 声明。
 * 对比「全文正则」与「行级+样式块」两种视角的声明集合。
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
  // 去掉 var(...) 跨度后仍有字面量时长
  const stripped = value.replace(/var\(\s*--[a-zA-Z0-9_-]+[^)]*\)/g, '')
  DUR_RE.lastIndex = 0
  return DUR_RE.test(stripped)
}

const files = walk(SRC, [])
let lineView = 0, fullView = 0
const missed = []

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
  const rel = path.relative(SRC, f).replace(/\\/g, '/')

  // 视角 2：全文正则（分析的计数方式）
  const re = /transition\s*:\s*([^;}]+)/g
  let m
  while ((m = re.exec(s))) {
    if (hasBareDuration(m[1])) fullView++
  }

  // 视角 1：行级 + style 块（改写脚本的方式）
  const lines = s.split('\n')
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
    if (hasBareDuration(valuePart)) {
      lineView++
    } else if (/var\(\s*--transition\s*\)/.test(valuePart)) {
      // legacy 形态
    } else {
      // 检查是否全文视角认为此处有时长（行级漏掉）
      const lineNo = i + 1
      if (missed.length < 40) missed.push(`${rel}:${lineNo}  ${line.trim().slice(0, 90)}`)
    }
  }
}

console.log(`全文视角含时长声明: ${fullView}`)
console.log(`行级视角含时长声明: ${lineView}`)
console.log(`行级视角无时长(且非legacy)的 transition 行（前 40，供判断是否漏匹配）:`)
missed.forEach((x) => console.log('  ' + x))
