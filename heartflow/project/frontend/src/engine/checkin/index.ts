// ============================================================
// 每日签到引擎（对标差距 #4：签到度 Dashboard 聚合）
//
// 定位：纯聚合层，从 Anchor / EmotionRecord / FocusSession / Goal 衍生「每日签到度」
// 数据全读 storage getter，不写 storage，不碰 core.ts
// 签到四维度：锚点 40% + 情绪 20% + 专注 20% + 目标 20%
// ============================================================

import { storage } from '../storage'
import type { Anchor } from '../../modules/anchor/types'
import type { Goal } from '../../modules/goal/types'
import type { EmotionRecord, FocusSession } from '../../types'

/** 单日签到度 */
export interface DailyCheckin {
  /** YYYY-MM-DD */
  date: string
  /** 综合签到度（0–100） */
  score: number
  /** 锚点完成率（0–1） */
  anchorCompletion: number
  /** 当日 must 锚点完成数 */
  mustDone: number
  /** 当日 must 锚点总数 */
  mustTotal: number
  /** 情绪打卡（当日是否有 EmotionRecord） */
  emotionChecked: boolean
  /** 专注打卡（当日是否有 completed session） */
  focusChecked: boolean
  /** 专注分钟数 */
  focusMinutes: number
  /** 目标推进（anchorDone 增量 / anchorCount，0–1） */
  goalProgress: number
  /** 目标锚点总数 */
  goalAnchors: number
  /** 目标锚点已完成数 */
  goalAnchorsDone: number
  /** 各维度明细 */
  breakdown: {
    anchor: number
    emotion: number
    focus: number
    goal: number
  }
}

/** 区间汇总 */
export interface CheckinRangeSummary {
  startDate: string
  endDate: string
  days: DailyCheckin[]
  /** 区间平均分 */
  avgScore: number
  /** 连续签到天数（区间内最后一段） */
  streakDays: number
  /** 最长连续 */
  maxStreak: number
  /** 锚点累计完成数 */
  totalMustDone: number
  /** 锚点总数 */
  totalMustTotal: number
  /** 区间总情绪打卡次数 */
  totalEmotion: number
  /** 区间总专注分钟 */
  totalFocusMinutes: number
}

