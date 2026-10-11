// ============================================================
// 身体温室 · 睡眠分析引擎（INCR-586）
// 睡眠分期构成 / 堆叠条 / 睡眠债务（7·14 日滚动）/ 作息规律性
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 分期只做「构成 + 百分比」，不给睡眠优劣结论；
// - 睡眠债务为「目标 − 实际」的累计对照，属参考区间，非医疗口径；
// - 规律性用入睡/起床时点的标准差表达「波动幅度」，不下诊断。
// ============================================================

import { SLEEP_STAGE_META, DEFAULT_SLEEP_GOAL_MINUTES } from './types'
import type { SleepStageKey, SleepStages } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 分期构成单元 */
export interface SleepStageSlice {
  key: SleepStageKey
  label: string
  /** 该分期分钟数 */
  minutes: number
  /** 占卧床总时长百分比（0-100，保留一位小数） */
  percent: number
  color: string
}

/** 分期构成（用于图例/明细列表，顺序：深睡→浅睡→REM→清醒） */
export interface SleepStageBreakdown {
  slices: SleepStageSlice[]
  /** 卧床总时长（分钟）= 四段之和 */
  totalMinutes: number
  /** 实际睡眠（分钟）= 浅 + 深 + REM（不含清醒） */
  asleepMinutes: number
  hasData: boolean
}

/** 堆叠条段（顺序：浅睡→深睡→REM→清醒，宽度即百分比） */
export interface SleepStageBarSegment extends SleepStageSlice {
  widthPercent: number
}

export interface SleepStageBar {
  segments: SleepStageBarSegment[]
  totalMinutes: number
  hasData: boolean
}

/** 睡眠债务单日 */
export interface SleepDebtDay {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 当日实际睡眠（分钟），无记录为 0 */
  minutes: number
  /** 目标 − 实际（仅 hasData 时有意义，正=欠，负=余） */
  delta: number
  hasData: boolean
}

/** 睡眠债务结果（滚动窗口内累计对照） */
export interface SleepDebtResult {
  windowDays: number
  goalMinutes: number
  /** 窗口内有记录的天数 */
  recordedDays: number
  /** 有记录日的平均睡眠（分钟） */
  avgMinutes: number
  /** 累计差额（正=净欠，负=净余） */
  cumulativeMinutes: number
  /** 净欠（>=0） */
  debtMinutes: number
  /** 净余（>=0） */
  surplusMinutes: number
  perDay: SleepDebtDay[]
  hasData: boolean
}

/** 作息规律性结果 */
export interface SleepRegularityResult {
  sampleCount: number
  /** 平均入睡时点 HH:MM（无数据为 null） */
  bedtimeAvg: string | null
  /** 平均起床时点 HH:MM（无数据为 null） */
  wakeTimeAvg: string | null
  /** 入睡时点标准差（分钟） */
  bedtimeStdDev: number
  /** 起床时点标准差（分钟） */
  wakeTimeStdDev: number
  /** 入睡/起床标准差的均值（分钟） */
  overallStdDev: number
  level: '规律' | '较规律' | '波动'
  hasData: boolean
}

/**
 * 睡眠分析输入（视图/引擎的通用最小样本）。
 * 由 `BodyLog(type:'sleep').value` 或 `SleepRecord` 映射而来。
 */
export interface SleepSample {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 睡眠时长（分钟） */
  durationMinutes: number
  stages?: Partial<SleepStages>
  /** 入睡时点 HH:MM */
  bedtime?: string
  /** 起床时点 HH:MM */
  wakeTime?: string
}

const BREAKDOWN_ORDER: SleepStageKey[] = ['deep', 'light', 'rem', 'awake']
const BAR_ORDER: SleepStageKey[] = ['light', 'deep', 'rem', 'awake']

function pickMinutes(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

function normalizeStages(stages?: Partial<SleepStages> | null): Record<SleepStageKey, number> {
  return {
    light: pickMinutes(stages?.light),
    deep: pickMinutes(stages?.deep),
    rem: pickMinutes(stages?.rem),
    awake: pickMinutes(stages?.awake),
  }
}

function toSlice(key: SleepStageKey, minutes: number, total: number): SleepStageSlice {
  const meta = SLEEP_STAGE_META[key]
  return {
    key,
    label: meta.label,
    minutes,
    percent: total > 0 ? Math.round((minutes / total) * 1000) / 10 : 0,
    color: meta.color,
  }
}

/** 分期构成：各段分钟 + 占比（顺序 深→浅→REM→清醒） */
export function sleepStageBreakdown(stages?: Partial<SleepStages> | null): SleepStageBreakdown {
  const norm = normalizeStages(stages)
  const total = norm.light + norm.deep + norm.rem + norm.awake
  return {
    slices: BREAKDOWN_ORDER.map(k => toSlice(k, norm[k], total)),
    totalMinutes: total,
    asleepMinutes: norm.light + norm.deep + norm.rem,
    hasData: total > 0,
  }
}

/** 分期堆叠条：按睡眠进程顺序（浅→深→REM→清醒）输出段与宽度 */
export function sleepStageBar(stages?: Partial<SleepStages> | null): SleepStageBar {
  const norm = normalizeStages(stages)
  const total = norm.light + norm.deep + norm.rem + norm.awake
  return {
    segments: BAR_ORDER.map(k => {
      const s = toSlice(k, norm[k], total)
      return { ...s, widthPercent: s.percent }
    }),
    totalMinutes: total,
    hasData: total > 0,
  }
}

/**
 * 滚动睡眠债务：窗口内「目标 − 实际」的累计对照。
 * 仅统计窗口内**有记录**的日期（无记录日不臆测），跨零点按本地日历日归属。
 *
 * @param samples 睡眠样本
 * @param goalMinutes 目标睡眠（分钟），<=0 时回落 DEFAULT_SLEEP_GOAL_MINUTES
 * @param windowDays 滚动窗口天数（7 / 14），非法回落 7
 */
export function computeSleepDebt(
  samples: SleepSample[],
  goalMinutes: number = DEFAULT_SLEEP_GOAL_MINUTES,
  windowDays = 7,
): SleepDebtResult {
  const goal = Number.isFinite(goalMinutes) && goalMinutes > 0 ? goalMinutes : DEFAULT_SLEEP_GOAL_MINUTES
  const days = Number.isFinite(windowDays) && windowDays > 0 ? Math.floor(windowDays) : 7

  const byDate = new Map<string, number>()
  for (const s of samples) {
    if (!s || typeof s.date !== 'string' || !s.date) continue
    byDate.set(s.date, (byDate.get(s.date) ?? 0) + pickMinutes(s.durationMinutes))
  }

  const perDay: SleepDebtDay[] = []
  let cumulative = 0
  let recorded = 0
  let recordedTotal = 0
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const date = getLocalDateKey(d)
    const hasData = byDate.has(date)
    const minutes = hasData ? (byDate.get(date) as number) : 0
    const delta = hasData ? goal - minutes : 0
    if (hasData) {
      cumulative += delta
      recorded += 1
      recordedTotal += minutes
    }
    perDay.push({ date, minutes, delta, hasData })
  }

  return {
    windowDays: days,
    goalMinutes: goal,
    recordedDays: recorded,
    avgMinutes: recorded > 0 ? Math.round(recordedTotal / recorded) : 0,
    cumulativeMinutes: cumulative,
    debtMinutes: Math.max(0, cumulative),
    surplusMinutes: Math.max(0, -cumulative),
    perDay,
    hasData: recorded > 0,
  }
}

