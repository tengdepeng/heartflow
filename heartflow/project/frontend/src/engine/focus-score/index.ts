// ============================================================
// 专注分数引擎（对标差距 #5：专注度度量体系）
//
// 定位：纯聚合层，从 FocusSession 衍生「专注度」度量
// 数据：FocusSession（status='completed' + elapsed + plannedDuration）
// 不写 storage，不碰 core.ts，只读 getter
// ============================================================

import { storage } from '../storage'
import type { FocusSession } from '../../types'

/** 一天的专注度量 */
export interface DailyFocusScore {
  /** 日期 YYYY-MM-DD */
  date: string
  /** 完成的会话数 */
  sessionCount: number
  /** 有效专注分钟数（仅 completed 状态） */
  totalMinutes: number
  /** 计划内完成的分钟数（plannedDuration × 完成率加权） */
  plannedMinutes: number
  /** 平均单次时长（分钟） */
  avgSessionMin: number
  /** 完成率（completed / 所有结束态） */
  completionRate: number
  /** 中断率 */
  interruptRate: number
  /** 综合专注分数（0–100） */
  focusScore: number
  /** 标签分布（tag → 分钟数） */
  tagDistribution: Record<string, number>
  /** 当日完成的会话 ID 列表 */
  sessionIds: string[]
}

/** 区间汇总（周/月/自定义） */
export interface FocusRangeSummary {
  startDate: string
  endDate: string
  days: DailyFocusScore[]
  /** 连续有专注的天数 */
  streakDays: number
  /** 区间总分钟 */
  totalMinutes: number
  /** 日均分钟 */
  avgDailyMin: number
  /** 区间平均分数 */
  avgScore: number
  /** 峰值单日分钟 */
  peakDayMinutes: number
  /** 峰值日期 */
  peakDate: string
  /** 完成率区间均值 */
  avgCompletionRate: number
  /** 区间内最长连续天数 */
  maxStreak: number
}

// ---- 工具：日期归一 ----
function dayKey(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 毫秒 → 分钟（四舍五入到 0.5 分） */
function msToMin(ms: number): number {
  return Math.round((ms / 60000) * 2) / 2
}

// ============================================================
// 单日聚合
// ============================================================

/**
 * 把一组 session 聚合为单日专注分数
 */
export function aggregateDay(sessions: FocusSession[], date: string): DailyFocusScore {
  const daySessions = sessions.filter((s) => dayKey(s.startedAt) === date || dayKey(s.completedAt) === date)
  const completed = daySessions.filter((s) => s.status === 'completed')
  const interrupted = daySessions.filter((s) => s.status === 'interrupted')
  const ended = [...completed, ...interrupted]

  const totalMinutes = completed.reduce((sum, s) => sum + msToMin(s.elapsed), 0)
  const plannedMinutes = completed.reduce((sum, s) => sum + msToMin(s.plannedDuration), 0)
  const avgSessionMin = completed.length > 0 ? totalMinutes / completed.length : 0
  const completionRate = ended.length > 0 ? completed.length / ended.length : 0
  const interruptRate = ended.length > 0 ? interrupted.length / ended.length : 0

  // 标签分布（仅 completed）
  const tagDistribution: Record<string, number> = {}
  for (const s of completed) {
    if (!s.tags || s.tags.length === 0) continue
    const perTagMin = s.tags.length > 0 ? totalMinutes / s.tags.length : 0
    for (const t of s.tags) {
      tagDistribution[t] = (tagDistribution[t] ?? 0) + perTagMin
    }
  }

  const focusScore = calcFocusScore(totalMinutes, avgSessionMin, completionRate)

  return {
    date,
    sessionCount: completed.length,
    totalMinutes,
    plannedMinutes,
    avgSessionMin: Math.round(avgSessionMin * 10) / 10,
    completionRate: Math.round(completionRate * 100) / 100,
    interruptRate: Math.round(interruptRate * 100) / 100,
    focusScore: Math.round(focusScore),
    tagDistribution,
    sessionIds: completed.map((s) => s.id),
  }
}

/**
 * 综合专注分数（0–100）
 *
 * 权重：时长 40% · 稳定度 35% · 完成率 25%
 * - 时长归一：峰值 240 min = 4 小时 → 1.0
 * - 稳定度：日均 60 min + 无极端抖动 → 1.0
 * - 完成率：`completionRate` 直接 → 1.0
 *
 * 硬阈值：总分钟 ≤ 0 → 0 分，避免纯完成率虚高
 */
export function calcFocusScore(
  totalMinutes: number,
  avgSessionMin: number,
  completionRate: number,
): number {
  if (totalMinutes <= 0) return 0
  const durationNorm = Math.min(totalMinutes / 240, 1)
  const stabilityNorm = Math.min(avgSessionMin / 45, 1)
  const completionNorm = Math.min(Math.max(completionRate, 0), 1)
  // 时长权重稍大：专注时长是最核心指标
  const raw = durationNorm * 0.40 + stabilityNorm * 0.35 + completionNorm * 0.25
  // 轻度非线性：0.5 → 0.55，0.9 → 0.92，拉开头部差距但不极端
  const bonus = raw > 0.7 ? (raw - 0.7) * 0.3 : 0
  return Math.min(100, Math.round((raw + bonus) * 100))
}

// ============================================================
// 区间聚合
// ============================================================

/**
 * 聚合 startDate → endDate 区间的每日分数（含首尾）
 *
 * @param start YYYY-MM-DD
 * @param end   YYYY-MM-DD
 */
export function aggregateRange(start: string, end: string, sessions?: FocusSession[]): FocusRangeSummary {
  const all = sessions ?? storage.getSessions()
  const days: DailyFocusScore[] = []
  const startD = new Date(start)
  const endD = new Date(end)
  const cursor = new Date(startD)

  while (cursor <= endD) {
    const d = dayKey(cursor.toISOString())!
    days.push(aggregateDay(all, d))
    cursor.setDate(cursor.getDate() + 1)
  }

  const totalMinutes = days.reduce((s, d) => s + d.totalMinutes, 0)
  const activeDays = days.filter((d) => d.totalMinutes > 0).length
  const avgDailyMin = activeDays > 0 ? totalMinutes / activeDays : 0
  const avgScore = days.length > 0 ? days.reduce((s, d) => s + d.focusScore, 0) / days.length : 0
  const avgCompletionRate =
    days.filter((d) => d.sessionCount > 0).length > 0
      ? days
          .filter((d) => d.sessionCount > 0)
          .reduce((s, d) => s + d.completionRate, 0) / days.filter((d) => d.sessionCount > 0).length
      : 0

  // 峰值日
  let peakDayMinutes = 0
  let peakDate = start
  for (const d of days) {
    if (d.totalMinutes > peakDayMinutes) {
      peakDayMinutes = d.totalMinutes
      peakDate = d.date
    }
  }

  // 连续天数（区间内最后一段连续有专注的长度）+ 区间内最长连续
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  // streakDays：从最后一个有 session 的 day 往前数连续段
  let streakDays = 0
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].totalMinutes > 0) streakDays++
    else if (streakDays > 0) break
  }
  let maxStreak = 0
  let cur = 0
  for (const d of sorted) {
    if (d.totalMinutes > 0) {
      cur++
      maxStreak = Math.max(maxStreak, cur)
    } else {
      cur = 0
    }
  }

  return {
    startDate: start,
    endDate: end,
    days,
    streakDays,
    totalMinutes: Math.round(totalMinutes * 2) / 2,
    avgDailyMin: Math.round(avgDailyMin * 10) / 10,
    avgScore: Math.round(avgScore),
    peakDayMinutes: Math.round(peakDayMinutes * 2) / 2,
    peakDate,
    avgCompletionRate: Math.round(avgCompletionRate * 100) / 100,
    maxStreak,
  }
}