// ---- 日期工具 ----
function dayKey(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// ============================================================
// 单日签到度
// ============================================================

/** 聚合单日签到度——从锚点/情绪/专注/目标四维度计算 */
export function aggregateDayCheckin(
  date: string,
  anchors: Anchor[],
  emotions: EmotionRecord[],
  sessions: FocusSession[],
  goals: Goal[],
): DailyCheckin {
  // ---- 1) 锚点 ----
  const dayAnchors = anchors.filter((a) => a.targetDate === date)
  const mustAnchors = dayAnchors.filter((a) => a.priority === 'must')
  const mustDone = mustAnchors.filter((a) => a.done).length
  const mustTotal = mustAnchors.length
  const anchorCompletion = mustTotal > 0 ? mustDone / mustTotal : 1 // 无 must 锚点 → 满分
  const anchorScore = mustTotal > 0 ? Math.round(anchorCompletion * 40) : 40 // 无 must 锚点默认得满分（无压力）

  // ---- 2) 情绪 ----
  const emotionChecked = emotions.some((e) => dayKey(e.createdAt) === date)
  const emotionScore = emotionChecked ? 20 : 0

  // ---- 3) 专注 ----
  const dayCompleted = sessions.filter(
    (s) => s.status === 'completed' && (dayKey(s.startedAt) === date || dayKey(s.completedAt) === date),
  )
  const focusMinutes = Math.round(dayCompleted.reduce((sum, s) => sum + s.elapsed / 60000, 0))
  const focusChecked = dayCompleted.length > 0
  const focusScore = focusChecked ? 20 : 0

  // ---- 4) 目标进度 ----
  // 目标整体 anchorDone / anchorCount（跨所有目标，当前快照）
  const goalAnchors = goals.reduce((s, g) => s + g.anchorCount, 0)
  const goalAnchorsDone = goals.reduce((s, g) => s + g.anchorDone, 0)
  const goalProgress = goalAnchors > 0 ? goalAnchorsDone / goalAnchors : 1
  const goalScore = Math.round(goalProgress * 20)

  const score = Math.min(100, anchorScore + emotionScore + focusScore + goalScore)

  return {
    date,
    score,
    anchorCompletion: Math.round(anchorCompletion * 100) / 100,
    mustDone,
    mustTotal,
    emotionChecked,
    focusChecked,
    focusMinutes,
    goalProgress: Math.round(goalProgress * 100) / 100,
    goalAnchors,
    goalAnchorsDone,
    breakdown: {
      anchor: anchorScore,
      emotion: emotionScore,
      focus: focusScore,
      goal: goalScore,
    },
  }
}

/** 从 storage 拉数据 + 聚合单日 */
export function checkToday(date?: string): DailyCheckin {
  const d = date ?? dayKey(new Date().toISOString())!
  return aggregateDayCheckin(
    d,
    storage.getAnchors(),
    storage.getEmotions(),
    storage.getSessions(),
    storage.getGoals(),
  )
}

// ============================================================
// 区间聚合
// ============================================================

/**
 * 聚合 startDate → endDate 区间的每日签到度
 */
export function aggregateCheckinRange(
  start: string,
  end: string,
  opts?: {
    anchors?: Anchor[]
    emotions?: EmotionRecord[]
    sessions?: FocusSession[]
    goals?: Goal[]
    /** G2 全局宽容：返回 true 的日期在连续计算中跳过（不计数、不中断）；不传则零行为变化 */
    isGrace?: (dateKey: string) => boolean
  },
): CheckinRangeSummary {
  const anchors = opts?.anchors ?? storage.getAnchors()
  const emotions = opts?.emotions ?? storage.getEmotions()
  const sessions = opts?.sessions ?? storage.getSessions()
  const goals = opts?.goals ?? storage.getGoals()

  const days: DailyCheckin[] = []
  const startD = new Date(start)
  const endD = new Date(end)
  const cursor = new Date(startD)
  while (cursor <= endD) {
    const d = dayKey(cursor.toISOString())!
    days.push(aggregateDayCheckin(d, anchors, emotions, sessions, goals))
    cursor.setDate(cursor.getDate() + 1)
  }

  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))

  // streak：连续签到天（score > 0 视为签到，无锚点时默认 anchorScore=40，所以有情绪/专注/目标就有分）
  let streakDays = 0
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].score > 0) streakDays++
    else if (opts?.isGrace?.(sorted[i].date)) continue // G2：宽容日跳过，连续不中断
    else if (streakDays > 0) break
  }
  let maxStreak = 0
  let cur = 0
  for (const d of sorted) {
    if (d.score > 0) {
      cur++
      maxStreak = Math.max(maxStreak, cur)
    } else {
      cur = 0
    }
  }

  const avgScore = days.length > 0 ? days.reduce((s, d) => s + d.score, 0) / days.length : 0
  const totalMustDone = days.reduce((s, d) => s + d.mustDone, 0)
  const totalMustTotal = days.reduce((s, d) => s + d.mustTotal, 0)
  const totalEmotion = days.filter((d) => d.emotionChecked).length
  const totalFocusMinutes = Math.round(days.reduce((s, d) => s + d.focusMinutes, 0))

  return {
    startDate: start,
    endDate: end,
    days,
    avgScore: Math.round(avgScore),
    streakDays,
    maxStreak,
    totalMustDone,
    totalMustTotal,
    totalEmotion,
    totalFocusMinutes,
  }
}

/** 最近 N 天签到汇总 */
export function lastNDaysCheckin(n: number): CheckinRangeSummary {
  const today = new Date()
  const end = dayKey(today.toISOString())!
  const start = new Date()
  start.setDate(start.getDate() - (n - 1))
  const s = dayKey(start.toISOString())!
  return aggregateCheckinRange(s, end)
}
