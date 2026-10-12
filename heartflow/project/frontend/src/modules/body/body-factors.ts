// ============================================================
// 身体温室 · 跨域因素关联（INCR-595）
// 身体指标 × 情绪 / 专注 / 睡眠 的关联榜
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 把「睡眠 / 运动 / 饮水 / 专注 / 情绪」按本地日历日聚合，
//   再与「当日身体自评」做「有该因素日 vs 无该因素日」的事实对照；
// - 只呈现同期差异，不作因果推断，不使用「导致 / 异常 / 危险」字眼；
// - 跨模块只读：原始数据由调用方经桥接取数后传入，本引擎不 import 其他模块，
//   以避免与 emotion → body 既有单向依赖形成循环；
// - 所有日键均走本地日历日（getLocalDateKey），避免 UTC 切日歧义。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

// ============================================================
// 常量与元数据
// ============================================================

/** 跨域因素键 */
export type BodyFactorKey = 'sleep' | 'exercise' | 'water' | 'focus' | 'emotion'

/** 因素元数据：中性展示名 + 单位（情绪为价态，无量纲） */
export const BODY_FACTOR_META: Record<BodyFactorKey, { label: string; unit: string }> = {
  sleep: { label: '睡眠', unit: '分钟' },
  exercise: { label: '运动', unit: '分钟' },
  water: { label: '饮水', unit: 'ml' },
  focus: { label: '专注', unit: '分钟' },
  emotion: { label: '情绪', unit: '' },
}

/** 榜单固定顺序（sleep → exercise → water → focus → emotion） */
export const BODY_FACTOR_KEYS: readonly BodyFactorKey[] = ['sleep', 'exercise', 'water', 'focus', 'emotion']

/** 非因果 / 非医疗口径声明（UI 须显式呈现） */
export const BODY_FACTORS_DISCLAIMER =
  '因素关联只是把你自己记录的日子放在一起对照，呈现的是同期差异，不表示因果，也不构成任何医疗建议。'

/** 默认观察窗口（天） */
export const BODY_FACTORS_WINDOW_DAYS = 60
/** 给出对照所需的最小样本：有 / 无两侧各至少 2 天，避免小样本误读 */
export const BODY_FACTORS_MIN_DAYS = 2
/** 展示榜单所需的最小「有自评」天数 */
export const BODY_FACTORS_MIN_RATED_DAYS = 4

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

// ============================================================
// 类型
// ============================================================

/** 单条因素记录（由调用方经桥接取数后传入，本引擎只读） */
export interface BodyFactorEntry {
  factor: BodyFactorKey
  /** 记录时间（ISO 时间戳）；缺失时回落到 date */
  at?: string
  /** 本地日键 YYYY-MM-DD（at 缺失时使用） */
  date?: string
  /** 数量：睡眠 / 运动 / 专注 = 分钟，饮水 = ml，情绪 = 价态（-1..1） */
  amount: number
}

/** 当日身体自评（0-100，由调用方从当天「精力 / 心情」归一化后传入） */
export interface BodySelfRating {
  date: string
  score: number
}

/** 单日因素聚合结果：values 中存在的键即视为「当日有该因素」 */
export interface DayBodyFactor {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 当日各因素值：睡眠/运动/饮水/专注 = 合计，情绪 = 平均价态 */
  values: Partial<Record<BodyFactorKey, number>>
}

/** 单因素影响力：有该因素日的身体自评均值 vs 无该因素日的均值 */
export interface FactorImpact {
  factor: BodyFactorKey
  label: string
  /** 有该因素且当日有自评的自评均值（无样本为 null） */
  withFactor: number | null
  /** 无该因素但当日有自评的自评均值（无样本为 null） */
  withoutFactor: number | null
  /** 差值 = 有 − 无（1 位小数，样本不足为 null） */
  delta: number | null
  withDays: number
  withoutDays: number
  /** 两侧样本均 ≥ BODY_FACTORS_MIN_DAYS 才给出对照 */
  hasSignal: boolean
}

/** 关联分析结果 */
export interface BodyFactorsResult {
  /** 影响力榜（按 |delta| 降序） */
  impacts: FactorImpact[]
  /** 观察窗口内「有身体自评」的天数 */
  ratedDays: number
  /** 观察窗口内「有因素记录」的天数 */
  factorDays: number
  windowDays: number
  disclaimer: string
}

