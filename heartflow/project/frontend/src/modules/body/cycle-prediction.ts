// ============================================================
// 身体温室 · 周期预测引擎（INCR-593）
// 周期长度学习 / 下次经期区间 / 生育窗口 / 阶段判定 / 波动陈述
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 全部为「基于历史记录的推算」，属参考区间，非医疗口径；
// - 明确非避孕依据，不给疾病结论、不使用「异常/危险」字眼；
// - 所有日键均走本地日历日，避免 UTC 切日歧义。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

/** 常见周期长度参考区间下限（天） */
export const CYCLE_MIN_DAYS = 21
/** 常见周期长度参考区间上限（天） */
export const CYCLE_MAX_DAYS = 35
/** 无足够样本时的兜底周期长度（天） */
export const DEFAULT_CYCLE_LENGTH = 28
/** 无记录时的兜底经期持续天数 */
export const DEFAULT_PERIOD_DURATION = 5
/** 黄体期参考长度：排卵日 → 下次经期（天） */
export const LUTEAL_PHASE_DAYS = 14
/** 易孕窗口：排卵日之前的参考天数 */
export const FERTILE_DAYS_BEFORE_OVULATION = 5
/** 易孕窗口：排卵日之后的参考天数 */
export const FERTILE_DAYS_AFTER_OVULATION = 1

/** 非医疗口径声明（UI 须显式呈现） */
export const CYCLE_DISCLAIMER = '以下为基于历史记录的推算，仅作参考，非医疗建议，也不可作为避孕依据。'

/** 周期阶段 */
export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'unknown'

/** 阶段元数据：展示名 + 中性配色 */
export const CYCLE_PHASE_META: Record<CyclePhase, { label: string; color: string }> = {
  menstrual: { label: '经期', color: '#e06c8a' },
  follicular: { label: '卵泡期', color: '#6b9fc4' },
  ovulation: { label: '排卵期', color: '#c8a24a' },
  luteal: { label: '黄体期', color: '#8a7bd6' },
  unknown: { label: '待记录', color: '#8a8f98' },
}

/** 单条周期样本（开始日 + 持续天数） */
export interface CycleSample {
  /** 本地日历日 YYYY-MM-DD */
  start: string
  duration: number
}

/** 周期长度统计 */
export interface CycleLengthStats {
  /** 相邻周期长度（天，升序样本间差） */
  intervals: number[]
  /** 平均周期长度（天，四舍五入） */
  average: number
  /** 中位周期长度（天） */
  median: number
  /** 最短（天） */
  min: number
  /** 最长（天） */
  max: number
  /** 极差（天） */
  spread: number
  /** 参与统计的周期数（= 间隔数） */
  sampleCount: number
  /** 是否落在常见区间且波动较小（参考口径，非诊断） */
  isRegular: boolean
}

/** 下次经期预测 */
export interface NextPeriodPrediction {
  /** 预测开始日（本地日历日） */
  predictedStart: string
  /** 最早开始日（按历史最短周期推算） */
  earliestStart: string
  /** 最晚开始日（按历史最长周期推算） */
  latestStart: string
  /** 距预测开始日的天数（负数表示已过预测日） */
  daysUntil: number
  /** 依据的周期数 */
  basedOnCycles: number
  /** 置信度（样本量与波动共同决定） */
  confidence: 'low' | 'medium' | 'high'
}

/** 易孕窗口（参考） */
export interface FertileWindow {
  /** 预估排卵日 */
  ovulation: string
  /** 窗口开始 */
  start: string
  /** 窗口结束 */
  end: string
}

/** 当前阶段信息 */
export interface CyclePhaseInfo {
  phase: CyclePhase
  /** 展示名 */
  label: string
  /** 当前周期第几天（1 基，无数据为 0） */
  dayInCycle: number
  /** 参考周期长度（天） */
  cycleLength: number
  hasData: boolean
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 解析本地日期键为当天 00:00 的 Date（`new Date('YYYY-MM-DD')` 会按 UTC 午夜解析，禁用） */
function parseLocalDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

/** 两个本地日键之间的天数差（to − from） */
function dayDiff(fromKey: string, toKey: string): number {
  const from = parseLocalDay(fromKey)
  const to = parseLocalDay(toKey)
  return Math.round((to.getTime() - from.getTime()) / 86400000)
}

/** 本地日键 + n 天 */
function addDays(key: string, n: number): string {
  const d = parseLocalDay(key)
  d.setDate(d.getDate() + n)
  return getLocalDateKey(d)
}

function toPositiveInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

function isValidKey(v: unknown): v is string {
  return typeof v === 'string' && DATE_KEY_RE.test(v)
}

/** 归一化并按开始日升序排列的有效样本 */
function normalizeSamples(history: ReadonlyArray<CycleSample> | null | undefined): CycleSample[] {
  if (!Array.isArray(history)) return []
  return history
    .filter(s => s && isValidKey(s.start))
    .map(s => ({ start: s.start, duration: toPositiveInt(s.duration) || DEFAULT_PERIOD_DURATION }))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
}

/**
 * 从历史样本学习周期长度：相邻开始日之差即一个周期长度。
 * 样本不足（< 2 条）时返回 null。
 */
export function learnCycleLength(history: ReadonlyArray<CycleSample> | null | undefined): CycleLengthStats | null {
  const samples = normalizeSamples(history)
  if (samples.length < 2) return null

  const intervals: number[] = []
  for (let i = 1; i < samples.length; i++) {
    const diff = dayDiff(samples[i - 1].start, samples[i].start)
    if (diff > 0) intervals.push(diff)
  }
  if (intervals.length === 0) return null

  const sorted = [...intervals].sort((a, b) => a - b)
  const sum = intervals.reduce((a, b) => a + b, 0)
  const average = Math.round(sum / intervals.length)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid]
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  const spread = max - min

