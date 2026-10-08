// ============================================================
// INCR-563：呈现式意志力感知（市面借鉴反哺 · 规格意志力群）
// 对标规格意志力模型（只呈现，绝不评分/处方/游戏化）：
//   #82 习惯自动化（省意志力） → habitAutomation（强度等级分布 + 已自动化占比）
//   #74 意志力任务成本分类     → taskCostDistribution（难度构成，成本中性代理）
//   #83 意志力昼夜节律         → willpowerCircadian（仪式触发时段偏好，粗粒度代理）
//
// 永久不做（与宪法第4条「只呈现不评判」硬冲突，且无任何数据底座）：
//   #73 意志力存量 / #75 恢复饱和 / #76 启动阻力 / #78 诱惑吸引力 / #79 目标承诺强度 /
//   #80 意志力反弹透支 / #81 环境诱惑负荷 / #84 意志力-身心权衡
//   （Heartflow 全库无 willpower/temptation/commitment 采集字段，落地=造假。）
//
// 宪法约束：本引擎只做只读聚合，输出中性数据（分布/占比/计数），不评分、不评判、
// 不推送、零网络。UI 层须以中性措辞呈现（"你的习惯里已稳固的有多少"，而非"你意志力强/弱"）。
// #82 直接复用既有 habit-strength「稳固度」模型（INCR-529）：强度越高=习惯越自动化=
// 越省意志力，零新数据、零游戏化。#83 因 Habit 仅存本地日键（无时刻），无法算真实
// 昼夜曲线，改用 DailyRitual.triggerTime 作时段偏好代理，并在 UI/记忆中标注为粗粒度。
// ============================================================

import type { Habit, DailyRitual, HabitDifficulty } from './types'
import { HABIT_DIFFICULTY_META } from './types'
import { computeHabitStrength, strengthLevel, type StrengthLevel } from './habit-strength'

const LEVEL_ORDER: StrengthLevel[] = ['弱', '中', '稳', '强', '极强']

// ----------------------------------------------------------------------------
// #82 习惯自动化（省意志力）：强度等级分布 + 已自动化占比
// 强度（0~100，渐近不清零）→ 等级（弱/中/稳/强/极强）；高等级=习惯已自动化=省意志力。
// ----------------------------------------------------------------------------
export interface AutomationLevelBucket {
  level: StrengthLevel
  count: number
  share: number
}

export interface HabitAutomation {
  totalHabits: number
  /** 五个固定等级桶（弱→极强） */
  levelBuckets: AutomationLevelBucket[]
  /** 已自动化（强+极强，strength≥65）的习惯数 */
  automatedCount: number
  /** 已自动化占比 0..1 */
  automatedShare: number
  /** 中位强度 0..100 */
  medianStrength: number
}

export function habitAutomation(habits: Habit[]): HabitAutomation {
  const valid = habits.filter((h) => h.enabled !== false)
  const counts: Record<StrengthLevel, number> = { 弱: 0, 中: 0, 稳: 0, 强: 0, 极强: 0 }
  const strengths: number[] = []
  for (const h of valid) {
    const s = computeHabitStrength(h)
    strengths.push(s)
    counts[strengthLevel(s)]++
  }
  const total = valid.length
  const levelBuckets = LEVEL_ORDER.map((level) => ({
    level,
    count: counts[level],
    share: total ? counts[level] / total : 0,
  }))
  const automatedCount = counts['强'] + counts['极强']
  const automatedShare = total ? automatedCount / total : 0

  const sorted = [...strengths].sort((a, b) => a - b)
  let medianStrength = 0
  if (sorted.length) {
    const mid = Math.floor(sorted.length / 2)
    medianStrength = sorted.length % 2
      ? sorted[mid]
      : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
  }

  return { totalHabits: total, levelBuckets, automatedCount, automatedShare, medianStrength }
}

// ----------------------------------------------------------------------------
// #74 意志力任务成本分类：习惯难度构成（中性的「成本」代理）
// 不评判"该不该做难的"，只呈现你立下的习惯按难度（简单/中等/困难/极限）的分布。
// ----------------------------------------------------------------------------
export interface DifficultyBucket {
  difficulty: HabitDifficulty
  label: string
  count: number
  share: number
}

export interface TaskCostDistribution {
  totalHabits: number
  buckets: DifficultyBucket[]
}

export function taskCostDistribution(habits: Habit[]): TaskCostDistribution {
  const valid = habits.filter((h) => h.enabled !== false)
  const order: HabitDifficulty[] = ['easy', 'medium', 'hard', 'extreme']
  const counts: Record<HabitDifficulty, number> = { easy: 0, medium: 0, hard: 0, extreme: 0 }
  for (const h of valid) {
    counts[h.difficulty] = (counts[h.difficulty] ?? 0) + 1
  }
  const total = valid.length
  const buckets = order.map((d) => ({
    difficulty: d,
    label: HABIT_DIFFICULTY_META[d].label,
    count: counts[d],
    share: total ? counts[d] / total : 0,
  }))
  return { totalHabits: total, buckets }
}

// ----------------------------------------------------------------------------
// #83 意志力昼夜节律：仪式触发时段偏好（粗粒度代理）
// Habit 仅存本地日键（无时刻），无法算真实意志力昼夜曲线；改用 DailyRitual.triggerTime
// 呈现「你安排自律动作/仪式的时段偏好」，作为昼夜节律的粗粒度代理（已在 UI/记忆标注）。
// ----------------------------------------------------------------------------
export type DayPhase = 'morning' | 'afternoon' | 'evening' | 'anytime'

export interface PhaseBucket {
  phase: DayPhase
  label: string
  count: number
  share: number
}

export interface WillpowerCircadian {
  totalRituals: number
  phaseBuckets: PhaseBucket[]
  /** 有明确时段偏好（非「不限」）的占比 0..1 */
  scheduledShare: number
}

export function willpowerCircadian(rituals: DailyRitual[]): WillpowerCircadian {
  const valid = rituals.filter((r) => r.enabled !== false)
  const order: DayPhase[] = ['morning', 'afternoon', 'evening', 'anytime']
  const labels: Record<DayPhase, string> = {
    morning: '清晨',
    afternoon: '午后',
    evening: '夜晚',
    anytime: '不限',
  }
  const counts: Record<DayPhase, number> = { morning: 0, afternoon: 0, evening: 0, anytime: 0 }
  for (const r of valid) {
    counts[r.triggerTime] = (counts[r.triggerTime] ?? 0) + 1
  }
  const total = valid.length
  const phaseBuckets = order.map((p) => ({
    phase: p,
    label: labels[p],
    count: counts[p],
    share: total ? counts[p] / total : 0,
  }))
  const scheduledShare = total ? (counts.morning + counts.afternoon + counts.evening) / total : 0
  return { totalRituals: total, phaseBuckets, scheduledShare }
}
