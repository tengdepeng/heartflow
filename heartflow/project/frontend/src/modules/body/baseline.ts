// ============================================================
// 身体温室 · 个人体征基线 + 偏离预警（INCR-594）
// 滚动窗口内自身记录 → 均值 / 中位数 / 标准差 → 基线带（均值 ± k·σ）
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判（非医疗口径）：
// - 只做「与自身近期记录的前后对照」，不推断身体状态、不下诊断；
// - 样本不足（< BASELINE_MIN_SAMPLES）视为「记录待积累」，
//   判定交由调用方回退固定参考区间（固定阈值降级为兜底）；
// - 波动为零时用 1% 相对下限保护，避免退化区间把任何微小变化判成明显偏离；
// - 全部日键走本地日历日，避免 UTC 切日歧义。
// ============================================================

import type { BodyMetric, BodyMetricType } from './types'
import { BODY_METRIC_META } from './types'
import { getLocalDateKey } from '../../utils/time'

/** 观察窗口（天）：滚动窗口内的记录用来建立个人基线 */
export const BASELINE_WINDOW_DAYS = 30

/** 建立基线所需的最少样本数（不足视为「记录待积累」） */
export const BASELINE_MIN_SAMPLES = 5

/** 基线带宽（标准差倍数）：均值 ± 2σ 为个人平常范围 */
export const BASELINE_BAND_MULTIPLIER = 2

/** 零波动时的相对下限：σ 至少取 |均值| 的 1%，避免退化区间 */
export const BASELINE_SIGMA_FLOOR_RATIO = 0.01

/** 偏离档位：在平常范围内 / 略偏离 / 明显偏离（中性陈述，非评判） */
export type BaselineLevel = 'within' | 'slight' | 'notable'

/** 偏离档位元数据：中性档位词 + 展示色 */
export const BASELINE_LEVEL_META: Record<BaselineLevel, { label: string; color: string }> = {
  within: { label: '在平常范围内', color: '#5ab8a0' },
  slight: { label: '略偏离平常范围', color: '#c8a24a' },
  notable: { label: '明显偏离平常范围', color: '#c9755f' },
}

/** 非医疗口径声明（UI 须显式呈现） */
export const BASELINE_DISCLAIMER =
  '个人基线由你自己近期的记录汇总而来，只用于和自身前后对照，不构成任何医疗建议或诊断；身体持续不适时请咨询专业人士。'

/** 基线构建选项 */
export interface BaselineOptions {
  /** 观察窗口（天），缺省 BASELINE_WINDOW_DAYS */
  windowDays?: number
  /** 最少样本数，缺省 BASELINE_MIN_SAMPLES */
  minSamples?: number
  /** 带宽倍数（标准差倍数），缺省 BASELINE_BAND_MULTIPLIER */
  bandMultiplier?: number
  /** 参考日（本地日历日 YYYY-MM-DD），缺省今天 */
  refDate?: string
}

/** 某类指标的个人基线（窗口内自身记录的汇总） */
export interface PersonalBaseline {
  type: BodyMetricType
  /** 指标名（中性） */
  label: string
  /** 指标单位 */
  unit: string
  /** 窗口内样本数 */
  sampleCount: number
  /** 窗口内均值（2 位小数） */
  mean: number
  /** 窗口内中位数（2 位小数） */
  median: number
  /** 窗口内标准差（2 位小数，原始值） */
  stdDev: number
  /** 个人平常范围 [均值 − k·σ, 均值 + k·σ]，下限夹取 0（2 位小数） */
  band: [number, number]
  /** 是否达到最少样本数（未建立时判定应回退固定参考区间） */
  established: boolean
  /** 建立基线所需的最少样本数 */
  minSamples: number
  /** 窗口内最早样本本地日 */
  from: string
  /** 窗口内最晚样本本地日 */
  to: string
}

/** 单条偏离结果（level 为 within 时亦返回，便于呈现「在平常范围内」） */
export interface BaselineDeviation {
  type: BodyMetricType
  /** 被对照的当前值 */
  value: number
  /** 个人基线均值 */
  baselineMean: number
  /** 对照使用的平常范围 */
  band: [number, number]
  /** 方向：高于 / 低于 / 在范围内 */
  direction: 'within' | 'above' | 'below'
  level: BaselineLevel
  /** 相对基线的偏离百分比（基线为 0 时为 null） */
  deviationPercent: number | null
  /** 相对标准差的倍数（用于参考，2 位小数） */
  stdDevOffset: number | null
  /** 中性事实描述 */
  detail: string
}

