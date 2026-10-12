// ============================================================
// 身体温室 · 训练负荷 / 心率区间引擎（INCR-588）
// 区间加权负荷 0-21 / 急性-慢性负荷比 / 训练状态提示
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判（非医疗、非训练指导口径）：
// - 有区间录入时按 区间权重（Z1×1 … Z5×8）加权合计，无区间时按 强度 × 时长 近似；
// - 0-21 为本地饱和映射（21 × w / (w + 240)），对齐穿戴设备口径而非复刻精度；
// - 缺失强度且无区间的记录不估算、不计入，不臆测；
// - 急性-慢性比对齐 ACWR 方法论：近 7 日合计 ÷（近 28 日合计 ÷ 4）；
// - 全部日键走本地日历日，避免 UTC 切日歧义。
// ============================================================

import type { HrZoneKey, HrZoneMinutes } from './types'
import { getLocalDateKey } from '../../utils/time'

// ============================================================
// 常量
// ============================================================

/** 负荷分上限（对齐 0-21 口径） */
export const STRAIN_MAX = 21

/** 饱和半值：加权分钟合计 = 240 时，负荷分为上限的一半 */
export const STRAIN_HALF_SATURATION = 240

/** 心率区间键顺序（Z1 热身 ~ Z5 极限） */
export const HR_ZONE_KEYS: readonly HrZoneKey[] = ['z1', 'z2', 'z3', 'z4', 'z5']

/** 区间元数据：百分比按最大心率推算，权重随区间非线性递增（仅参考） */
export const HR_ZONE_META: Record<HrZoneKey, { label: string; minPct: number; maxPct: number; weight: number }> = {
  z1: { label: '热身', minPct: 50, maxPct: 60, weight: 1 },
  z2: { label: '轻松', minPct: 60, maxPct: 70, weight: 2 },
  z3: { label: '有氧', minPct: 70, maxPct: 80, weight: 3 },
  z4: { label: '阈值', minPct: 80, maxPct: 90, weight: 5 },
  z5: { label: '极限', minPct: 90, maxPct: 100, weight: 8 },
}

/** 无区间记录时的强度权重（light / moderate / vigorous / extreme） */
export const INTENSITY_LOAD_WEIGHT: Record<string, number> = {
  light: 1.5,
  moderate: 2.5,
  vigorous: 4.5,
  extreme: 7,
}

/** 急性窗口（近 7 日） */
export const ACUTE_WINDOW_DAYS = 7
/** 慢性窗口（近 28 日） */
export const CHRONIC_WINDOW_DAYS = 28
/** 急性-慢性比下界：低于视为「偏低」 */
export const ACWR_LOW_BAND = 0.8
/** 急性-慢性比上界：高于视为「偏高」 */
export const ACWR_HIGH_BAND = 1.3
/** 慢性窗口内至少活跃天数，不足给出「记录待积累」 */
export const MIN_CHRONIC_ACTIVE_DAYS = 3
/** 逐日负荷默认展示窗口（天） */
export const TRAINING_LOAD_WINDOW_DAYS = 14

/** 非医疗 / 非训练指导口径声明（UI 须显式呈现） */
export const TRAINING_LOAD_DISCLAIMER =
  '训练负荷为运动记录（时长 × 强度 / 心率区间）的本地对照参考，不构成训练指导或医疗建议；请以自身感受为准。'

// ============================================================
// 工具函数
// ============================================================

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

/** 分钟净化：非正数 / 非法值按 0，四舍五入，单项上限 600 分钟 */
function pickMinutes(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(600, Math.round(v)) : 0
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

// ============================================================
// 区间加权负荷
// ============================================================

/**
 * 区间时长净化：全部为 0 / 非法时返回 null（不臆测）；否则返回五区间整数值。
 */
export function normalizeHrZones(input?: Partial<HrZoneMinutes> | null): HrZoneMinutes | null {
  if (!input) return null
  const src = input as Partial<Record<HrZoneKey, unknown>>
  const out: HrZoneMinutes = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 }
  let total = 0
  for (const key of HR_ZONE_KEYS) {
    out[key] = pickMinutes(src[key])
    total += out[key]
  }
  return total > 0 ? out : null
}

/** 区间加权分钟合计（Z1×1 … Z5×8；无有效区间返回 0） */
export function weightedZoneMinutes(zones?: Partial<HrZoneMinutes> | null): number {
  const normalized = normalizeHrZones(zones)
  if (!normalized) return 0
  let weighted = 0
  for (const key of HR_ZONE_KEYS) {
    weighted += normalized[key] * HR_ZONE_META[key].weight
  }
  return weighted
}

/** 0-21 饱和映射：21 × w / (w + 240)，一位小数；非正数返回 0 */
export function strainFromLoadUnits(loadUnits: number): number {
  const w = typeof loadUnits === 'number' && Number.isFinite(loadUnits) && loadUnits > 0 ? loadUnits : 0
  if (w <= 0) return 0
  return round1(STRAIN_MAX * (w / (w + STRAIN_HALF_SATURATION)))
}

