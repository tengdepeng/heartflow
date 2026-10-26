#!/usr/bin/env node
/**
 * 第十波 · 精确回退「浅底段同值」替换（保持 100% 深底零变化）
 *
 * 背景：颜色替换把「浅底主题的值」写死的硬编码也换成了 var(--token)，
 *   在默认（深底）主题下会取深底值 → 默认主题出现视觉变化（如 0.6 → 0.03）。
 *   前十波纪律一致要求「值守恒 / 零视觉变更」，且本环境无法真机验证 ⇒ 精确回退。
 *
 * 做法：逐文件读 git diff -U0，把「删除行字面量 == 该令牌的浅底段定义值」的
 *   那一对（removed→added）定位出来，只把工作区对应行的 var(--token) 还原成字面量。
 *   精确到行 ⇒ 不影响同令牌在「深底同值」处的正确替换。
 */
const fs = require('fs')
const { execSync } = require('child_process')

const TOP = 'E:/Heartflow'
const LIST = 'E:/Heartflow/heartflow/audit/_color_stage_list.txt'
const TOK = TOP + '/heartflow/project/frontend/src/assets/design-tokens.css'

// ---- 解析令牌定义 → 浅底段值 ----
function nh(h) { const s = h.toLowerCase(); return s.length === 4 ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s }
function nr(i) { return 'rgba(' + i.replace(/\s+/g, '') + ')' }
const lines = fs.readFileSync(TOK, 'utf8').split(/\r?\n/)
let scope = 'root'
const lightVal = new Map()
for (const line of lines) {
  const s = line.trim()
  if (s.startsWith('/*') || s.startsWith('*')) continue
  const sel = line.match(/^\s*([^{}]+?)\s*\{/)
  if (sel) {
    const sc = sel[1].trim()
    scope = /\[data-bg\s*=\s*["']?light/i.test(sc) ? 'light' : (/^:root\b/.test(sc) ? 'root' : 'other')
    continue
  }
  const m = line.match(/\s*(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;/)
  if (!m) continue
  const v = m[2].trim()
  const key = v.startsWith('#') ? nh(v) : nr(v.slice(v.indexOf('(') + 1, v.lastIndexOf(')')))
  if (scope === 'light' && !lightVal.has(m[1])) lightVal.set(m[1], key)
}
console.log('浅底段颜色令牌：%d 个', lightVal.size)
// 反向索引：浅底段「值」→ 令牌名列表（同一值可能对应多个令牌）
const lightByValue = new Map()
for (const [name, v] of lightVal) {
  if (!lightByValue.has(v)) lightByValue.set(v, [])
  lightByValue.get(v).push(name)
}
/** 把归一化值转成「容忍空白」的正则（源码里 rgba 参数常带空格，如 rgba(255, 255, 255, 0.6)） */
function valueRe(v) {
  if (v.startsWith('#')) return new RegExp(v.replace('#', '\\#'), 'gi')
  const m = v.match(/^rgba?\(([^)]*)\)$/)
  if (!m) return null
  const parts = m[1].split(',')
  const body = parts.map((p) => p.replace('.', '\\.')).join('\\s*,\\s*')
  return new RegExp('rgba?\\(\\s*' + body + '\\s*\\)', 'gi')
}
const lightPatterns = []
for (const [v, names] of lightByValue) {
  const re = valueRe(v)
  if (re) lightPatterns.push({ v, names, re })
}
console.log('浅底段颜色模式（容忍空白）：%d 个', lightPatterns.length)

const files = fs.readFileSync(LIST, 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
const COLOR_SEQ = /#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)/gi
const TOKEN_SEQ = /var\((--[a-zA-Z0-9_-]+)\)/g

let reverted = 0, touchedFiles = 0
for (const rel of files) {
  const diff = execSync(`git diff -U0 HEAD -- "${rel}"`, { cwd: TOP, encoding: 'utf8' })
  // 解析 hunk：@@ -a,b +c,d @@ ⇒ 新文件起始行 c
  const hunks = []
  let rem = [], add = [], newStart = 0
  const flush = () => { if (rem.length || add.length) hunks.push({ rem, add, newStart }); rem = []; add = [] }
  for (const ln of diff.split('\n')) {
    const hm = ln.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hm) { flush(); newStart = parseInt(hm[1], 10); continue }
    if (ln.startsWith('---') || ln.startsWith('+++')) continue
    if (ln.startsWith('-')) rem.push(ln.slice(1))
    else if (ln.startsWith('+')) add.push(ln.slice(1))
  }
  flush()
  if (!hunks.length) continue

  const abs = TOP + '/' + rel
  let text = fs.readFileSync(abs, 'utf8')
  const hasCRLF = text.includes('\r\n')
  const fileLines = text.split(/\r?\n/)
  let fileChanged = false

  for (const h of hunks) {
    if (h.rem.length !== h.add.length) continue
    for (let i = 0; i < h.rem.length; i++) {
      const rem = h.rem[i]
      let add = h.add[i]
      // 逐个找出「浅底段同值」的颜色字面量，按字符位置就近还原新增行里对应的 var(--token)
      // ⚠️ 不能要求「颜色数 == 令牌数」：行内原本可能已有 var()（数量不等会被整行跳过）。
      let changed = false
      for (const { names, re } of lightPatterns) {
        re.lastIndex = 0
        let m
        const hits = []
        while ((m = re.exec(rem))) hits.push({ text: m[0], idx: m.index })
        for (const hit of hits) {
          for (const name of names) {
            const tag = `var(${name})`
            // 找新增行中位置最接近该字面量的 var(--token) 实例
            let best = -1, bestDist = Infinity
            let p = -1
            for (;;) {
              p = add.indexOf(tag, p + 1)
              if (p === -1) break
              const dist = Math.abs(p - hit.idx)
              if (dist < bestDist) { bestDist = dist; best = p }
            }
            if (best === -1) continue
            add = add.slice(0, best) + hit.text + add.slice(best + tag.length)
            changed = true
            break
          }
        }
      }
      if (!changed) continue
      const target = h.newStart + i
      if (fileLines[target - 1] === undefined) continue
      fileLines[target - 1] = add
      reverted++
      fileChanged = true
    }
  }
  if (fileChanged) {
    fs.writeFileSync(abs, fileLines.join(hasCRLF ? '\r\n' : '\n'), 'utf8')
    touchedFiles++
  }
}
console.log(`回退「浅底段同值」替换：${reverted} 处 / ${touchedFiles} 文件（恢复深底主题逐字零变化）`)