  return {
    intervals,
    average,
    median,
    min,
    max,
    spread,
    sampleCount: intervals.length,
    isRegular: spread <= 7 && average >= CYCLE_MIN_DAYS && average <= CYCLE_MAX_DAYS,
  }
}

/**
 * 预测下次经期：以最近一次开始日为基准，按中位周期长度推进。
 * 无任何记录返回 null；仅一条记录时用 DEFAULT_CYCLE_LENGTH 兜底（置信度低）。
 */
export function predictNextPeriod(
  history: ReadonlyArray<CycleSample> | null | undefined,
  today: string = getLocalDateKey(),
): NextPeriodPrediction | null {
  const samples = normalizeSamples(history)
  if (samples.length === 0) return null

  const lastStart = samples[samples.length - 1].start
  const stats = learnCycleLength(samples)
  const cycleLength = stats?.median ?? DEFAULT_CYCLE_LENGTH
  const earliest = addDays(lastStart, stats?.min ?? cycleLength)
  const latest = addDays(lastStart, stats?.max ?? cycleLength)
  const predictedStart = addDays(lastStart, cycleLength)

  const basedOnCycles = stats?.sampleCount ?? 0
  let confidence: NextPeriodPrediction['confidence'] = 'low'
  if (basedOnCycles >= 4 && stats?.isRegular) confidence = 'high'
  else if (basedOnCycles >= 2) confidence = 'medium'

  return {
    predictedStart,
    earliestStart: earliest,
    latestStart: latest,
    daysUntil: dayDiff(today, predictedStart),
    basedOnCycles,
    confidence,
  }
}

/**
 * 易孕窗口（参考）：以「下次经期前 14 天」估排卵日，向前 5 天 / 向后 1 天为窗口。
 * 仅作参考，非避孕依据。
 */
export function fertileWindow(predictedStart: string): FertileWindow {
  const base = isValidKey(predictedStart) ? predictedStart : getLocalDateKey()
  const ovulation = addDays(base, -LUTEAL_PHASE_DAYS)
  return {
    ovulation,
    start: addDays(ovulation, -FERTILE_DAYS_BEFORE_OVULATION),
    end: addDays(ovulation, FERTILE_DAYS_AFTER_OVULATION),
  }
}

/**
 * 判定某日所处阶段：以最近一次开始日为周期起点，
 * 经期 → 卵泡期 → 排卵期（参考窗口）→ 黄体期。
 */
export function cyclePhaseAt(
  today: string,
  history: ReadonlyArray<CycleSample> | null | undefined,
  stats?: CycleLengthStats | null,
): CyclePhaseInfo {
  const samples = normalizeSamples(history)
  const unknown: CyclePhaseInfo = {
    phase: 'unknown',
    label: CYCLE_PHASE_META.unknown.label,
    dayInCycle: 0,
    cycleLength: DEFAULT_CYCLE_LENGTH,
    hasData: false,
  }
  if (samples.length === 0 || !isValidKey(today)) return unknown

  const last = samples[samples.length - 1]
  const cycleLength = stats?.median ?? DEFAULT_CYCLE_LENGTH
  const duration = last.duration || DEFAULT_PERIOD_DURATION
  const dayInCycle = dayDiff(last.start, today) + 1
  if (dayInCycle < 1) {
    // 记录的开始日晚于今天：暂不判定阶段
    return { ...unknown, cycleLength, hasData: true }
  }

  const ovulationDay = Math.max(duration + 1, cycleLength - LUTEAL_PHASE_DAYS)
  const windowStart = ovulationDay - FERTILE_DAYS_BEFORE_OVULATION
  const windowEnd = ovulationDay + FERTILE_DAYS_AFTER_OVULATION

  let phase: CyclePhase
  if (dayInCycle <= duration) phase = 'menstrual'
  else if (dayInCycle < windowStart) phase = 'follicular'
  else if (dayInCycle <= windowEnd) phase = 'ovulation'
  else phase = 'luteal'

  return {
    phase,
    label: CYCLE_PHASE_META[phase].label,
    dayInCycle,
    cycleLength,
    hasData: true,
  }
}

/** 中性陈述：只描述历史周期长度的区间与波动，不作评价 */
export function cycleDeviation(stats: CycleLengthStats | null): string {
  if (!stats || stats.sampleCount < 1) {
    return '记录几次后，这里会出现周期长度对照。'
  }
  const base = `近 ${stats.sampleCount} 个周期长度在 ${stats.min}~${stats.max} 天之间，波动 ${stats.spread} 天。`
  return stats.spread <= 7 ? base : `${base}可继续记录观察。`
}
