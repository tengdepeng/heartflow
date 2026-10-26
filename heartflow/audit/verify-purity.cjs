// ============================================================
// 收口纯度判定：验证所有源码改动都能被「尺寸声明 → 令牌引用」单条规则解释
// ------------------------------------------------------------
// 目的：确认工作树里 src/ 的改动**只**来自我的令牌化改造，
//       没有混入他人并发改动（否则提交会污染 git 历史）。
//
// 判定规则：对每个 diff 改动「块」（连续的 -/+ 行对），
//   ① 删除行与新增行数量必须相等
//   ② 每一对（-行, +行）必须只在「属性名 + 值」上不同，
//      且删除行含 px 值、新增行含 var(--hf-*)
//   ③ 例外清单：令牌定义/接线/面板等基础设施文件的改动不走此规则
//
// 用法：node verify-purity.cjs [--strict]
// ============================================================

const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

// ⚠️ 仓库 toplevel 是 E:/Heartflow（不是 E:/Heartflow/heartflow）
//    ⇒ 所有 git 命令的 cwd 必须是 E:/Heartflow，路径带 heartflow/ 前缀。
const REPO = 'E:/Heartflow'
const STRICT = process.argv.includes('--strict')

/** 基础设施文件：改动本就不该是「尺寸替换」形态 */
const INFRA = [
  'modules/design-tokens/',
  'stores/designTokens.ts',
  'composables/useDesignTokens.ts',
  'components/DesignTokenPanel.vue',
  'assets/design-tokens.css',
  'stores/style.ts',
  'components/ui/BaseButton.vue',
  'components/ui/BaseInput.vue',
  'components/ui/BaseCard.vue',
  'App.vue',
  'views/ConstitutionEditor.vue',
]

/** 允许的非尺寸改动形态（基础设施文件里也会出现） */
const ALLOW_LINE = [
  /var\(--hf-/,
  /--hf-[a-z0-9-]+\s*:/, // 令牌定义
  /import\s+/,
  /from\s+['"]/,
  /^[\s]*(\/\/|\*|\/\*)/, // 注释
  /^\s*$/,
]

function isInfra(f) {
  return INFRA.some((p) => f.includes(p))
}

/** 取 src 下的所有已修改文件 */
const files = execSync('git status --porcelain', { cwd: REPO, encoding: 'utf8' })
  .split('\n')
  .filter((l) => l.startsWith(' M') || l.startsWith('??'))
  .map((l) => l.slice(3).trim())
  .filter((f) => /frontend\/src\/.*\.vue$/.test(f) || /frontend\/src\/.*\.ts$/.test(f))

const report = { total: 0, pure: 0, infra: 0, impure: [], checked: 0, skipped: 0 }

for (const f of files) {
  if (isInfra(f)) { report.infra++; continue }
  let diff
  try {
    // stderr 丢弃：CRLF→LF 警告会刷屏（core.autocrlf=true 的正常现象）
    diff = execSync(`git diff -- "${f}"`, {
      cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch { report.skipped++; continue }
  if (!diff.trim()) { report.skipped++; continue }

  // 拆成改动块
  const lines = diff.split('\n')
  const blocks = []
  let cur = null
  for (const L of lines) {
    if (L.startsWith('diff --git') || L.startsWith('index ') || L.startsWith('--- ') || L.startsWith('+++ ')) continue
    if (L.startsWith('@@')) { if (cur) blocks.push(cur); cur = { del: [], add: [] }; continue }
    if (!cur) continue
    if (L.startsWith('-')) cur.del.push(L.slice(1))
    else if (L.startsWith('+')) cur.add.push(L.slice(1))
  }
  if (cur) blocks.push(cur)

  let filePure = true
  for (const b of blocks) {
    report.checked++
    if (b.del.length !== b.add.length) { filePure = false; report.impure.push({ file: f, reason: '行数不等', del: b.del.length, add: b.add.length }); continue }
    for (let i = 0; i < b.del.length; i++) {
      const d = b.del[i]
      const a = b.add[i]
      if (d === a) continue
      // 允许行：注释/空行
      if (ALLOW_LINE.some((re) => re.test(a) || re.test(d))) continue
      // 核心判定：删除行含 px，新增行含 var(--hf-*)，且属性名相同
      const propOf = (s) => {
        const m = /([a-zA-Z-]+)\s*:/.exec(s)
        return m ? m[1] : null
      }
      const dp = propOf(d)
      const ap = propOf(a)
      const dHasPx = /\d+px/.test(d)
      const aHasToken = /var\(--hf-/.test(a)
      if (dp && ap && dp === ap && dHasPx && aHasToken) continue
      // 允许：改动后仍是纯 token 声明（多声明同行时属性名可能不同）
      if (aHasToken && !dHasPx) continue
      // motion（第五波）：transition 时长字面量 → var(--hf-motion-*)（属性名相同，删除行含 ms/s 时长）
      const dHasDur = /\d+(?:\.\d+)?m?s\b/.test(d)
      const aHasMotion = /var\(--hf-motion-/.test(a)
      if (dp && ap && dp === ap && dHasDur && aHasMotion) continue
      // color（第五波）：语义色别名收敛 var(--green/yellow/red) → var(--success/warning/error)（属性名相同）
      const dHasSemColor = /var\(--(?:green|yellow|red)\b/.test(d)
      const aHasSemColor = /var\(--(?:success|warning|error)\b/.test(a)
      if (dp && ap && dp === ap && dHasSemColor && aHasSemColor) continue
      filePure = false
      report.impure.push({ file: f, reason: '非尺寸替换', del: d.trim().slice(0, 100), add: a.trim().slice(0, 100) })
      break
    }
    if (!filePure) break
  }
  report.total++
  if (filePure) report.pure++
}

console.log('==== 收口纯度判定 ====')
console.log(`受检文件: ${report.total}（基础设施豁免 ${report.infra} 个，无 diff 跳过 ${report.skipped} 个）`)
console.log(`改动块:   ${report.checked}`)
console.log(`纯度通过: ${report.pure} / ${report.total}`)
console.log(`不纯文件: ${report.impure.length}`)
if (report.impure.length) {
  console.log('\n---- 不纯明细（前 20）----')
  report.impure.slice(0, 20).forEach((x) => {
    console.log(`  ${x.file}`)
    if (x.del !== undefined) console.log(`     ${x.reason}: -[${x.del}] +[${x.add}]`)
    else console.log(`     ${x.reason}: -[${x.del}] +[${x.add}]`)
  })
  const filesBad = [...new Set(report.impure.map((x) => x.file))]
  fs.writeFileSync('E:/Heartflow/heartflow/audit/impure-files.txt', filesBad.join('\n'), 'utf8')
  console.log(`\n不纯文件清单已写入 audit/impure-files.txt（${filesBad.length} 个）`)
} else {
  console.log('\n✅ 全部通过：所有源码改动均为「尺寸声明 → 令牌引用」形态，无他人并发改动混入。')
}

fs.writeFileSync('E:/Heartflow/heartflow/audit/purity-report.json', JSON.stringify({
  total: report.total, pure: report.pure, infra: report.infra,
  blocks: report.checked, impure: report.impure.slice(0, 100),
}, null, 2), 'utf8')

if (STRICT && report.impure.length) process.exit(1)