/** 个人基线的偏离提示（含最新一次记录上下文） */
export interface BaselineInsight extends BaselineDeviation {
  label: string
  unit: string
  /** 最新一次记录的本地日 */
  date: string
  /** 基线样本数 */
  sampleCount: number
}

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

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

/** 展示用数值：最多 2 位小数，去掉多余尾零 */
export function formatBaselineValue(v: number): string {
  return String(round2(v))
}

/** 取指标的本地日键：优先 date 字段，非法时回退 timestamp 的本地日历日 */
function metricDayKey(m: BodyMetric): string | null {
  if (isValidKey(m.date)) return m.date
  const t = new Date(m.timestamp)
  return Number.isFinite(t.getTime()) ? getLocalDateKey(t) : null
}

/** 有效波动：真实标准差与 1% 相对下限取大，避免零波动区间退化 */
function effectiveSigma(mean: number, stdDev: number): number {
  return Math.max(stdDev, Math.abs(mean) * BASELINE_SIGMA_FLOOR_RATIO)
}

// ============================================================
// 基线构建
// ============================================================

/**
 * 滚动窗口内按指标类型建立个人基线（均值 / 中位数 / 标准差 / 平常范围带）。
 * - 仅统计窗口 [refDate − windowDays + 1, refDate] 内的记录；
 * - 样本数不足 minSamples 的类型 established=false，调用方应回退固定参考区间；
 * - 返回按「已建立优先 · 样本数降序 · 类型升序」稳定排序。
 */
export function buildPersonalBaseline(
  metrics: ReadonlyArray<BodyMetric>,
  options: BaselineOptions = {},
): PersonalBaseline[] {
  const windowDays = Math.max(1, Math.round(options.windowDays ?? BASELINE_WINDOW_DAYS))
  const minSamples = Math.max(1, Math.round(options.minSamples ?? BASELINE_MIN_SAMPLES))
  const bandMultiplier =
    options.bandMultiplier && options.bandMultiplier > 0
      ? options.bandMultiplier
      : BASELINE_BAND_MULTIPLIER
  const refDate = isValidKey(options.refDate) ? options.refDate : getLocalDateKey()
  const from = addDays(refDate, -(windowDays - 1))

  const groups = new Map<BodyMetricType, BodyMetric[]>()
  for (const m of metrics ?? []) {
    const key = metricDayKey(m)
    if (!key || key < from || key > refDate) continue
    const list = groups.get(m.type)
    if (list) list.push(m)
    else groups.set(m.type, [m])
  }

  const baselines: PersonalBaseline[] = []
  for (const [type, list] of groups) {
    const values = list.map(m => m.value).filter(v => Number.isFinite(v))
    if (values.length === 0) continue
    const sorted = [...values].sort((a, b) => a - b)
    const rawMean = sorted.reduce((s, v) => s + v, 0) / sorted.length
    const mean = round2(rawMean)
    const mid = Math.floor(sorted.length / 2)
    const median =
      sorted.length % 2 === 1 ? round2(sorted[mid]) : round2((sorted[mid - 1] + sorted[mid]) / 2)
    const stdDev = round2(
      Math.sqrt(sorted.reduce((s, v) => s + (v - rawMean) ** 2, 0) / sorted.length),
    )
    const sigma = effectiveSigma(mean, stdDev)
    const dates = list
      .map(m => metricDayKey(m))
      .filter((k): k is string => !!k)
      .sort()
    const meta = BODY_METRIC_META[type]
    baselines.push({
      type,
      label: meta?.label ?? type,
      unit: meta?.unit ?? '',
      sampleCount: values.length,
      mean,
      median,
      stdDev,
      band: [round2(Math.max(0, mean - bandMultiplier * sigma)), round2(mean + bandMultiplier * sigma)],
      established: values.length >= minSamples,
      minSamples,
      from: dates[0] ?? from,
      to: dates[dates.length - 1] ?? refDate,
    })
  }

  baselines.sort((a, b) => {
    if (a.established !== b.established) return a.established ? -1 : 1
    if (a.sampleCount !== b.sampleCount) return b.sampleCount - a.sampleCount
    return a.type < b.type ? -1 : a.type > b.type ? 1 : 0
  })
  return baselines
}