/** 区间明细 */
export interface StrainZoneDetail {
  key: HrZoneKey
  label: string
  minutes: number
  weight: number
  /** 提供有效 maxHr 时给出 bpm 区间，否则 null */
  bpmRange: string | null
}

/** 区间加权负荷结果 */
export interface StrainResult {
  /** 区间加权分钟（未饱和的负荷单位） */
  loadUnits: number
  /** 0-21 负荷分（一位小数） */
  strain: number
  zones: StrainZoneDetail[]
  /** 是否来自真实区间录入（false = 无有效区间，结果为 0） */
  fromZones: boolean
}

/**
 * 区间加权负荷：zones 各区间分钟 + 可选最大心率（用于展示 bpm 参考区间）。
 * 无有效区间时结果为 0，不臆测。
 */
export function computeStrain(zones?: Partial<HrZoneMinutes> | null, maxHr?: number): StrainResult {
  const normalized = normalizeHrZones(zones)
  const validMax =
    typeof maxHr === 'number' && Number.isFinite(maxHr) && maxHr > 0 ? Math.round(maxHr) : null

  const details: StrainZoneDetail[] = HR_ZONE_KEYS.map(key => {
    const meta = HR_ZONE_META[key]
    return {
      key,
      label: meta.label,
      minutes: normalized ? normalized[key] : 0,
      weight: meta.weight,
      bpmRange: validMax
        ? `${Math.round((validMax * meta.minPct) / 100)}-${Math.round((validMax * meta.maxPct) / 100)}bpm`
        : null,
    }
  })

  const loadUnits = normalized
    ? Math.round(details.reduce((sum, d) => sum + d.minutes * d.weight, 0) * 10) / 10
    : 0

  return { loadUnits, strain: strainFromLoadUnits(loadUnits), zones: details, fromZones: normalized !== null }
}

// ============================================================
// 记录 / 逐日负荷
// ============================================================

/** 负荷样本（结构兼容 ExerciseRecord，字段缺失不臆测） */
export interface TrainingLoadSample {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 运动时长（分钟） */
  duration: number
  /** 运动强度（无区间时的近似权重来源） */
  intensity?: string
  /** 心率区间时长（可选；有值时优先于强度近似） */
  hrZones?: Partial<HrZoneMinutes> | null
}

/** 单条记录负荷 */
export interface RecordLoad {
  loadUnits: number
  strain: number
  /** 负荷是否来自区间录入（false = 强度近似或数据不足） */
  fromZones: boolean
}

/** 单条记录负荷：有区间用区间加权，无区间用 强度权重 × 时长；两者皆缺则不估算（0） */
export function recordLoad(record: TrainingLoadSample): RecordLoad {
  const zones = normalizeHrZones(record?.hrZones)
  if (zones) {
    const loadUnits = weightedZoneMinutes(zones)
    return { loadUnits, strain: strainFromLoadUnits(loadUnits), fromZones: true }
  }
  const duration = pickMinutes(record?.duration)
  const weight =
    typeof record?.intensity === 'string' ? INTENSITY_LOAD_WEIGHT[record.intensity] : undefined
  if (duration <= 0 || !weight) return { loadUnits: 0, strain: 0, fromZones: false }
  const loadUnits = round1(duration * weight)
  return { loadUnits, strain: strainFromLoadUnits(loadUnits), fromZones: false }
}

/** 逐日负荷 */
export interface TrainingLoadDay {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 当日负荷单位合计 */
  loadUnits: number
  /** 当日 0-21 负荷分（对当日合计饱和一次） */
  strain: number
  /** 当日记录条数 */
  workouts: number
  /** 当日是否含区间数据 */
  hasZoneData: boolean
}

/** 单日负荷：合计当日各记录后饱和一次；无记录为 0，不臆测 */
export function trainingLoadByDay(
  samples: ReadonlyArray<TrainingLoadSample>,
  date: string,
): TrainingLoadDay {
  const day = isValidKey(date) ? date : getLocalDateKey()
  let loadUnits = 0
  let workouts = 0
  let hasZoneData = false
  for (const s of samples ?? []) {
    if (!s || !isValidKey(s.date) || s.date !== day) continue
    const r = recordLoad(s)
    loadUnits += r.loadUnits
    workouts++
    if (r.fromZones) hasZoneData = true
  }
  loadUnits = round1(loadUnits)
  return { date: day, loadUnits, strain: strainFromLoadUnits(loadUnits), workouts, hasZoneData }
}

/**
 * 逐日负荷序列（旧 → 新，含无记录日 0）。
 */
export function trainingLoadSeries(
  samples: ReadonlyArray<TrainingLoadSample>,
  refDate?: string,
  days: number = TRAINING_LOAD_WINDOW_DAYS,
): TrainingLoadDay[] {
  const ref = isValidKey(refDate) ? refDate : getLocalDateKey()
  const count = Number.isFinite(days) && days > 0 ? Math.floor(days) : TRAINING_LOAD_WINDOW_DAYS
  const out: TrainingLoadDay[] = []
  for (let i = count - 1; i >= 0; i--) {
    out.push(trainingLoadByDay(samples, addDays(ref, -i)))
  }
  return out
}