// ============================================================
// 工具函数
// ============================================================

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

/** 观察窗口的起始本地日键（含今天，共 windowDays 天）；windowDays <= 0 返回 null 表示不限 */
function windowCutoffKey(windowDays: number): string | null {
  if (!Number.isFinite(windowDays) || windowDays <= 0) return null
  const days = Math.floor(windowDays)
  const d = new Date()
  d.setDate(d.getDate() - (days - 1))
  return getLocalDateKey(d)
}

/** 归一化单条因素记录的本地日键（优先合法 date，其次由 at 换算）；无法归属返回 null */
function resolveDateKey(entry: { at?: string; date?: string }): string | null {
  if (typeof entry.date === 'string' && DATE_KEY_RE.test(entry.date)) return entry.date
  if (typeof entry.at === 'string' && entry.at) {
    const d = new Date(entry.at)
    if (!Number.isNaN(d.getTime())) return getLocalDateKey(d)
  }
  return null
}

// ============================================================
// 聚合
// ============================================================

/**
 * 按本地日历日聚合各因素：
 * - 睡眠 / 运动 / 饮水 / 专注：当日合计（非正数忽略，视为无该因素）；
 * - 情绪：任意一条记录即视为「有情绪」，取当日平均价态。
 */
export function collectDayFactors(
  entries: ReadonlyArray<BodyFactorEntry> | null | undefined,
  windowDays = BODY_FACTORS_WINDOW_DAYS,
): DayBodyFactor[] {
  const cutoff = windowCutoffKey(windowDays)
  const sums = new Map<string, Map<BodyFactorKey, number>>()
  const emotionCount = new Map<string, number>()

  for (const e of (Array.isArray(entries) ? entries : []) as ReadonlyArray<BodyFactorEntry>) {
    if (!e || typeof e.factor !== 'string' || !BODY_FACTOR_META[e.factor]) continue
    const date = resolveDateKey(e)
    if (!date) continue
    if (cutoff && date < cutoff) continue
    const amount = Number(e.amount)
    if (!Number.isFinite(amount)) continue

    if (e.factor === 'emotion') {
      // 情绪：只要有记录即算「当日有情绪」，累加价态与条数后取均值
      let m = sums.get(date)
      if (!m) { m = new Map(); sums.set(date, m) }
      m.set('emotion', (m.get('emotion') ?? 0) + amount)
      emotionCount.set(date, (emotionCount.get(date) ?? 0) + 1)
    } else {
      if (amount <= 0) continue
      let m = sums.get(date)
      if (!m) { m = new Map(); sums.set(date, m) }
      m.set(e.factor, (m.get(e.factor) ?? 0) + amount)
    }
  }

  const out: DayBodyFactor[] = []
  for (const [date, m] of sums) {
    const values: Partial<Record<BodyFactorKey, number>> = {}
    for (const [factor, sum] of m) {
      values[factor] =
        factor === 'emotion'
          ? Math.round((sum / Math.max(1, emotionCount.get(date) ?? 1)) * 100) / 100
          : round1(sum)
    }
    out.push({ date, values })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** 当日身体自评：同一日多条取均值（0-100，非正数忽略） */
export function bodyScoreByDay(
  ratings: ReadonlyArray<BodySelfRating> | null | undefined,
  windowDays = BODY_FACTORS_WINDOW_DAYS,
): Map<string, number> {
  const cutoff = windowCutoffKey(windowDays)
  const acc = new Map<string, { sum: number; n: number }>()
  for (const r of (Array.isArray(ratings) ? ratings : []) as ReadonlyArray<BodySelfRating>) {
    if (!r || typeof r.date !== 'string' || !DATE_KEY_RE.test(r.date)) continue
    if (cutoff && r.date < cutoff) continue
    const s = Number(r.score)
    if (!Number.isFinite(s) || s <= 0) continue
    const cur = acc.get(r.date)
    if (cur) { cur.sum += s; cur.n += 1 } else acc.set(r.date, { sum: s, n: 1 })
  }
  const out = new Map<string, number>()
  for (const [d, v] of acc) out.set(d, round1(v.sum / v.n))
  return out
}

// ============================================================
// 关联与榜单
// ============================================================

/**
 * 单因素影响力：以「当日身体自评」为目标，
 * 比较「有该因素日」与「无该因素日」的自评均值差。只呈现同期差异，不作因果推断。
 */
export function factorImpact(
  factor: BodyFactorKey,
  dayFactors: ReadonlyArray<DayBodyFactor> | null | undefined,
  scoreByDay: Map<string, number>,
): FactorImpact {
  const byDate = new Map<string, DayBodyFactor>()
  for (const df of (Array.isArray(dayFactors) ? dayFactors : []) as ReadonlyArray<DayBodyFactor>) {
    if (df && typeof df.date === 'string') byDate.set(df.date, df)
  }
  let withSum = 0
  let withDays = 0
  let withoutSum = 0
  let withoutDays = 0
  for (const [date, score] of scoreByDay) {
    const df = byDate.get(date)
    const has = !!df && Object.prototype.hasOwnProperty.call(df.values, factor)
    if (has) { withSum += score; withDays += 1 }
    else { withoutSum += score; withoutDays += 1 }
  }
  const withFactor = withDays > 0 ? round1(withSum / withDays) : null
  const withoutFactor = withoutDays > 0 ? round1(withoutSum / withoutDays) : null
  const hasSignal = withDays >= BODY_FACTORS_MIN_DAYS && withoutDays >= BODY_FACTORS_MIN_DAYS
  const delta =
    hasSignal && withFactor !== null && withoutFactor !== null ? round1(withFactor - withoutFactor) : null
  return {
    factor,
    label: BODY_FACTOR_META[factor].label,
    withFactor,
    withoutFactor,
    delta,
    withDays,
    withoutDays,
    hasSignal,
  }
}

/** 影响力榜：按 |delta| 降序（差值相同按有效样本多者优先，再按固定顺序） */
export function rankFactors(impacts: ReadonlyArray<FactorImpact> | null | undefined): FactorImpact[] {
  const order = new Map(BODY_FACTOR_KEYS.map((k, i) => [k, i] as const))
  const list = (Array.isArray(impacts) ? impacts : []) as ReadonlyArray<FactorImpact>
  return [...list].sort((a, b) => {
    const da = a.delta === null ? -1 : Math.abs(a.delta)
    const db = b.delta === null ? -1 : Math.abs(b.delta)
    if (db !== da) return db - da
    const sa = a.withDays + a.withoutDays
    const sb = b.withDays + b.withoutDays
    if (sb !== sa) return sb - sa
    return (order.get(a.factor) ?? 0) - (order.get(b.factor) ?? 0)
  })
}

/**
 * 一站式分析：聚合因素 → 对照当日身体自评 → 输出影响力榜。
 * rating 为「当日身体自评」，无自评的日子不参与对照。
 */
export function analyzeBodyFactors(
  entries: ReadonlyArray<BodyFactorEntry> | null | undefined,
  ratings: ReadonlyArray<BodySelfRating> | null | undefined,
  windowDays = BODY_FACTORS_WINDOW_DAYS,
): BodyFactorsResult {
  const dayFactors = collectDayFactors(entries, windowDays)
  const scores = bodyScoreByDay(ratings, windowDays)
  const impacts = rankFactors(BODY_FACTOR_KEYS.map(f => factorImpact(f, dayFactors, scores)))
  return {
    impacts,
    ratedDays: scores.size,
    factorDays: dayFactors.length,
    windowDays,
    disclaimer: BODY_FACTORS_DISCLAIMER,
  }
}

/** 中性陈述：只描述同期差异，不作判断（无足够样本时给出积累提示） */
export function bodyFactorsInsight(result: BodyFactorsResult): string {
  if (result.ratedDays < BODY_FACTORS_MIN_RATED_DAYS) {
    return `先积累 ${BODY_FACTORS_MIN_RATED_DAYS} 天以上的身体自评（精力 / 心情），这里会给出因素对照。`
  }
  const top = result.impacts.find(i => i.hasSignal && i.delta !== null)
  if (!top) return '目前各因素在有 / 无两侧的天数都还不多，暂时看不出同期差异。'
  const dir = (top.delta as number) >= 0 ? '略高' : '略低'
  return `近 ${result.windowDays} 天里，有${top.label}的日子身体自评平均比没有的日子${dir}（仅供参考，不代表因果）。`
}
