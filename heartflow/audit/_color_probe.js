// 颜色令牌化脚本 · 函数级陷阱探针（直接复用脚本真实实现，不复制逻辑）
// 做法：抽出脚本源码中的实现段，补齐其依赖常量后调用。
const fs = require('fs')
const path = require('path')

const SRC_FILE = 'E:/Heartflow/heartflow/audit/rewrite-color-tokens.cjs'
const src = fs.readFileSync(SRC_FILE, 'utf8')

// 依赖常量（⚠️ 必须与脚本内保持一致，否则探针失真 —— 本次就因漏了 --hf-overlay-
// 导致「fallback 内非自引用应替换」用例误判）
const TOKEN_ALLOW = [
  '--text-', '--bg-', '--accent', '--accent2', '--accent-blue', '--accent-cyan',
  '--accent-purple', '--success', '--success-light', '--warning', '--error', '--danger',
  '--card-bg', '--card-border', '--border-light', '--hf-text', '--hf-bg', '--hf-surface',
  '--hf-overlay-', '--hf-white',
]
const TOKENS_CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'

// 抽出实现段：① buildDeny/DENY/normHex/normRgba/buildValueMap ② HEX_RE/RGBA_RE/enclosingVarName/mapLine
// （避开中间的主流程代码：walk/statusSet/files 过滤）
// ⚠️ DENY 不再由探针硬编码：必须与脚本同源（脚本已改为运行时推导），否则探针失真。
const sliceA = src.slice(src.indexOf('function buildDeny'), src.indexOf('function walk('))
const sliceB = src.slice(src.indexOf('const HEX_RE'), src.indexOf('const perValue = new Map()'))
// 切片外声明的计数器需在 factory 内补齐（脚本里它们声明在 mapLine 之后）
const prelude = 'let skippedSelfRef = 0; const selfRefSamples = []; const CURFILE = { v: null };\n' +
  "const SRC = 'E:/Heartflow/heartflow/project/frontend/src';"
const body = sliceA + sliceB
const factory = new Function(
  'fs', 'path', 'TOKEN_ALLOW', 'TOKENS_CSS', 'perValue', 'lightHits',
  prelude + body + '\nreturn { mapLine, VALUE_MAP, normHex, normRgba, DENY };'
)
const perValue = new Map()
let lightHits = 0
const { mapLine, VALUE_MAP, DENY } = factory(fs, path, TOKEN_ALLOW, TOKENS_CSS, perValue, lightHits)

console.log('=== 令牌映射表规模：%d 个同值色 ===\n', VALUE_MAP.size)

const cases = [
  ['color: #e8e0d8;', 1, '普通 hex → 应替换'],
  ['background: rgba(232, 224, 216, 0.55);', 1, '普通 rgba → 应替换'],
  // ⚠️ 第十二波实证：fallback 内替换**本身安全**，危险只在「拟引入令牌 === 首参名」
  ['color: var(--text-primary, #e8e0d8);', 0, '⚠️ 全站最高频写法：令牌 + 自身同值兜底 ⇒ 自引用，必须原样'],
  ['color: var(--bg-panel, #1a1612);', 0, '自引用（--bg-panel 定义即 #1a1612）⇒ 必须原样'],
  ['color: var(--glass-border, rgba(255, 255, 255, 0.12));', 1, 'fallback 内但**非**自引用 ⇒ 应替换'],
  ['color: var(--a, var(--b, #1a1612));', 1, '嵌套 fallback 非自引用 ⇒ 应替换'],
  ['color: var(--x) ; background: #e8e0d8;', 1, '前一个 var() 已闭合 → 后面的 hex 应替换'],
  ['fill: url(#a1b2c3);', 0, 'url(#id) 内 → 原样'],
  ['color: #8a9a7a;', 0, '用户数据色 → 原样'],
  ['color: #d9decf;', 0, '装饰色（无同值令牌）→ 原样'],
  ['--my-color: #e8e0d8;', 1, '自定义属性值 → 应替换'],
  ['color: #e8e0d8 !important;', 1, '!important → 应替换'],
  ['color: #f0c040;', 0, '⚠️ #f0c040 虽是 --warning 定义值，但也是 advisor.ts 关系人配色池 ⇒ 用户数据色，必须原样'],
  ['box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);', 0, '投影声明内 → 原样（归投影刻度）'],
  // ⚠️ 第十四波修复：alpha 无前导零（.05）须与令牌定义（0.05）数值规范化后匹配
  ['background: rgba(255, 255, 255, .05);', 1, '前导零 alpha（.05）→ 应匹配 --hf-overlay-white-3'],
  ['color: rgba(0, 0, 0, .3);', 1, '前导零 alpha（.3）→ 应匹配 --hf-overlay-black-9'],
  ['background: rgba(255, 255, 255, .05); border: 1px solid rgba(255, 255, 255, .1);', 2, '同行两个前导零 alpha → 都应替换'],
]

let fail = 0
for (const [line, wantHits, desc] of cases) {
  const r = mapLine(line)
  const ok = r.hits === wantHits
  if (!ok) fail++
  console.log(`${ok ? '✅' : '❌'} ${desc}`)
  console.log(`     in : ${line}`)
  console.log(`     out: ${r.line}   [hits=${r.hits}, 期望 ${wantHits}]`)
}
console.log(`\n结果：${fail === 0 ? '全部通过' : fail + ' 项不符合预期'}`)
process.exit(fail === 0 ? 0 : 1)