/** HH:MM → 距正午的分钟数（0..1439），跨零点安全（23:00→660，01:00→780） */
function clockToNoonMinutes(v?: string): number | null {
  if (typeof v !== 'string') return null
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim())
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2])
  if (!Number.isFinite(h) || !Number.isFinite(mi) || h > 23 || mi > 59) return null
  return (((h * 60 + mi) - 12 * 60) % 1440 + 1440) % 1440
}

/** 距正午分钟数 → HH:MM */
function noonMinutesToClock(v: number): string {
  const total = (((Math.round(v) + 12 * 60) % 1440) + 1440) % 1440
  const h = Math.floor(total / 60)
  const mi = total % 60
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
}

function meanStd(values: number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: 0 }
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length
  return { mean, std: Math.sqrt(variance) }
}

/**
 * 作息规律性：入睡/起床时点的标准差（分钟）。
 * 标准差越小越接近固定作息；用中性档位词表达幅度（规律/较规律/波动）。
 */
export function sleepRegularity(samples: SleepSample[]): SleepRegularityResult {
  const bed: number[] = []
  const wake: number[] = []
  for (const s of samples) {
    const b = clockToNoonMinutes(s?.bedtime)
    const w = clockToNoonMinutes(s?.wakeTime)
    if (b !== null) bed.push(b)
    if (w !== null) wake.push(w)
  }

  const sampleCount = Math.max(bed.length, wake.length)
  if (sampleCount === 0) {
    return {
      sampleCount: 0,
      bedtimeAvg: null,
      wakeTimeAvg: null,
      bedtimeStdDev: 0,
      wakeTimeStdDev: 0,
      overallStdDev: 0,
      level: '规律',
      hasData: false,
    }
  }

  const bedStat = meanStd(bed)
  const wakeStat = meanStd(wake)
  const stds = [bed.length > 0 ? bedStat.std : null, wake.length > 0 ? wakeStat.std : null]
    .filter((v): v is number => v !== null)
  const overall = stds.length > 0 ? stds.reduce((a, b) => a + b, 0) / stds.length : 0

  return {
    sampleCount,
    bedtimeAvg: bed.length > 0 ? noonMinutesToClock(bedStat.mean) : null,
    wakeTimeAvg: wake.length > 0 ? noonMinutesToClock(wakeStat.mean) : null,
    bedtimeStdDev: Math.round(bedStat.std),
    wakeTimeStdDev: Math.round(wakeStat.std),
    overallStdDev: Math.round(overall),
    level: overall < 30 ? '规律' : overall < 60 ? '较规律' : '波动',
    hasData: true,
  }
}

/**
 * 从身体日志（`BodyLog` 结构：`{ at, value }`）映射为睡眠样本。
 * 按本地日历日归属（与视图睡眠分桶一致），`value.hours` → 分钟。
 */
export function sleepSamplesFromLogs(
  logs: ReadonlyArray<{ at: string; value: Record<string, any> }>,
): SleepSample[] {
  const out: SleepSample[] = []
  for (const log of logs) {
    if (!log || typeof log.at !== 'string') continue
    const v = log.value ?? {}
    const hours = typeof v.hours === 'number' && Number.isFinite(v.hours) ? v.hours : 0
    const durationMinutes = Math.round(hours * 60)
    if (durationMinutes <= 0) continue
    out.push({
      date: getLocalDateKey(new Date(log.at)),
      durationMinutes,
      stages: v.stages,
      bedtime: typeof v.bedtime === 'string' ? v.bedtime : undefined,
      wakeTime: typeof v.wakeTime === 'string' ? v.wakeTime : undefined,
    })
  }
  return out
}

/** 分钟 → 「Xh Ym」中性时长文案（供展示） */
export function formatSleepDuration(minutes: number): string {
  const m = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0
  const h = Math.floor(m / 60)
  const rem = m % 60
  if (h === 0) return `${rem}分`
  if (rem === 0) return `${h}小时`
  return `${h}小时${rem}分`
}