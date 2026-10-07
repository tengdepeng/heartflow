// ============================================================
// 自律工坊 · 习惯强度模型（INCR-529）
// ------------------------------------------------------------
// 对标 Loop Habit Tracker 的「strength」：一条习惯的"稳固度"（0~100），
// 完成则向 100 升、错过则向 0 衰减（**渐近不清零**），从而**替代"断链"二元心智**——
// 漏打一天只是强度回落，不必从零开始，更贴合真实自律心理。
// 纯函数、零存储、不改 Habit 类型（按需计算，免迁移、零破坏旧数据）。
// 设计红线：不动既有 streak / 徽章 / 挑战 / 预测体系，强度仅作并行叠加的"稳固度"镜头。
// ============================================================

import type { Habit, HabitFrequency } from './types'
import { getLocalDateKey } from '../../utils/time'

/**
 * 每次"应打卡日"的变化率基数。强度 s 按 s += (1-s)*gamma（完成）/ s -= s*gamma（错过）推进，
 * gamma 越小变化越缓。默认 0.22：一次完成从 0 升到 22，连续约 14 次逼近 97%。
 * 注意：gamma 是"每次应打卡日"的步进，**不按频率再缩放**——频率缩放由"演化只在应打卡日发生"天然实现
 * （每周习惯要 N 周才逼近高值，日历时间自然比每日长 N 倍），无需再除间隔天数。
 */
export const STRENGTH_BASE_GAMMA = 0.22

/** 各频率的"应打卡间隔天数"（仅在推算"错过日"时使用，不用于缩放 gamma） */
const FREQ_INTERVAL_DAYS: Record<HabitFrequency, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  custom: 7,
}

/** 解析本地日键 → 本地零点 Date */
function parseKeyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 本地零点 Date 平移 n 天 */
function addDaysLocal(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + n)
  return x
}

/** 强度等级（供 UI 标签） */
export type StrengthLevel = '弱' | '中' | '稳' | '强' | '极强'

/** 强度值（0~100）→ 等级标签 */
export function strengthLevel(value: number): StrengthLevel {
  if (value >= 85) return '极强'
  if (value >= 65) return '强'
  if (value >= 40) return '稳'
  if (value >= 20) return '中'
  return '弱'
}

export interface HabitStrengthOptions {
  /** 计算截至该日（含）；默认今天。提供 asOf 时不再豁免"今日未关闭" */
  asOf?: Date
  /** 是否把"今天"也计入（默认 false：今天尚未打卡不算错过，与 streak 口径一致） */
  includeToday?: boolean
}

/**
 * 计算单条习惯的强度（0~100）。
 *
 * 模型（INCR-529 修正版）：
 * 强度只在"应打卡日"上演化——按频率间隔，从每次完成日推算下一次"应打卡日"。
 * - 完成日（在 completedDates）→ 升一步
 * - 应打卡日但既未完成为未跳过 → 错过 → 衰减一步（**渐近不清零**）
 * - 跳过日（在 skippedDates）→ 桥接，中性，不改变强度
 * 两次完成之间的偏移不丢增益（每段重新锚定上一次完成日，故每周习惯即便偶尔差一两天也不误判为错过）。
 * 无完成记录 → 0。今日（未提供 asOf 且未显式 includeToday）豁免错过惩罚（与 streak 口径一致）。
 */
export function computeHabitStrength(habit: Habit, opts?: HabitStrengthOptions): number {
  const done = new Set(habit.completedDates)
  if (done.size === 0) return 0
  const skip = new Set(habit.skippedDates ?? [])

  const asOf = opts?.asOf ?? new Date()
  const includeToday = opts?.includeToday ?? false
  const todayKey = getLocalDateKey(new Date())
  const interval = FREQ_INTERVAL_DAYS[habit.frequency] || 1
  const gamma = STRENGTH_BASE_GAMMA

  // 完成日升序（只纳入 asOf 当日及之前的完成）
  const completions = [...habit.completedDates]
    .map(parseKeyToDate)
    .filter((c) => c <= asOf)
    .sort((a, b) => a.getTime() - b.getTime())
  if (completions.length === 0) return 0

  let s = 0
  let lastDone: Date | null = null

  for (const c of completions) {
    // 上次完成 → 本次完成之间：按频率间隔推算"应打卡日"，未达成即错过（衰减）；跳过=中性
    if (lastDone) {
      let cur = addDaysLocal(lastDone, interval)
      while (cur < c) {
        if (skip.has(getLocalDateKey(cur))) { /* 跳过 = 桥接，中性 */ }
        else {
          s -= s * gamma // 错过：衰减（不清零）
          if (s < 0) s = 0
        }
        cur = addDaysLocal(cur, interval)
      }
    }
    s += (1 - s) * gamma // 本次完成：升一步
    lastDone = c
  }

  // 最后一次完成 → asOf 之间：按频率间隔推算"应打卡日"，未达成即错过（衰减）
  if (lastDone) {
    let cur = addDaysLocal(lastDone, interval)
    while (cur <= asOf) {
      const key = getLocalDateKey(cur)
      if (key === todayKey && !includeToday) break // 今日未关闭：不把"尚可补打"算作错过
      if (done.has(key)) s += (1 - s) * gamma
      else if (skip.has(key)) { /* 跳过 = 桥接，中性 */ }
      else {
        s -= s * gamma
        if (s < 0) s = 0
      }
      cur = addDaysLocal(cur, interval)
    }
  }

  if (s < 0) s = 0
  if (s > 1) s = 1
  return Math.round(s * 100)
}

/** 计算截至指定日期的强度（含该日，用于趋势对比） */
export function computeHabitStrengthAsOf(habit: Habit, date: Date): number {
  return computeHabitStrength(habit, { asOf: date, includeToday: true })
}

/**
 * 强度趋势：当前强度 − windowDays 天前的强度（约 [-100, 100]）。
 * 正=在变强，负=在回落。窗口起点按完全关闭口径计算，与当前口径一致。
 */
export function strengthTrend(habit: Habit, windowDays = 30): number {
  const current = computeHabitStrength(habit)
  const past = computeHabitStrengthAsOf(habit, addDaysLocal(new Date(), -windowDays))
  return Math.round(current - past)
}
