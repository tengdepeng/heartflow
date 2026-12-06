// ============================================================
// 长期趋势（超级自定义 · 沉默默认）
// 把散落在情绪花房 / 身体温室的三条曲线（情绪强度、运动分钟、
// 活动分钟）按统一时间窗口聚合，供「长期趋势」面板只读呈现。
//
// 设计纪律：
// - 总开关默认关：旧安装用户升级后不会被静默加上新面板（零行为变化）。
// - 窗口默认 30 天：与情绪面板既有口径一致，不擅自改变既有图表。
// - 纯函数聚合：不依赖 Vue / 原生能力，可单测；组件只做呈现。
// - 只呈现不评判：沿用早期蓝图「不做目标评判、不做建议」的身体三环哲学。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

export const WELLNESS_ON_KEY = 'ui:wellness-trends-on'
export const WELLNESS_WINDOW_KEY = 'ui:wellness-window'

export const WELLNESS_WINDOWS = [7, 30, 90] as const
export type WellnessWindow = (typeof WELLNESS_WINDOWS)[number]

export interface TrendPoint {
  /** YYYY-MM-DD（本地日键，定长可字典序） */
  date: string
  value: number
}

function normalizeWindow(raw: unknown): WellnessWindow {
  return WELLNESS_WINDOWS.includes(raw as WellnessWindow) ? (raw as WellnessWindow) : 30
}

// 模块级单例：所有视图共享同一份状态（与 useAppearance 同款模式）
const enabled = ref<boolean>(storage.getKV<boolean>(WELLNESS_ON_KEY, false))
const windowDays = ref<WellnessWindow>(
  normalizeWindow(storage.getKV<number>(WELLNESS_WINDOW_KEY, 30)),
)

export interface WellnessTrendControl {
  enabled: Ref<boolean>
  windowDays: Ref<WellnessWindow>
  setEnabled: (on: boolean) => void
  setWindowDays: (days: WellnessWindow) => void
  windows: readonly WellnessWindow[]
}

export function useWellnessTrends(): WellnessTrendControl {
  function setEnabled(on: boolean): void {
    enabled.value = on
    storage.setKV(WELLNESS_ON_KEY, on)
  }

  function setWindowDays(days: WellnessWindow): void {
    const next = normalizeWindow(days)
    windowDays.value = next
    storage.setKV(WELLNESS_WINDOW_KEY, next)
  }

  return { enabled, windowDays, setEnabled, setWindowDays, windows: WELLNESS_WINDOWS }
}

/** 最近 days 天的本地日键（含今日，升序）；todayKey 必须 YYYY-MM-DD */
export function dateKeysOf(days: number, todayKey: string): string[] {
  const parts = todayKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return []
  const [y, m, d] = parts as [number, number, number]
  const out: string[] = []
  for (let i = Math.max(0, Math.floor(days)) - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1, d - i)
    const mm = String(dt.getMonth() + 1).padStart(2, '0')
    const dd = String(dt.getDate()).padStart(2, '0')
    out.push(`${dt.getFullYear()}-${mm}-${dd}`)
  }
  return out
}

/**
 * 按日聚合；缺失日期补 0（折线连续，不因无记录断开）。
 * mode='sum' 用于分钟数，'avg' 用于情绪强度等量表值。
 */
export function aggregateByDate<T>(
  items: readonly T[],
  days: number,
  todayKey: string,
  dateOf: (item: T) => string,
  valueOf: (item: T) => number,
  mode: 'sum' | 'avg' = 'sum',
): TrendPoint[] {
  const keys = dateKeysOf(days, todayKey)
  const buckets = new Map<string, { sum: number; count: number }>()
  for (const key of keys) buckets.set(key, { sum: 0, count: 0 })

  for (const item of items) {
    const key = dateOf(item)
    const bucket = buckets.get(key)
    if (!bucket) continue
    const value = valueOf(item)
    if (!Number.isFinite(value)) continue
    bucket.sum += value
    bucket.count += 1
  }

  return keys.map(date => {
    const bucket = buckets.get(date)!
    return {
      date,
      value: bucket.count === 0
        ? 0
        : (mode === 'avg' ? bucket.sum / bucket.count : bucket.sum),
    }
  })
}

/** 今日运动分钟（供三环「带入」用；非法/负时长一律忽略） */
export function todayExerciseMinutes<T>(
  records: readonly T[],
  todayKey: string,
  dateOf: (item: T) => string,
  durationOf: (item: T) => number,
): number {
  let total = 0
  for (const item of records) {
    if (dateOf(item) !== todayKey) continue
    const minutes = durationOf(item)
    if (!Number.isFinite(minutes) || minutes <= 0) continue
    total += minutes
  }
  return Math.round(total)
}
