// ============================================================
// INCR-558：跨域因素关联（对标 Apple 情绪 × 生活方式关联）
// 把情绪与睡眠/运动/专注/正念交叉呈现。跨模块只读、纯函数、零网络、
// 经桥接取数避免循环依赖——调用方传入已按日聚合的 DayFactor。
// ============================================================
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_VALENCE } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 单日的生活方式因素（均由其他模块桥接聚合后传入，本引擎只读） */
export interface DayFactor {
  dateKey: string
  sleepMinutes?: number
  exerciseMinutes?: number
  focusMinutes?: number
  mindfulnessMinutes?: number
}

export type FactorKey = keyof Omit<DayFactor, 'dateKey'>

export const FACTOR_META: Record<FactorKey, { label: string; unit: string }> = {
  sleepMinutes: { label: '睡眠', unit: '分钟' },
  exerciseMinutes: { label: '运动', unit: '分钟' },
  focusMinutes: { label: '专注', unit: '分钟' },
  mindfulnessMinutes: { label: '正念', unit: '分钟' },
}

export const FACTOR_KEYS: FactorKey[] = ['sleepMinutes', 'exerciseMinutes', 'focusMinutes', 'mindfulnessMinutes']

/** 一组记录的平均价态 */
export function avgValence(records: EmotionRecord[]): number {
  if (!records.length) return 0
  return records.reduce((s, r) => s + (EMOTION_VALENCE[r.type] ?? 0), 0) / records.length
}

/** 单因素影响力：有该因素日的均价态 vs 无该因素日的均价态 */
export interface FactorImpact {
  factor: FactorKey
  label: string
  withFactor: number
  withoutFactor: number
  delta: number
  presentDays: number
}

export function factorImpact(
  factor: FactorKey,
  dayFactors: DayFactor[],
  recordsByDay: Map<string, EmotionRecord[]>,
): FactorImpact {
  const withF: number[] = []
  const withoutF: number[] = []
  let presentDays = 0
  for (const df of dayFactors) {
    const recs = recordsByDay.get(df.dateKey) ?? []
    const has = typeof df[factor] === 'number' && (df[factor] as number) > 0
    if (has) {
      presentDays++
      if (recs.length) withF.push(avgValence(recs))
    } else if (recs.length) {
      withoutF.push(avgValence(recs))
    }
  }
  const mean = (arr: number[]) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0)
  const withFactor = mean(withF)
  const withoutFactor = mean(withoutF)
  return {
    factor,
    label: FACTOR_META[factor].label,
    withFactor,
    withoutFactor,
    delta: withFactor - withoutFactor,
    presentDays,
  }
}

/** 按影响力绝对值排序（最有影响的排前） */
export function rankFactors(impacts: FactorImpact[]): FactorImpact[] {
  return [...impacts].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
}

/** 聚合：把情绪记录按本地日历日分组，并算出各因素影响力 */
export function collectDayFactors(
  dayFactors: DayFactor[],
  records: EmotionRecord[],
): { impacts: FactorImpact[]; recordsByDay: Map<string, EmotionRecord[]>; days: number } {
  const recordsByDay = new Map<string, EmotionRecord[]>()
  for (const r of records) {
    // 用本地日历日分组（与全模块 / body / timer 的 getLocalDateKey 约定一致，避免 UTC 切片错位）
    const key = getLocalDateKey(new Date(r.createdAt))
    const arr = recordsByDay.get(key) ?? []
    arr.push(r)
    recordsByDay.set(key, arr)
  }
  const impacts = rankFactors(FACTOR_KEYS.map(f => factorImpact(f, dayFactors, recordsByDay)))
  return { impacts, recordsByDay, days: recordsByDay.size }
}

/** 便捷：从一组记录直接构建「某因素存在日 vs 不存在日」的对比（供 UI 快速预览某因素） */
export function factorImpactFor(factor: FactorKey, dayFactors: DayFactor[], records: EmotionRecord[]): FactorImpact {
  const recordsByDay = new Map<string, EmotionRecord[]>()
  for (const r of records) {
    const key = getLocalDateKey(new Date(r.createdAt))
    const arr = recordsByDay.get(key) ?? []
    arr.push(r)
    recordsByDay.set(key, arr)
  }
  return factorImpact(factor, dayFactors, recordsByDay)
}

export type { EmotionType }