/** 从基线列表中取某类指标（不存在返回 null） */
export function findBaseline(
  baselines: ReadonlyArray<PersonalBaseline>,
  type: BodyMetricType,
): PersonalBaseline | null {
  return baselines.find(b => b.type === type) ?? null
}

// ============================================================
// 偏离判定
// ============================================================

/** 中性事实描述：在范围内 / 略高于·低于 / 明显高于·低于 */
function buildDeviationDetail(
  baseline: PersonalBaseline,
  band: [number, number],
  direction: BaselineDeviation['direction'],
  level: BaselineLevel,
): string {
  const range = `${formatBaselineValue(band[0])}~${formatBaselineValue(band[1])}${baseline.unit}`
  if (direction === 'within') {
    return `在近 ${baseline.sampleCount} 次记录的平常范围（${range}）内`
  }
  const word = direction === 'above' ? '高于' : '低于'
  const prefix = level === 'notable' ? '明显' : '略'
  return `${prefix}${word}个人平常范围（${range}）`
}

/**
 * 把「当前值」与个人基线做对照。
 * - 基线未建立或值非法时返回 null（调用方回退固定参考区间）；
 * - 档位：在带内 = within；超出带且 ≤ (k+1)σ = slight；再远 = notable；
 * - 可用 bandMultiplier 调整带宽（如随检测灵敏度收缩，越大越敏感）。
 */
export function deviationFromBaseline(
  value: number,
  baseline: PersonalBaseline | null | undefined,
  options: { bandMultiplier?: number } = {},
): BaselineDeviation | null {
  if (!baseline || !baseline.established || !Number.isFinite(value)) return null
  const k =
    options.bandMultiplier && options.bandMultiplier > 0
      ? options.bandMultiplier
      : BASELINE_BAND_MULTIPLIER
  const sigma = effectiveSigma(baseline.mean, baseline.stdDev)
  const distance = Math.abs(value - baseline.mean)
  const band: [number, number] = [
    round2(Math.max(0, baseline.mean - k * sigma)),
    round2(baseline.mean + k * sigma),
  ]
  const direction: BaselineDeviation['direction'] =
    value > band[1] ? 'above' : value < band[0] ? 'below' : 'within'
  const ratio = sigma > 0 ? distance / sigma : distance === 0 ? 0 : Number.POSITIVE_INFINITY
  const level: BaselineLevel =
    direction === 'within' ? 'within' : ratio <= k + 1 ? 'slight' : 'notable'

  return {
    type: baseline.type,
    value,
    baselineMean: baseline.mean,
    band,
    direction,
    level,
    deviationPercent: baseline.mean > 0 ? Math.round((distance / baseline.mean) * 100) : null,
    stdDevOffset: sigma > 0 ? round2(ratio) : null,
    detail: buildDeviationDetail(baseline, band, direction, level),
  }
}

/**
 * 个人基线的偏离提示：对每个已建立基线的指标，取最新一次记录做对照。
 * - 仅已建立基线的类型参与；
 * - 返回按「明显偏离 → 略偏离 → 在范围内」排序（同类按类型名升序）。
 */
export function baselineInsights(
  metrics: ReadonlyArray<BodyMetric>,
  options: BaselineOptions = {},
): BaselineInsight[] {
  const baselines = buildPersonalBaseline(metrics, options)

  const latestByType = new Map<BodyMetricType, { metric: BodyMetric; key: string; stamp: number }>()
  for (const m of metrics ?? []) {
    const key = metricDayKey(m)
    if (!key) continue
    const t = new Date(m.timestamp).getTime()
    const stamp = Number.isFinite(t) ? t : 0
    const prev = latestByType.get(m.type)
    if (!prev || key > prev.key || (key === prev.key && stamp >= prev.stamp)) {
      latestByType.set(m.type, { metric: m, key, stamp })
    }
  }

  const insights: BaselineInsight[] = []
  for (const b of baselines) {
    const latest = latestByType.get(b.type)
    if (!latest) continue
    const dev = deviationFromBaseline(latest.metric.value, b)
    if (!dev) continue
    insights.push({
      ...dev,
      label: b.label,
      unit: b.unit,
      date: latest.key,
      sampleCount: b.sampleCount,
    })
  }

  const order: Record<BaselineLevel, number> = { notable: 0, slight: 1, within: 2 }
  insights.sort((a, b) => order[a.level] - order[b.level] || (a.type < b.type ? -1 : 1))
  return insights
}