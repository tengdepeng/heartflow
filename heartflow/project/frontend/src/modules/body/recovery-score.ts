// ============================================================
// 身体温室 · 恢复分 / 准备度引擎（INCR-587）
// 静息心率偏离 / 睡眠效率 / 睡眠时长 / 可选 HRV 加权 → 0-100 恢复分
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判（非医疗口径）：
// - 只做「手填记录之间的对照」，不推断身体状态、不下诊断；
// - 静息心率基线取近期记录中位数（个人自身对照），非人群标准；
// - 缺失分量从加权中剔除并重归一，不臆测、不补默认分；
// - 全部日键走本地日历日，避免 UTC 切日歧义。
// ============================================================

import type { RestingHrRecord } from './types'
import type { SleepSample } from './sleep-analysis'
import { formatSleepDuration } from './sleep-analysis'
import { DEFAULT_SLEEP_GOAL_MINUTES } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 恢复分档位 */
export type RecoveryLevel = 'ample' | 'steady' | 'low'

/** 档位元数据：中性档位词 + 展示色 */
export const RECOVERY_LEVEL_META: Record<RecoveryLevel, { label: string; color: string }> = {
  ample: { label: '充沛', color: '#5ab8a0' },
  steady: { label: '平稳', color: '#6b9fc4' },
  low: { label: '偏低', color: '#c8a24a' },
}

/** 恢复分分量键 */
export type RecoveryComponentKey = 'sleepDuration' | 'sleepEfficiency' | 'restingHr' | 'hrv'

/** 分量权重（缺失分量剔除后按剩余权重重归一） */
export const RECOVERY_WEIGHTS: Record<RecoveryComponentKey, number> = {
  sleepDuration: 0.35,
  sleepEfficiency: 0.25,
  restingHr: 0.25,
  hrv: 0.15,
}

/** 档位分界：>= 80 充沛，>= 60 平稳，其余偏低 */
export const RECOVERY_BAND_MIN_AMPLE = 80
export const RECOVERY_BAND_MIN_STEADY = 60

/** 基线 / 逐日序列默认观察窗口（天） */
export const RECOVERY_WINDOW_DAYS = 14

/** 非医疗口径声明（UI 须显式呈现） */
export const RECOVERY_DISCLAIMER =
  '恢复分为手填静息心率与睡眠记录的对照参考，不构成任何医疗建议或诊断；身体不适时请咨询专业人士。'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidKey(v: unknown): v is string {
  return typeof v === 'string' && DATE_KEY_RE.test(v)
}

/** 解析本地日期键为当天 00:00 的 Date（`new Date('YYYY-MM-DD')` 会按 UTC 午夜解析，禁用） */
function parseLocalDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

/** 本地日键 + n 天 */
function addDays(key: string, n: number): string {
  const d = parseLocalDay(key)
  d.setDate(d.getDate() + n)
  return getLocalDateKey(d)
}

