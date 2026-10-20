// ============================================================
// 留光阁 · 光之庭生长引擎（INCR-656）
//
// 对标 Calm Visualizations — 冥想累计时长 → 5 级生长阶段：
//   seed → sprout → sapling → tree → canopy
//
// 架构约束：
//   - 纯函数（可单测），零副作用
//   - 复用 light-streak.ts 的 computeStreakSnapshot（避免重复聚合）
//   - 连续阶段而非连续值（便于 SVG 呈现不同形态）
//   - 零存储写入（纯读取已有 meditations 记录）
// ============================================================

import type { MeditationRecord } from './types'
import { computeStreakSnapshot } from './light-streak'
import type { StreakSnapshot } from './light-streak'

// ============================================================
// 5 级生长阶段
// ============================================================

export type GrowthStage = 'seed' | 'sprout' | 'sapling' | 'tree' | 'canopy'

export interface GrowthStageMeta {
  /** 阶段名（英文 key） */
  stage: GrowthStage
  /** 中文展示名 */
  label: string
  /** 图标 emoji */
  icon: string
  /** 累计分钟阈值（到达此分钟数 = 进入此阶段） */
  minMinutes: number
  /** 简短温和描述 */
  hint: string
  /** SVG 呈现用的视觉参数 */
  visual: {
    /** 树高比例 0-1 */
    heightRatio: number
    /** 树冠半径比例 0-1 */
    canopyRatio: number
    /** 叶片数量（决定星点密度） */
    leaves: number
    /** 树干粗细 0-1 */
    trunkWidth: number
  }
}

/** 5 级生长阶段定义（按累计冥想分钟数递增） */
export const GROWTH_STAGES: GrowthStageMeta[] = [
  {
    stage: 'seed',
    label: '种子',
    icon: '🌰',
    minMinutes: 0,
    hint: '冥想从一颗种子开始，耐心浇灌',
    visual: { heightRatio: 0.08, canopyRatio: 0, leaves: 0, trunkWidth: 0.1 },
  },
  {
    stage: 'sprout',
    label: '萌芽',
    icon: '🌱',
    minMinutes: 60,      // 1 小时
    hint: '初见绿芽，坚持每日几分钟',
    visual: { heightRatio: 0.2, canopyRatio: 0.15, leaves: 3, trunkWidth: 0.15 },
  },
  {
    stage: 'sapling',
    label: '树苗',
    icon: '🌿',
    minMinutes: 300,     // 5 小时
    hint: '根系渐深，枝桠开始伸展',
    visual: { heightRatio: 0.4, canopyRatio: 0.3, leaves: 7, trunkWidth: 0.22 },
  },
  {
    stage: 'tree',
    label: '成树',
    icon: '🌳',
    minMinutes: 1200,    // 20 小时
    hint: '枝叶繁茂，可为他人遮荫',
    visual: { heightRatio: 0.7, canopyRatio: 0.55, leaves: 14, trunkWidth: 0.32 },
  },
  {
    stage: 'canopy',
    label: '繁茂',
    icon: '🌲',
    minMinutes: 4800,    // 80 小时
    hint: '光之庭已成，每一次冥想都是一道光',
    visual: { heightRatio: 1, canopyRatio: 0.85, leaves: 24, trunkWidth: 0.42 },
  },
]

// ============================================================
// 纯函数入口
// ============================================================

/** 计算累计冥想分钟数（跳过 archived） */
export function computeTotalMinutes(records: MeditationRecord[]): number {
  let sum = 0
  for (const r of records) {
    if (r.archived) continue
    sum += r.duration || 0
  }
  return sum
}

/** 计算冥想次数（跳过 archived） */
export function computeTotalSessions(records: MeditationRecord[]): number {
  let count = 0
  for (const r of records) {
    if (r.archived) continue
    count++
  }
  return count
}

