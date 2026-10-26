// ============================================================
// 日期炸弹扫描（QA 严过关）
// ------------------------------------------------------------
// 判据：测试里出现**硬编码 20XX-MM-DD**，且该文件同时存在「今天/now」语义
//       （getLocalDateKey / Date.now / new Date() / 今日 / 今天 / todayKey …）。
//       若文件用了 vi.useFakeTimers / vi.setSystemTime ⇒ 时间被冻结 ⇒ 判为安全夹具。
//      否则标记为「待人工确认」（不是必然 bug，但是潜在炸弹）。
// ============================================================
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { globSync } from 'node:fs'

const FRONTEND = resolve(import.meta.dirname, '../..')
const files = globSync('src/**/__tests__/**/*.{ts,js,vue}', { cwd: FRONTEND })
  .concat(globSync('src/**/*.test.{ts,js}', { cwd: FRONTEND }))
  .concat(globSync('src/**/*.spec.{ts,js}', { cwd: FRONTEND }))

const HARD_DATE = /'20(?:2[0-9]|3[0-9])-[01][0-9]-[0-3][0-9]/
const TODAYISH = /getLocalDateKey|Date\.now\(\)|new Date\(\)|今日|今天|todayKey|isoToday|toISOString\(\)/
const FROZEN = /vi\.useFakeTimers|vi\.setSystemTime|vi\.mock.*Date|MockDate/

const risky = []
const safe = []
let scanned = 0
let withHard = 0

for (const rel of [...new Set(files)]) {
  const p = resolve(FRONTEND, rel)
  let src
  try { src = readFileSync(p, 'utf8') } catch (_) { continue }
  scanned++
  const lines = src.split(/\r?\n/)
  const hits = []
  for (let i = 0; i < lines.length; i++) {
    if (HARD_DATE.test(lines[i])) hits.push({ line: i + 1, text: lines[i].trim().slice(0, 120) })
  }
  if (!hits.length) continue
  withHard++
  const frozen = FROZEN.test(src)
  const usesToday = TODAYISH.test(src)
  const rec = { file: rel, hits, frozen, usesToday }
  if (frozen) safe.push(rec)
  else if (usesToday) risky.push(rec)
  else safe.push({ ...rec, note: '无 today 语义（纯静态夹具）' })
}

console.log(`扫描测试文件：${scanned} 个；含硬编码日期：${withHard} 个`)
console.log(`\n===== ⚠️ 潜在风险（硬编码日期 + today 语义 + 时间未冻结）：${risky.length} 个文件 =====`)
for (const r of risky) {
  console.log(`\n${r.file}  (frozen=${r.frozen})`)
  for (const h of r.hits.slice(0, 8)) console.log(`   ${String(h.line).padStart(5)}: ${h.text}`)
  if (r.hits.length > 8) console.log(`   … 共 ${r.hits.length} 处`)
}
console.log(`\n===== ✅ 安全（时间已冻结 / 纯静态夹具）：${safe.length} 个文件 =====`)
for (const r of safe) console.log(`   ${r.file}  frozen=${r.frozen} ${r.note || ''}`)