function pickPositive(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

/** 中位数（空集返回 null；偶数个取中间两数均值并取整） */
function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/** 恢复分分量结果（score 为 null 表示该分量数据不足，不参与加权） */
export interface RecoveryComponent {
  key: RecoveryComponentKey
  label: string
  /** 0-100；数据不足为 null */
  score: number | null
  /** 原始权重（可用于展示占比） */
  weight: number
  /** 中性事实描述 */
  detail: string
}

/** 恢复分输入 */
export interface RecoveryInput {
  /** 睡眠样本（含分期时可算睡眠效率） */
  sleepSamples?: ReadonlyArray<SleepSample>
  /** 静息心率记录（含可选 HRV） */
  restingRecords?: ReadonlyArray<RestingHrRecord>
  /** 目标睡眠（分钟），缺省用 DEFAULT_SLEEP_GOAL_MINUTES */
  sleepGoalMinutes?: number
  /** 参考日（本地日历日 YYYY-MM-DD），缺省今天 */
  refDate?: string
  /** 基线观察窗口（天），缺省 RECOVERY_WINDOW_DAYS */
  windowDays?: number
}

/** 恢复分结果 */
export interface RecoveryResult {
  /** 参考本地日历日 */
  date: string
  /** 综合恢复分 0-100；无任何可用分量时为 null */
  score: number | null
  level: RecoveryLevel | null
  components: RecoveryComponent[]
  /** 参与加权计算的分量数 */
  componentCount: number
  /** 当日睡眠（分钟，无记录为 null） */
  sleepMinutes: number | null
  /** 当日静息心率（bpm，无记录为 null） */
  restingBpm: number | null
  /** 当日 HRV（ms，无记录为 null） */
  hrv: number | null
  /** 近 N 日静息心率中位基线（无前序记录为 null） */
  restingHrBaseline: number | null
  /** 近 N 日 HRV 中位基线（无前序记录为 null） */
  hrvBaseline: number | null
  hasData: boolean
}

/** 恢复分逐日单元 */
export interface RecoveryDay {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  score: number | null
  level: RecoveryLevel | null
  hasData: boolean
}

/** 档位判定：>=80 充沛 / >=60 平稳 / 其余偏低 */
export function recoveryLevelOf(score: number): RecoveryLevel {
  if (score >= RECOVERY_BAND_MIN_AMPLE) return 'ample'
  if (score >= RECOVERY_BAND_MIN_STEADY) return 'steady'
  return 'low'
}

/** 前序窗口记录（refDate 之前、窗口之内），用于建立个人自身基线 */
function priorRecords(
  records: ReadonlyArray<RestingHrRecord>,
  refDate: string,
  windowDays: number,
): RestingHrRecord[] {
  const startKey = addDays(refDate, -(windowDays - 1))
  return records.filter(
    r => r && isValidKey(r.date) && r.date < refDate && r.date >= startKey && pickPositive(r.bpm) > 0,
  )
}

/** 当日静息心率记录（同一天多条时取 at 最新的一条） */
function latestOfDay(
  records: ReadonlyArray<RestingHrRecord>,
  refDate: string,
): RestingHrRecord | null {
  const ofDay = records.filter(r => r && r.date === refDate && pickPositive(r.bpm) > 0)
  if (ofDay.length === 0) return null
  return ofDay.reduce((latest, r) => (r.at > latest.at ? r : latest))
}

/** 当日睡眠聚合：时长合计 + 分期合计（无则 null） */
function sleepOfDay(
  samples: ReadonlyArray<SleepSample>,
  refDate: string,
): { minutes: number | null; stages: { light: number; deep: number; rem: number; awake: number } | null } {
  let minutes = 0
  let light = 0
  let deep = 0
  let rem = 0
  let awake = 0
  let hasStages = false
  for (const s of samples) {
    if (!s || s.date !== refDate) continue
    minutes += pickPositive(s.durationMinutes)
    const st = s.stages
    if (st) {
      const l = pickPositive(st.light)
      const d = pickPositive(st.deep)
      const r = pickPositive(st.rem)
      const a = pickPositive(st.awake)
      if (l + d + r + a > 0) {
        light += l
        deep += d
        rem += r
        awake += a
        hasStages = true
      }
    }
  }
  if (minutes <= 0 && !hasStages) return { minutes: null, stages: null }
  return {
    minutes: minutes > 0 ? minutes : null,
    stages: hasStages ? { light, deep, rem, awake } : null,
  }
}

/**
 * 恢复分：四分量加权对照（非医疗口径）。
 *
 * - 睡眠时长：当日睡眠 / 参考目标（>= 目标记满分，权重 0.35）
 * - 睡眠效率：睡眠段占卧床时长比例（需分期，权重 0.25）
 * - 静息心率：与前序中位基线比，低于基线记满分，每高 1bpm 减 5 分（权重 0.25）
 * - HRV：与前序中位基线比，不低于基线记满分，否则按比例（权重 0.15）
 * - 数据不足的分量不参与加权，剩余权重重归一；全部分量不足时 score 为 null。
 */
export function computeRecovery(input: RecoveryInput = {}): RecoveryResult {
  const refDate = isValidKey(input.refDate) ? input.refDate : getLocalDateKey()
  const windowDays =
    typeof input.windowDays === 'number' && Number.isFinite(input.windowDays) && input.windowDays > 0
      ? Math.floor(input.windowDays)
      : RECOVERY_WINDOW_DAYS
  const goal =
    typeof input.sleepGoalMinutes === 'number' && Number.isFinite(input.sleepGoalMinutes) && input.sleepGoalMinutes > 0
      ? Math.round(input.sleepGoalMinutes)
      : DEFAULT_SLEEP_GOAL_MINUTES

  const sleepSamples = input.sleepSamples ?? []
  const restingRecords = input.restingRecords ?? []

  const sleep = sleepOfDay(sleepSamples, refDate)
  const today = latestOfDay(restingRecords, refDate)
  const prior = priorRecords(restingRecords, refDate, windowDays)
  const restingHrBaseline = median(prior.map(r => pickPositive(r.bpm)))
  const hrvValues = prior
    .map(r => pickPositive(r.hrv))
    .filter(v => v > 0)
  const hrvBaseline = median(hrvValues)

  const restingBpm = today ? pickPositive(today.bpm) : null
  const hrv = today && pickPositive(today.hrv) > 0 ? pickPositive(today.hrv) : null

  // ---- 分量：睡眠时长 ----
  const sleepMinutes = sleep.minutes
  const sleepDurationScore =
    sleepMinutes !== null ? Math.max(0, Math.min(100, Math.round((sleepMinutes / goal) * 100))) : null
  const sleepDurationDetail =
    sleepMinutes !== null
      ? `当日 ${formatSleepDuration(sleepMinutes)}，参考目标 ${formatSleepDuration(goal)}`
      : '当日还没有睡眠记录'

  // ---- 分量：睡眠效率（需分期）----
  let sleepEfficiencyScore: number | null = null
  let sleepEfficiencyDetail = '当日没有分期记录，暂不参与对照'
  if (sleep.stages) {
    const total = sleep.stages.light + sleep.stages.deep + sleep.stages.rem + sleep.stages.awake
    const asleep = sleep.stages.light + sleep.stages.deep + sleep.stages.rem
    sleepEfficiencyScore = total > 0 ? Math.max(0, Math.min(100, Math.round((asleep / total) * 100))) : null
    sleepEfficiencyDetail = `卧床 ${formatSleepDuration(total)}，其中睡眠 ${formatSleepDuration(asleep)}`
  }

  // ---- 分量：静息心率偏离 ----
  let restingHrScore: number | null = null
  let restingHrDetail = '当日还没有静息心率记录'
  if (restingBpm !== null && restingHrBaseline !== null) {
    const delta = restingBpm - restingHrBaseline
    restingHrScore = delta <= 0 ? 100 : Math.max(0, 100 - delta * 5)
    restingHrDetail = `当日 ${restingBpm}bpm，前 ${windowDays} 日中位基线 ${restingHrBaseline}bpm`
  } else if (restingBpm !== null) {
    restingHrDetail = `当日 ${restingBpm}bpm，还没有可比对的历史基线`
  }

  // ---- 分量：HRV ----
  let hrvScore: number | null = null
  let hrvDetail = '当日还没有 HRV 记录'
  if (hrv !== null && hrvBaseline !== null && hrvBaseline > 0) {
    const ratio = hrv / hrvBaseline
    hrvScore = ratio >= 1 ? 100 : Math.max(0, Math.round(ratio * 100))
    hrvDetail = `当日 ${hrv}ms，前 ${windowDays} 日中位基线 ${hrvBaseline}ms`
  } else if (hrv !== null) {
    hrvDetail = `当日 ${hrv}ms，还没有可比对的历史基线`
  }

  const components: RecoveryComponent[] = [
    { key: 'sleepDuration', label: '睡眠时长', score: sleepDurationScore, weight: RECOVERY_WEIGHTS.sleepDuration, detail: sleepDurationDetail },
    { key: 'sleepEfficiency', label: '睡眠效率', score: sleepEfficiencyScore, weight: RECOVERY_WEIGHTS.sleepEfficiency, detail: sleepEfficiencyDetail },
    { key: 'restingHr', label: '静息心率', score: restingHrScore, weight: RECOVERY_WEIGHTS.restingHr, detail: restingHrDetail },
    { key: 'hrv', label: 'HRV', score: hrvScore, weight: RECOVERY_WEIGHTS.hrv, detail: hrvDetail },
  ]

  const available = components.filter(c => c.score !== null)
  const weightSum = available.reduce((sum, c) => sum + c.weight, 0)
  const score =
    weightSum > 0
      ? Math.round(available.reduce((sum, c) => sum + (c.score as number) * c.weight, 0) / weightSum)
      : null

  return {
    date: refDate,
    score,
    level: score === null ? null : recoveryLevelOf(score),
    components,
    componentCount: available.length,
    sleepMinutes,
    restingBpm,
    hrv,
    restingHrBaseline,
    hrvBaseline,
    hasData: score !== null,
  }
}

/**
 * 中性陈述：只描述分量的对照关系，不作健康评价、不催促。
 */
export function recoveryAdvice(result: RecoveryResult): string {
  if (!result.hasData || result.level === null) {
    return '还没有可对照的记录。填一次今天的静息心率，就有一个起点。'
  }
  switch (result.level) {
    case 'ample':
      return '今天的记录显示，各项分量相对充裕，可按自己的节奏安排。'
    case 'steady':
      return '今天的记录显示，各项分量处在平常区间，按日常节奏来就好。'
    case 'low':
      return '今天的记录显示，分量偏低一些，这是身体给出的参考信号之一；想休息就休息，想照常也可以。'
  }
}

/**
 * 近 N 日逐日恢复分序列（每日单独对照当日之前的基线）。
 * 无任何记录的日子 score 为 null，不臆测。
 */
export function recoveryDailySeries(
  input: RecoveryInput = {},
  windowDays: number = RECOVERY_WINDOW_DAYS,
): RecoveryDay[] {
  const refDate = isValidKey(input.refDate) ? input.refDate : getLocalDateKey()
  const days =
    Number.isFinite(windowDays) && windowDays > 0 ? Math.floor(windowDays) : RECOVERY_WINDOW_DAYS
  const out: RecoveryDay[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(refDate, -i)
    const r = computeRecovery({ ...input, refDate: date })
    out.push({ date, score: r.score, level: r.level, hasData: r.hasData })
  }
  return out
}