/**
 * 映射累计冥想分钟数 → GrowthStage
 *
 * 边界规则：
 *   < 60  → seed
 *   >= 60 且 < 300  → sprout
 *   >= 300 且 < 1200 → sapling
 *   >= 1200 且 < 4800 → tree
 *   >= 4800 → canopy
 */
export function computeGrowthLevel(totalMinutes: number): GrowthStage {
  if (totalMinutes >= 4800) return 'canopy'
  if (totalMinutes >= 1200) return 'tree'
  if (totalMinutes >= 300) return 'sapling'
  if (totalMinutes >= 60) return 'sprout'
  return 'seed'
}

/**
 * 获取当前阶段的下一个阶段（canopy → 自己）
 */
export function getNextStageMeta(current: GrowthStage): GrowthStageMeta | null {
  const idx = GROWTH_STAGES.findIndex(s => s.stage === current)
  if (idx < 0 || idx >= GROWTH_STAGES.length - 1) return null
  return GROWTH_STAGES[idx + 1]
}

/**
 * 计算当前阶段的进度百分比（0-100）
 * 在当前阶段的 minMinutes 到下一阶段的 minMinutes 之间线性插值
 * canopy 阶段返回 100
 */
export function computeProgressToNext(totalMinutes: number, current: GrowthStage): number {
  const currentMeta = GROWTH_STAGES.find(s => s.stage === current)
  if (!currentMeta) return 0

  const next = getNextStageMeta(current)
  if (!next) return 100 // canopy 阶段

  const span = next.minMinutes - currentMeta.minMinutes
  const elapsed = totalMinutes - currentMeta.minMinutes
  if (span <= 0) return 100
  return Math.min(100, Math.max(0, Math.round((elapsed / span) * 100)))
}

// ============================================================
// 聚合入口：一次调用拿全部
// ============================================================

export interface GrowthMetrics {
  /** 累计冥想分钟数 */
  totalMinutes: number
  /** 冥想次数 */
  totalSessions: number
  /** 去重活跃天数 */
  activeDays: number
  /** 当前连续天数 */
  currentStreak: number
  /** 最长连续天数 */
  longestStreak: number
  /** 当前生长阶段 */
  stage: GrowthStage
  /** 当前阶段进度百分比（0-100） */
  progressToNext: number
  /** 当前阶段元数据 */
  stageMeta: GrowthStageMeta
  /** 下一阶段元数据（canopy 时为 null） */
  nextStageMeta: GrowthStageMeta | null
}

/**
 * 一次调用拿全部生长指标
 * 复用 light-streak 的 computeStreakSnapshot（避免重复聚合）
 */
export function computeGrowthMetrics(records: MeditationRecord[]): GrowthMetrics {
  const totalMinutes = computeTotalMinutes(records)
  const totalSessions = computeTotalSessions(records)
  const stage = computeGrowthLevel(totalMinutes)
  const stageMeta = GROWTH_STAGES.find(s => s.stage === stage)!
  const nextStageMeta = getNextStageMeta(stage)
  const progressToNext = computeProgressToNext(totalMinutes, stage)

  let currentStreak = 0
  let longestStreak = 0
  let activeDays = 0
  try {
    const snapshot: StreakSnapshot = computeStreakSnapshot(records)
    currentStreak = snapshot.currentStreak
    longestStreak = snapshot.longestStreak
    activeDays = snapshot.totalActiveDays
  } catch {
    // light-streak 异常时降级为 0（纯函数不抛异常给调用方）
  }

  return {
    totalMinutes,
    totalSessions,
    activeDays,
    currentStreak,
    longestStreak,
    stage,
    progressToNext,
    stageMeta,
    nextStageMeta,
  }
}

// ============================================================
// 辅助：格式化分钟数
// ============================================================

/** 把分钟数格式化为 "Xh Ym" 或 "Xm" */
export function formatMinutes(totalMin: number): string {
  if (totalMin < 60) return `${totalMin} 分钟`
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}