// ============================================================
// 急性-慢性负荷比 / 训练状态
// ============================================================

/** 负荷档位：偏低 / 平稳 / 偏高（相对自身前后对照的中性词） */
export type TrainingLoadBand = 'lower' | 'steady' | 'higher'

/** 急性-慢性负荷比结果 */
export interface AcuteChronicResult {
  refDate: string
  /** 近 7 日负荷合计 */
  acuteLoad: number
  /** 近 28 日负荷 ÷ 4（每周均量） */
  chronicWeeklyLoad: number
  /** 急性 ÷ 慢性每周均量；慢性为 0 时 null */
  ratio: number | null
  band: TrainingLoadBand | null
  /** 近 28 日有记录的天数 */
  activeDays: number
}

/**
 * 急性-慢性负荷比（ACWR）：近 7 日合计 ÷（近 28 日合计 ÷ 4）。
 * 慢性为 0 时 ratio 为 null；档位边界：< 0.8 偏低 / 0.8~1.3 平稳 / > 1.3 偏高。
 */
export function acuteChronicRatio(
  dailyLoads: ReadonlyArray<TrainingLoadDay>,
  refDate?: string,
  opts?: { acuteDays?: number; chronicDays?: number },
): AcuteChronicResult {
  const ref = isValidKey(refDate) ? refDate : getLocalDateKey()
  const acuteDays =
    typeof opts?.acuteDays === 'number' && opts.acuteDays > 0 ? Math.floor(opts.acuteDays) : ACUTE_WINDOW_DAYS
  const chronicDays =
    typeof opts?.chronicDays === 'number' && opts.chronicDays > 0
      ? Math.floor(opts.chronicDays)
      : CHRONIC_WINDOW_DAYS

  const byDate = new Map<string, TrainingLoadDay>()
  for (const d of dailyLoads ?? []) {
    if (d && isValidKey(d.date)) byDate.set(d.date, d)
  }

  let acuteLoad = 0
  for (let i = 0; i < acuteDays; i++) {
    acuteLoad += byDate.get(addDays(ref, -i))?.loadUnits ?? 0
  }

  let chronicLoad = 0
  let activeDays = 0
  for (let i = 0; i < chronicDays; i++) {
    const d = byDate.get(addDays(ref, -i))
    chronicLoad += d?.loadUnits ?? 0
    if ((d?.workouts ?? 0) > 0) activeDays++
  }

  const chronicWeeklyLoad = chronicLoad / (chronicDays / 7)
  const ratio = chronicWeeklyLoad > 0 ? round1(acuteLoad / chronicWeeklyLoad) : null
  const band: TrainingLoadBand | null =
    ratio === null ? null : ratio < ACWR_LOW_BAND ? 'lower' : ratio > ACWR_HIGH_BAND ? 'higher' : 'steady'

  return {
    refDate: ref,
    acuteLoad: round1(acuteLoad),
    chronicWeeklyLoad: round1(chronicWeeklyLoad),
    ratio,
    band,
    activeDays,
  }
}

/** 训练状态提示 */
export interface TrainingStatusResult {
  key: 'insufficient' | TrainingLoadBand
  label: string
  detail: string
  ratio: number | null
  acuteLoad: number
  chronicWeeklyLoad: number
  activeDays: number
}

/**
 * 训练状态：急慢性比 + 活跃天数 → 中性状态提示（只描述自身前后对照，不构成训练建议）。
 */
export function trainingStatus(
  dailyLoads: ReadonlyArray<TrainingLoadDay>,
  refDate?: string,
): TrainingStatusResult {
  const acwr = acuteChronicRatio(dailyLoads, refDate)
  const base = {
    ratio: acwr.ratio,
    acuteLoad: acwr.acuteLoad,
    chronicWeeklyLoad: acwr.chronicWeeklyLoad,
    activeDays: acwr.activeDays,
  }
  if (acwr.ratio === null || acwr.activeDays < MIN_CHRONIC_ACTIVE_DAYS) {
    return {
      key: 'insufficient',
      label: '记录待积累',
      detail: '近 4 周的运动记录还不多，先积累几次，就能看到负荷节奏的对照。',
      ...base,
    }
  }
  switch (acwr.band) {
    case 'lower':
      return {
        key: 'lower',
        label: '负荷偏低',
        detail: '最近 7 天的负荷低于近 4 周的每周均量，作为自身前后的对照参考。',
        ...base,
      }
    case 'higher':
      return {
        key: 'higher',
        label: '负荷偏高',
        detail: '最近 7 天的负荷高于近 4 周的每周均量，作为自身前后的对照参考。',
        ...base,
      }
    default:
      return {
        key: 'steady',
        label: '节奏平稳',
        detail: '最近 7 天的负荷与近 4 周的每周均量相当。',
        ...base,
      }
  }
}