/** 最近 N 天（以今天为 right endpoint） */
export function lastNDays(n: number, sessions?: FocusSession[]): FocusRangeSummary {
  const today = new Date()
  const end = dayKey(today.toISOString())!
  const start = new Date()
  start.setDate(start.getDate() - (n - 1))
  const s = dayKey(start.toISOString())!
  return aggregateRange(s, end, sessions)
}

/** 本周（周一到今天） */
export function thisWeek(sessions?: FocusSession[]): FocusRangeSummary {
  const today = new Date()
  const dow = today.getDay() || 7 // 周日=7
  const monday = new Date(today)
  monday.setDate(today.getDate() - (dow - 1))
  const start = dayKey(monday.toISOString())!
  const end = dayKey(today.toISOString())!
  return aggregateRange(start, end, sessions)
}

/** 本月 */
export function thisMonth(sessions?: FocusSession[]): FocusRangeSummary {
  const today = new Date()
  const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  const end = dayKey(today.toISOString())!
  return aggregateRange(start, end, sessions)
}

/** 累计到今天的最佳连续天数（全量 sessions） */
export function bestStreak(sessions?: FocusSession[]): { streak: number; endDate: string | null } {
  const all = sessions ?? storage.getSessions()
  if (all.length === 0) return { streak: 0, endDate: null }

  const activeDays = new Set<string>()
  for (const s of all) {
    if (s.status !== 'completed') continue
    const d = dayKey(s.startedAt ?? s.completedAt)
    if (d) activeDays.add(d)
  }
  if (activeDays.size === 0) return { streak: 0, endDate: null }

  const sorted = [...activeDays].sort()
  let best = 0
  let cur = 0
  let last: string | null = null
  let curEnd: string | null = null
  let bestEnd: string | null = null
  for (const d of sorted) {
    if (last) {
      const lastD = new Date(last)
      const curD = new Date(d)
      const diff = Math.round((curD.getTime() - lastD.getTime()) / 86400000)
      if (diff === 1) {
        cur++
        curEnd = d
      } else {
        cur = 1
        curEnd = d
      }
    } else {
      cur = 1
      curEnd = d
    }
    if (cur > best) {
      best = cur
      bestEnd = curEnd
    }
    last = d
  }
  return { streak: best, endDate: bestEnd }
}
