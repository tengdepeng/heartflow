#!/usr/bin/env node
// ============================================================
// 日期炸弹门禁（时间旅行）
// ------------------------------------------------------------
// 原理：把「墙上时钟」整体前移 N 天跑全量测试 —— 任何「硬编码过去日期 /
//       相对窗口（保留期、今日过滤、近 N 天聚合）」的假设都会暴露。
//       真实案例：AlmanacCalendar 跨年排序 / BagBridgePanel 近 90 天趋势 /
//       Archive 自动归档 90 天阈值，三处测试写死日期 ⇒ 每年固定日期假红。
// 用法：node scripts/gates/check-date-shift.mjs [天数]   （默认 45）
//   等价：npm run test:date-shift -- 45
// ⚠️ 仅 QA 验证用，不参与构建；不改任何实现文件。
//    时钟偏移由 scripts/qa-probes/qa-date-shift.ts 注入（vitest setupFiles）。
// ============================================================
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const FRONTEND = resolve(import.meta.dirname, '..', '..')
const raw = process.argv[2] ?? process.env.QA_SHIFT_DAYS ?? '45'
const days = Number(raw)

if (!Number.isFinite(days)) {
  console.error(`[date-shift] 非法偏移天数：${raw}`)
  process.exit(1)
}

console.log(`[date-shift] 墙上时钟偏移 ${days} 天`)

const isWin = process.platform === 'win32'
const res = spawnSync(
  isWin ? 'npx.cmd' : 'npx',
  ['vitest', 'run', '--config', 'vitest.qa-shift.config.ts', '--no-file-parallelism'],
  {
    cwd: FRONTEND,
    env: { ...process.env, QA_SHIFT_DAYS: String(days) },
    stdio: 'inherit',
    shell: isWin,
  },
)

process.exit(res.status ?? 1)
