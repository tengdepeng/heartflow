// ============================================================
// INCR-560：呈现式情绪动力学（市面借鉴反哺 · 规格情绪池）
// 对标规格情绪池模型：
//   #9  情绪基线回归      → valenceBaseline（均价态 + 中性趋势）
//   #23 压力累积释放      → stressAccumulation（压力事件累积/释放曲线）
//   #30 情绪惯性衰减      → emotionInertia（同类型连续段）
//   #31 情绪资源占用      → emotionResourceShare（正负向占比，中性分割）
//   #32 情绪切换代价      → emotionSwitching（相邻切换频率）
//   #33 情绪疲劳累积      → emotionFatigue（负向负荷累积曲线）
//   #29 效价×唤醒         → 已建 INCR-552 心情格（能量×愉悦），本引擎不重复。
//   #24 期望落差(挫败)    → 需"期望值"输入，当前无采集，本波不做。
//
// 宪法约束：本引擎只做只读聚合，全部输出为中性数据（曲线/占比/计数），
// 不评分、不评判、不推送、零网络。复用 EMOTION_VALENCE（仅量化用于关联，
// 不表达好坏，与 INCR-558 因子关联口径一致）。UI 层须以中性措辞呈现。
// ============================================================

import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_VALENCE } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 用于"压力累积"的中性分类：仅作曲线构造，不表达好坏 */
const STRESS_TYPES: EmotionType[] = ['anxious', 'angry', 'sad']
const RELEASE_TYPES: EmotionType[] = ['happy', 'calm']

/** 按记录时间升序返回副本（unshift 存入使 records 为倒序，时间序列/惯性/切换须按真实时序） */
function byChrono(records: EmotionRecord[]): EmotionRecord[] {
  return [...records].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
}

// ----------------------------------------------------------------------------
// #9 情绪基线回归：全期均价态 + 中性趋势（线性最小二乘斜率）
// ----------------------------------------------------------------------------
export interface ValenceBaseline {
  /** 全期均价态（-1..1） */
  mean: number
  /** 每日趋势斜率（中性，正=整体走高、负=整体走低） */
  slope: number
  trend: 'rising' | 'falling' | 'flat'
  /** 按本地日的日均价态序列（呈现用，避免 UTC 切片错位） */
  points: { dateKey: string; valence: number }[]
}

export function valenceBaseline(records: EmotionRecord[]): ValenceBaseline {
  if (!records.length) {
    return { mean: 0, slope: 0, trend: 'flat', points: [] }
  }
  // 按本地日聚合均价态
  const byDay = new Map<string, number[]>()
  for (const r of records) {
    const key = getLocalDateKey(new Date(r.createdAt))
    const arr = byDay.get(key) ?? []
    arr.push(EMOTION_VALENCE[r.type] ?? 0)
    byDay.set(key, arr)
  }
  const points = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([dateKey, vals]) => ({
      dateKey,
      valence: vals.reduce((s, v) => s + v, 0) / vals.length,
    }))
  const mean = records.reduce((s, r) => s + (EMOTION_VALENCE[r.type] ?? 0), 0) / records.length
  // 最小二乘斜率（以日期序号为 x，均价态为 y）
  const n = points.length
  if (n < 2) {
    return { mean, slope: 0, trend: 'flat', points }
  }
  const xMean = (n - 1) / 2
  const yMean = points.reduce((s, p) => s + p.valence, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (points[i].valence - yMean)
    den += (i - xMean) * (i - xMean)
  }
  const slope = den === 0 ? 0 : num / den
  // 趋势阈值：斜率绝对值 > 0.02/日 视为有方向（中性描述，不评判走向好坏）
  const trend: ValenceBaseline['trend'] =
    slope > 0.02 ? 'rising' : slope < -0.02 ? 'falling' : 'flat'
  return { mean, slope, trend, points }
}

// ----------------------------------------------------------------------------
// #23 压力累积释放：压力型事件累积、释放型事件回落（曲线，中性）
// ----------------------------------------------------------------------------
export interface StressPoint {
  dateKey: string
  cumulative: number
}

export interface StressAccumulation {
  points: StressPoint[]
  /** 当前累积值 */
  current: number
  /** 历史峰值 */
  peak: number
  /** 释放事件次数 */
  releases: number
}

export function stressAccumulation(records: EmotionRecord[]): StressAccumulation {
  const chrono = byChrono(records)
  let cumulative = 0
  let peak = 0
  let releases = 0
  const points: StressPoint[] = []
  let lastKey = ''
  for (const r of chrono) {
    if (STRESS_TYPES.includes(r.type)) {
      cumulative += 1
    } else if (RELEASE_TYPES.includes(r.type)) {
      cumulative = Math.max(0, cumulative - 1)
      releases += 1
    }
    if (cumulative > peak) peak = cumulative
    const key = getLocalDateKey(new Date(r.createdAt))
    // 同一天只保留最后一个累积值，保证曲线按日平滑
    if (key !== lastKey) {
      points.push({ dateKey: key, cumulative })
      lastKey = key
    } else {
      points[points.length - 1] = { dateKey: key, cumulative }
    }
  }
  return { points, current: cumulative, peak, releases }
}

