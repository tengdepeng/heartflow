// 房间页面 UI 尺寸一致性扫描器 v3（健壮状态机解析）
import fs from 'fs'
import path from 'path'

const TARGET = process.argv[2] || 'E:/Heartflow/heartflow/project/frontend/src/views'
const OUT = process.argv[3] || 'E:/Heartflow/heartflow/audit/scan-views.json'

const PROP_FAMILY = {
  'border-radius': 'radius', 'border-top-left-radius': 'radius', 'border-top-right-radius': 'radius',
  'border-bottom-left-radius': 'radius', 'border-bottom-right-radius': 'radius',
  'font-size': 'fontsize',
  'padding': 'spacing', 'padding-top': 'spacing', 'padding-right': 'spacing', 'padding-bottom': 'spacing', 'padding-left': 'spacing',
  'margin': 'spacing', 'margin-top': 'spacing', 'margin-right': 'spacing', 'margin-bottom': 'spacing', 'margin-left': 'spacing',
  'gap': 'spacing', 'row-gap': 'spacing', 'column-gap': 'spacing',
  'height': 'size', 'min-height': 'size', 'max-height': 'size',
  'width': 'size', 'min-width': 'size', 'max-width': 'size',
  'line-height': 'lineheight', 'flex-basis': 'size',
}
const RE_BTN = /(btn|button|submit|action|cta|tool|toolbar|tab|chip|tag|pill|field|input|select|textarea|search|filter|toggle|switch|segment|item|option)\b/i
const RE_ICON = /(icon|svg|\.i\b|img|avatar|thumb|logo|emoji|glyph|badge|dot)\b/i

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__' || e.name.startsWith('.')) continue
      walk(p, out)
    } else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

function extractDecls(body, bodyStartLine, selector, records, file) {
  const localLine = (idx) => bodyStartLine + body.slice(0, idx).split('\n').length - 1
  const declRe = /([a-z-]+)\s*:\s*([^;{}]+?)\s*;/gi
  let d
  while ((d = declRe.exec(body))) {
    const prop = d[1].toLowerCase()
    const family = PROP_FAMILY[prop]
    if (!family) continue
    const raw = d[2].trim()
    if (!/px/i.test(raw)) continue
    if (/calc\(|var\(|%|\bem\b|\brem\b|vh|vw|vmin|vmax/i.test(raw)) continue
    const nums = [...raw.matchAll(/(-?\d*\.?\d+)px/gi)].map(x => parseFloat(x[1]))
    if (!nums.length) continue
    const line = localLine(d.index)
    const sel = selector.split(',').map(s => s.trim()).filter(Boolean).pop() || selector
    const isBtn = RE_BTN.test(sel)
    const isIcon = RE_ICON.test(sel)
    for (const num of nums) {
      records.push({ file: file.replace(/.*?src[\\/]/, 'src/'), line, prop, family, num, selector: sel.slice(0, 90), isBtn, isIcon })
    }
  }
}

function parseStyle(block, blockStartLine, records, file) {
  let i = 0
  const n = block.length
  let depth = 0, buf = ''
  let inBC = false, inStr = null, inUrl = false
  const lineAt = (idx) => blockStartLine + block.slice(0, idx).split('\n').length - 1
  const stack = []
  while (i < n) {
    const c = block[i]
    if (inBC) { if (c === '*' && block[i + 1] === '/') { inBC = false; i += 2; continue } i++; continue }
    if (c === '/' && block[i + 1] === '*') { inBC = true; i += 2; continue }
    if (inStr) { if (c === inStr && block[i - 1] !== '\\') inStr = null; i++; continue }
    if (c === '"' || c === "'") { inStr = c; i++; continue }
    if (inUrl) { if (c === ')') inUrl = false; i++; continue }
    if (c === 'u' && block.slice(i, i + 4) === 'url(') { inUrl = true; i += 4; continue }
    if (c === '{') {
      const t = buf.replace(/\/\*[\s\S]*?\*\//g, '').trim()
      const isContainer = t.startsWith('@')
      stack.push({ sel: isContainer ? '' : t, bi: i + 1, bl: lineAt(i + 1) })
      buf = ''; depth++; i++; continue
    }
    if (c === '}') {
      depth--
      const ctx = stack.pop()
      if (ctx && ctx.sel !== '') extractDecls(block.slice(ctx.bi, i), ctx.bl, ctx.sel, records, file)
      buf = ''; i++; continue
    }
    buf += c; i++
  }
}

const files = walk(TARGET)
const records = []
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const styleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi
  let m
  while ((m = styleRe.exec(text))) {
    const block = m[1]
    const blockStartIdx = m.index + m[0].indexOf('>') + 1
    const startLine = text.slice(0, blockStartIdx).split('\n').length
    parseStyle(block, startLine, records, file)
  }
}
fs.writeFileSync(OUT, JSON.stringify({ summary: { target: TARGET, fileCount: files.length, recordCount: records.length }, records }, null, 2))
console.log('files:', files.length, 'records:', records.length)
