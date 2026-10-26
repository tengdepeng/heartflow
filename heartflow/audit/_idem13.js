#!/usr/bin/env node
/** 第十三波幂等检验：对本波我方改动文件重跑改写逻辑，期望 0 命中。
 *  ⚠️ 不能用全树 --dry 代替：全树 dry 会跳过(dirty)我方文件 ⇒ 假 0。
 *  复用方式与 _color_probe.js 一致：抽脚本真实实现段，避免复制逻辑导致失真。
 */
const fs = require('fs'), path = require('path')

const SRC_FILE = path.join(__dirname, 'rewrite-color-tokens.cjs')
const src = fs.readFileSync(SRC_FILE, 'utf8')
const TOKEN_ALLOW = [
  '--text-', '--bg-', '--accent', '--accent2', '--accent-blue', '--accent-cyan',
  '--accent-purple', '--success', '--success-light', '--warning', '--error', '--danger',
  '--card-bg', '--card-border', '--border-light', '--hf-text', '--hf-bg', '--hf-surface',
  '--hf-overlay-', '--hf-white',
]
const TOKENS_CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'
const sliceA = src.slice(src.indexOf('function buildDeny'), src.indexOf('function walk('))
const sliceB = src.slice(src.indexOf('const HEX_RE'), src.indexOf('const perValue = new Map()'))
const prelude = 'let skippedSelfRef = 0; const selfRefSamples = []; const CURFILE = { v: null };\n' +
  "const SRC = 'E:/Heartflow/heartflow/project/frontend/src';"
const factory = new Function(
  'fs', 'path', 'TOKEN_ALLOW', 'TOKENS_CSS', 'perValue', 'lightHits',
  prelude + sliceA + sliceB + '\nreturn { mapLine };'
)
const { mapLine } = factory(fs, path, TOKEN_ALLOW, TOKENS_CSS, new Map(), 0)

const list = fs.readFileSync(path.join(__dirname, '_wave13_my_files.txt'), 'utf8')
  .split('\n').map((s) => s.trim()).filter(Boolean)

let files = 0, hits = 0
const sample = []
for (const rel of list) {
  const abs = path.join('E:/Heartflow', rel)
  if (!fs.existsSync(abs)) { console.log('  ❌ 不存在:', rel); continue }
  const isVue = abs.endsWith('.vue')
  const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/)
  let inStyle = false
  for (const line of lines) {
    if (/^\s*(\/\*|\*)/.test(line)) continue
    if (isVue) {
      if (/<style[^>]*>/.test(line)) { inStyle = true; continue }
      if (/<\/style>/.test(line)) { inStyle = false; continue }
      if (!inStyle) continue
    }
    const r = mapLine(line)
    if (r.hits > 0) {
      hits += r.hits
      if (sample.length < 5) sample.push(rel.split('/').pop() + ': ' + line.trim().slice(0, 90))
    }
  }
  files++
}
console.log(`幂等检验：扫描 ${files} 个我方文件 ⇒ 残留可替换 ${hits} 处`)
for (const s of sample) console.log('   ', s)
process.exit(hits === 0 ? 0 : 1)
