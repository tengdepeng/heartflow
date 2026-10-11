// ============================================================
// 身体温室 · 补水分析引擎（INCR-590）
// 个性化每日饮水目标 / 进度 / 逐日补水 / 温和陈述
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 目标按「体重 × 30ml/kg + 活动量补偿」估算，属参考区间，非医疗口径；
// - 进度只做「已记录 / 参考目标」的对照，不下「喝够没」的结论；
// - 文案为中性事实陈述，不使用催促、评判或比较措辞。
// ============================================================

import { BODY_METRIC_META, DEFAULT_WATER_GOAL_ML } from './types'
import type { BodyMetric } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 基础补水系数：每公斤体重 30ml（与营养引擎口径一致） */
export const HYDRATION_ML_PER_KG = 30
/** 活动量补偿：每分钟运动 +8ml（≈480ml/小时） */
export const HYDRATION_ML_PER_EXERCISE_MIN = 8
/** 无体重记录时的兜底体重（kg），仅用于估算参考目标 */
export const DEFAULT_BODY_WEIGHT_KG = 60
/** 参考目标夹取下限（ml） */
export const WATER_GOAL_MIN_ML = 1200
/** 参考目标夹取上限（ml） */
export const WATER_GOAL_MAX_ML = 4000

/** 补水状态：未记录 / 记录中 / 接近 / 达到 / 超出 */
export type HydrationStatus = 'empty' | 'partial' | 'near' | 'reached' | 'over'

export interface HydrationProgress {
  /** 已记录（ml） */
  intakeMl: number
  /** 参考目标（ml） */
  goalMl: number
  /** 进度百分比 0-100（超出目标仍为 100，超出量见 overMl） */
  percent: number
  /** 距参考目标还差的量（ml，达标/超出为 0） */
  remainingMl: number
  /** 超出参考目标的量（ml，未超出为 0） */
  overMl: number
  status: HydrationStatus
  hasIntake: boolean
}

export interface WaterDayTotal {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 当日补水合计（ml） */
  ml: number
  hasData: boolean
}

function toPositiveInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

/**
 * 个性化每日饮水参考目标（ml）。
 * 基线 = 体重 × 30ml/kg（缺体重时回落 DEFAULT_BODY_WEIGHT_KG），
 * 再按当日活动量 +8ml/分钟补偿，最后夹取到 [1200, 4000]。
 */
export function computeWaterGoal(weightKg?: number | null, exerciseMinutes?: number | null): number {
  const weight = toPositiveInt(weightKg) > 0 ? (weightKg as number) : DEFAULT_BODY_WEIGHT_KG
  const minutes = toPositiveInt(exerciseMinutes)
  const raw = weight * HYDRATION_ML_PER_KG + minutes * HYDRATION_ML_PER_EXERCISE_MIN
  return Math.max(WATER_GOAL_MIN_ML, Math.min(WATER_GOAL_MAX_ML, Math.round(raw)))
}

/** 补水进度：已记录 / 参考目标 的对照 */
export function hydrationProgress(intakeMl: number, goalMl: number = DEFAULT_WATER_GOAL_ML): HydrationProgress {
  const intake = toPositiveInt(intakeMl)
  const goal = toPositiveInt(goalMl) > 0 ? toPositiveInt(goalMl) : DEFAULT_WATER_GOAL_ML
  const ratio = intake / goal
  const percent = Math.min(100, Math.round(ratio * 100))
  const remainingMl = Math.max(0, goal - intake)
  const overMl = Math.max(0, intake - goal)

  let status: HydrationStatus = 'empty'
  if (intake <= 0) status = 'empty'
  else if (ratio > 1) status = 'over'
  else if (ratio >= 1) status = 'reached'
  else if (ratio >= 0.8) status = 'near'
  else status = 'partial'

  return { intakeMl: intake, goalMl: goal, percent, remainingMl, overMl, status, hasIntake: intake > 0 }
}

/** 中性陈述：只描述已记录与参考目标的关系，不作评价 */
export function hydrationAdvice(progress: HydrationProgress): string {
  if (!progress.hasIntake) return '今天还没有补水记录。想记的时候，点一下就好。'
  const intake = formatWaterVolume(progress.intakeMl)
  switch (progress.status) {
    case 'partial':
      return `已记录 ${intake}，距参考目标 ${formatWaterVolume(progress.remainingMl)}。`
    case 'near':
      return `已记录 ${intake}，已接近今天的参考目标。`
    case 'reached':
      return `已记录 ${intake}，与今天的参考目标一致。`
    case 'over':
      return `已记录 ${intake}，超出参考目标 ${formatWaterVolume(progress.overMl)}。`
    default:
      return ''
  }
}

function metricDateKey(m: BodyMetric): string {
  if (typeof m.date === 'string' && m.date) return m.date
  return m.timestamp ? getLocalDateKey(new Date(m.timestamp)) : ''
}

/** 近 N 个本地日历日的补水合计（升序，含今天） */
export function waterIntakeByDay(metrics: ReadonlyArray<BodyMetric>, windowDays = 7): WaterDayTotal[] {
  const days = Number.isFinite(windowDays) && windowDays > 0 ? Math.floor(windowDays) : 7
  const byDate = new Map<string, number>()
  for (const m of metrics) {
    if (!m || m.type !== 'water') continue
    const key = metricDateKey(m)
    if (!key) continue
    byDate.set(key, (byDate.get(key) ?? 0) + toPositiveInt(m.value))
  }

  const out: WaterDayTotal[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const date = getLocalDateKey(d)
    const hasData = byDate.has(date)
    out.push({ date, ml: hasData ? Math.round(byDate.get(date) as number) : 0, hasData })
  }
  return out
}

/** 今日补水合计（ml） */
export function todayWaterIntake(metrics: ReadonlyArray<BodyMetric>): number {
  const today = getLocalDateKey(new Date())
  return metrics
    .filter(m => m && m.type === 'water' && metricDateKey(m) === today)
    .reduce((sum, m) => sum + toPositiveInt(m.value), 0)
}

/** 最近一条体重记录（kg），无记录返回 null */
export function latestWeightKg(metrics: ReadonlyArray<BodyMetric>): number | null {
  let best: BodyMetric | null = null
  let bestTs = -Infinity
  for (const m of metrics) {
    if (!m || m.type !== 'weight') continue
    if (toPositiveInt(m.value) <= 0) continue
    const ts = m.timestamp ? new Date(m.timestamp).getTime() : NaN
    const score = Number.isFinite(ts) ? ts : 0
    if (score >= bestTs) { bestTs = score; best = m }
  }
  return best ? toPositiveInt(best.value) : null
}

/** 今日运动合计（分钟） */
export function todayExerciseMinutes(metrics: ReadonlyArray<BodyMetric>): number {
  const today = getLocalDateKey(new Date())
  return metrics
    .filter(m => m && m.type === 'exercise' && metricDateKey(m) === today)
    .reduce((sum, m) => sum + toPositiveInt(m.value), 0)
}

/** ml → 中性容量文案（≥1000 显示 L，保留一位小数并去掉多余的 .0） */
export function formatWaterVolume(ml: number): string {
  const v = toPositiveInt(ml)
  if (v >= 1000) {
    const l = Math.round(v / 100) / 10
    return `${l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)} L`
  }
  return `${v} ml`
}

/** 供 UI 复用的补水指标元数据（标签/图标/单位） */
export const WATER_METRIC_META = BODY_METRIC_META.water