// ----------------------------------------------------------------------------
// #30 情绪惯性衰减：同类型连续出现的最长段 / 各类型平均段（中性）
// ----------------------------------------------------------------------------
export interface EmotionInertia {
  /** 最长连续段对应的情绪类型 */
  longestRunType: EmotionType | null
  /** 最长连续天数（按记录条数计） */
  longestRunLength: number
  /** 各类型平均连续段长度 */
  avgRunByType: Partial<Record<EmotionType, number>>
}

export function emotionInertia(records: EmotionRecord[]): EmotionInertia {
  const chrono = byChrono(records)
  if (!chrono.length) {
    return { longestRunType: null, longestRunLength: 0, avgRunByType: {} }
  }
  const runs: { type: EmotionType; len: number }[] = []
  let curType: EmotionType | null = null
  let curLen = 0
  for (const r of chrono) {
    if (r.type === curType) {
      curLen += 1
    } else {
      if (curType !== null) runs.push({ type: curType, len: curLen })
      curType = r.type
      curLen = 1
    }
  }
  if (curType !== null) runs.push({ type: curType, len: curLen })

  let longestRunType: EmotionType | null = null
  let longestRunLength = 0
  const sumByType: Partial<Record<EmotionType, number>> = {}
  const countByType: Partial<Record<EmotionType, number>> = {}
  for (const run of runs) {
    if (run.len > longestRunLength) {
      longestRunLength = run.len
      longestRunType = run.type
    }
    sumByType[run.type] = (sumByType[run.type] ?? 0) + run.len
    countByType[run.type] = (countByType[run.type] ?? 0) + 1
  }
  const avgRunByType: Partial<Record<EmotionType, number>> = {}
  for (const t of Object.keys(sumByType) as EmotionType[]) {
    const c = countByType[t] ?? 1
    avgRunByType[t] = (sumByType[t] ?? 0) / c
  }
  return { longestRunType, longestRunLength, avgRunByType }
}

// ----------------------------------------------------------------------------
// #31 情绪资源占用：正向/负向/中性占比（中性分割，不评判好坏）
// ----------------------------------------------------------------------------
export interface EmotionResourceShare {
  positivePct: number
  negativePct: number
  neutralPct: number
  counts: Record<EmotionType, number>
}

export function emotionResourceShare(records: EmotionRecord[]): EmotionResourceShare {
  const counts: Record<EmotionType, number> = {
    happy: 0,
    calm: 0,
    sad: 0,
    anxious: 0,
    angry: 0,
  }
  for (const r of records) counts[r.type] = (counts[r.type] ?? 0) + 1
  const total = records.length || 1
  const positive = counts.happy + counts.calm
  const negative = counts.sad + counts.anxious + counts.angry
  const neutral = total - positive - negative
  return {
    positivePct: (positive / total) * 100,
    negativePct: (negative / total) * 100,
    neutralPct: (neutral / total) * 100,
    counts,
  }
}

// ----------------------------------------------------------------------------
// #32 情绪切换代价：相邻记录的类型切换频率（中性）
// ----------------------------------------------------------------------------
export interface EmotionSwitching {
  /** 切换次数（相邻不同类型） */
  transitions: number
  /** 切换频率 = 切换数 / (记录数-1) */
  rate: number
  /** 最高频切换对 */
  mostFrequentTransition: [EmotionType, EmotionType] | null
  /** 各切换对计数 */
  transitionCounts: Record<string, number>
}

export function emotionSwitching(records: EmotionRecord[]): EmotionSwitching {
  const chrono = byChrono(records)
  if (chrono.length < 2) {
    return { transitions: 0, rate: 0, mostFrequentTransition: null, transitionCounts: {} }
  }
  let transitions = 0
  const transitionCounts: Record<string, number> = {}
  let topPair: [EmotionType, EmotionType] | null = null
  let topCount = 0
  for (let i = 1; i < chrono.length; i++) {
    if (chrono[i].type !== chrono[i - 1].type) {
      transitions += 1
      const pair: [EmotionType, EmotionType] = [chrono[i - 1].type, chrono[i].type]
      const key = `${pair[0]}→${pair[1]}`
      const c = (transitionCounts[key] ?? 0) + 1
      transitionCounts[key] = c
      if (c > topCount) {
        topCount = c
        topPair = pair
      }
    }
  }
  return {
    transitions,
    rate: transitions / (chrono.length - 1),
    mostFrequentTransition: topPair,
    transitionCounts,
  }
}

// ----------------------------------------------------------------------------
// #33 情绪疲劳累积：负向价态负荷的累积曲线（中性，无释放回落）
// ----------------------------------------------------------------------------
export interface FatiguePoint {
  dateKey: string
  cumulative: number
}

export interface EmotionFatigue {
  points: FatiguePoint[]
  /** 当前累积负荷 */
  current: number
}

export function emotionFatigue(records: EmotionRecord[]): EmotionFatigue {
  const chrono = byChrono(records)
  let cumulative = 0
  const points: FatiguePoint[] = []
  let lastKey = ''
  for (const r of chrono) {
    const v = EMOTION_VALENCE[r.type] ?? 0
    if (v < 0) cumulative += -v
    const key = getLocalDateKey(new Date(r.createdAt))
    if (key !== lastKey) {
      points.push({ dateKey: key, cumulative })
      lastKey = key
    } else {
      points[points.length - 1] = { dateKey: key, cumulative }
    }
  }
  return { points, current: cumulative }
}
