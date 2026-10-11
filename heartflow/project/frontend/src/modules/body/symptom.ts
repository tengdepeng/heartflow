// ============================================================
// 身体温室 · 症状追踪引擎（INCR-592）
// 结构化症状归一化 / 频次与严重度统计 / 逐日分布 / 与睡眠·饮食·周期的关联
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 症状仅作自我观察的记录，不下诊断、不给医疗建议、不使用「异常/危险」字眼；
// - 关联只呈现「有症状日 vs 无症状日」的事实对照，不作因果推断；
// - 所有日键均走本地日历日，避免 UTC 切日歧义。
// ============================================================

import { getLocalDateKey } from '../../utils/time'
import type { SymptomRecord, SymptomSeverity } from './types'
import type { CycleSample, CyclePhase } from './cycle-prediction'
import { CYCLE_PHASE_META, cyclePhaseAt, learnCycleLength } from './cycle-prediction'

/** 常见症状预设（可自由输入自定义名，预设仅作快捷入口） */
export const SYMPTOM_PRESETS: readonly string[] = [
  '头痛', '头晕', '疲劳', '失眠', '腹痛', '经痛',
  '恶心', '食欲不振', '便秘', '腹泻', '心悸', '焦虑',
  '鼻塞', '咳嗽', '咽痛', '关节痛', '肌肉酸痛', '皮肤不适',
  '眼疲劳', '情绪低落',
]

/** 严重度元数据：中性展示名 + 配色（0-3 仅表程度，非医疗分级） */
export const SYMPTOM_SEVERITY_META: Record<SymptomSeverity, { label: string; color: string }> = {
  0: { label: '轻微', color: '#6b9fc4' },
  1: { label: '轻度', color: '#5ab8a0' },
  2: { label: '中度', color: '#c8a24a' },
  3: { label: '明显', color: '#e06c8a' },
}

/** 非医疗口径声明（UI 须显式呈现） */
export const SYMPTOM_DISCLAIMER = '症状记录仅用于自我观察，不构成任何诊断或医疗建议。'

/** 关联对照的默认观察窗口（天） */
export const SYMPTOM_CORRELATION_WINDOW_DAYS = 30
/** 逐日分布默认窗口（天） */
export const SYMPTOM_SERIES_WINDOW_DAYS = 14

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 归一化严重度到 0-3 */
function clampSeverity(v: unknown): SymptomSeverity {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0
  return (n < 0 ? 0 : n > 3 ? 3 : n) as SymptomSeverity
}

function toPositiveInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

function isValidKey(v: unknown): v is string {
  return typeof v === 'string' && DATE_KEY_RE.test(v)
}

/** 严重度的中性展示名 */
export function symptomSeverityLabel(severity: number): string {
  return SYMPTOM_SEVERITY_META[clampSeverity(severity)].label
}

/** 症状日志的最小结构（与 BodyLog 的 symptom 类型对应） */
export interface SymptomLogLike {
  id?: string
  type?: string
  value?: Record<string, any>
  at?: string
}

/** 单条症状日志 → 结构化记录（缺少症状名返回 null） */
export function normalizeSymptomLog(log: SymptomLogLike | null | undefined): SymptomRecord | null {
  const v = log?.value
  if (!v || typeof v.name !== 'string' || !v.name.trim()) return null
  const at = typeof log?.at === 'string' && log.at ? log.at : ''
  const date = at ? getLocalDateKey(new Date(at)) : getLocalDateKey(new Date())
  return {
    id: typeof log?.id === 'string' && log.id ? log.id : `sym_${date}_${v.name.trim()}`,
    name: v.name.trim(),
    severity: clampSeverity(v.severity),
    part: typeof v.part === 'string' && v.part.trim() ? v.part.trim() : undefined,
    durationMin: toPositiveInt(v.durationMin) || undefined,
    note: typeof v.note === 'string' && v.note.trim() ? v.note.trim() : undefined,
    date,
    at,
  }
}

/** 观察窗口的起始本地日键（含今天，共 windowDays 天）；windowDays <= 0 返回 null 表示不限 */
function windowCutoffKey(windowDays: number): string | null {
  if (!Number.isFinite(windowDays) || windowDays <= 0) return null
  const days = Math.floor(windowDays)
  const d = new Date()
  d.setDate(d.getDate() - (days - 1))
  return getLocalDateKey(d)
}

/** 从身体日志中提取症状记录（可按近 N 日窗口过滤），按时间倒序 */
export function symptomsFromLogs(
  logs: ReadonlyArray<SymptomLogLike> | null | undefined,
  windowDays = 0,
): SymptomRecord[] {
  if (!Array.isArray(logs)) return []
  const cutoff = windowCutoffKey(windowDays)
  const out: SymptomRecord[] = []
  for (const l of logs) {
    if (!l || l.type !== 'symptom') continue
    const rec = normalizeSymptomLog(l)
    if (!rec) continue
    if (cutoff && rec.date < cutoff) continue
    out.push(rec)
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** 单个症状的统计 */
export interface SymptomStat {
  name: string
  /** 出现次数 */
  count: number
  /** 平均严重度（1 位小数） */
  avgSeverity: number
  /** 最高严重度 */
  maxSeverity: SymptomSeverity
  /** 最近一次出现的本地日键 */
  lastDate: string
}

/** 按症状名聚合：频次 + 平均/最高严重度，按频次降序（同频按名称升序） */
export function symptomStats(
  records: ReadonlyArray<SymptomRecord> | null | undefined,
  windowDays = 0,
): SymptomStat[] {
  if (!Array.isArray(records)) return []
  const cutoff = windowCutoffKey(windowDays)
  const map = new Map<string, { count: number; sum: number; max: SymptomSeverity; last: string }>()
  for (const r of records) {
    if (!r || typeof r.name !== 'string' || !r.name) continue
    if (cutoff && isValidKey(r.date) && r.date < cutoff) continue
    const sev = clampSeverity(r.severity)
    const cur = map.get(r.name)
    if (!cur) {
      map.set(r.name, { count: 1, sum: sev, max: sev, last: r.date })
    } else {
      cur.count += 1
      cur.sum += sev
      if (sev > cur.max) cur.max = sev
      if (isValidKey(r.date) && (!isValidKey(cur.last) || r.date > cur.last)) cur.last = r.date
    }
  }
  return [...map.entries()]
    .map(([name, s]) => ({
      name,
      count: s.count,
      avgSeverity: Math.round((s.sum / s.count) * 10) / 10,
      maxSeverity: s.max,
      lastDate: s.last,
    }))
    .sort((a, b) => (b.count - a.count) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** 逐日症状分布（升序，含今天） */
export interface SymptomDay {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 当日症状条数 */
  count: number
  /** 当日最高严重度（无记录为 0） */
  maxSeverity: SymptomSeverity
  hasData: boolean
}

/** 近 N 个本地日历日的症状条数与最高严重度 */
export function symptomDailySeries(
  records: ReadonlyArray<SymptomRecord> | null | undefined,
  windowDays = SYMPTOM_SERIES_WINDOW_DAYS,
): SymptomDay[] {
  const days = Number.isFinite(windowDays) && windowDays > 0 ? Math.floor(windowDays) : SYMPTOM_SERIES_WINDOW_DAYS
  const countByDate = new Map<string, number>()
  const maxByDate = new Map<string, SymptomSeverity>()
  if (Array.isArray(records)) {
    for (const r of records) {
      if (!r || !isValidKey(r.date)) continue
      const sev = clampSeverity(r.severity)
      countByDate.set(r.date, (countByDate.get(r.date) ?? 0) + 1)
      const prev = maxByDate.get(r.date)
      if (prev === undefined || sev > prev) maxByDate.set(r.date, sev)
    }
  }

  const out: SymptomDay[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const date = getLocalDateKey(d)
    const count = countByDate.get(date) ?? 0
    out.push({ date, count, maxSeverity: maxByDate.get(date) ?? 0, hasData: count > 0 })
  }
  return out
}

/** 有症状日 / 无症状日 的因素对照 */
export interface SymptomFactorComparison {
  key: 'sleep' | 'meal'
  label: string
  unit: string
  /** 有症状日的因素均值（无样本为 null） */
  withSymptomAvg: number | null
  /** 无症状日的因素均值（无样本为 null） */
  withoutSymptomAvg: number | null
  /** 差值 = 有症状日 − 无症状日（1 位小数，样本不足为 null） */
  delta: number | null
  withDays: number
  withoutDays: number
  /** 两侧样本均 ≥ 2 才给出对照，避免小样本误读 */
  hasSignal: boolean
}

const CORRELATION_MIN_DAYS = 2

/** 按本地日历日聚合睡眠小时 / 饮食次数 */
function collectDayFactors(logs: ReadonlyArray<SymptomLogLike>): {
  sleepHours: Map<string, number>
  mealCount: Map<string, number>
} {
  const sleepHours = new Map<string, number>()
  const mealCount = new Map<string, number>()
  for (const l of logs) {
    if (!l || typeof l.at !== 'string' || !l.at) continue
    const key = getLocalDateKey(new Date(l.at))
    if (l.type === 'sleep') {
      const h = typeof l.value?.hours === 'number' && Number.isFinite(l.value.hours) ? l.value.hours : 0
      if (h > 0) sleepHours.set(key, (sleepHours.get(key) ?? 0) + h)
    } else if (l.type === 'meal') {
      mealCount.set(key, (mealCount.get(key) ?? 0) + 1)
    }
  }
  return { sleepHours, mealCount }
}

function compareFactor(
  key: 'sleep' | 'meal',
  label: string,
  unit: string,
  byDay: Map<string, number>,
  symptomDates: Set<string>,
): SymptomFactorComparison {
  let withSum = 0
  let withDays = 0
  let withoutSum = 0
  let withoutDays = 0
  for (const [date, value] of byDay) {
    if (symptomDates.has(date)) { withSum += value; withDays += 1 }
    else { withoutSum += value; withoutDays += 1 }
  }
  const withSymptomAvg = withDays > 0 ? Math.round((withSum / withDays) * 10) / 10 : null
  const withoutSymptomAvg = withoutDays > 0 ? Math.round((withoutSum / withoutDays) * 10) / 10 : null
  const hasSignal = withDays >= CORRELATION_MIN_DAYS && withoutDays >= CORRELATION_MIN_DAYS
  const delta = hasSignal && withSymptomAvg !== null && withoutSymptomAvg !== null
    ? Math.round((withSymptomAvg - withoutSymptomAvg) * 10) / 10
    : null
  return { key, label, unit, withSymptomAvg, withoutSymptomAvg, delta, withDays, withoutDays, hasSignal }
}

/**
 * 症状 × 睡眠 / 饮食 的事实对照：
 * 以「有症状日 vs 无症状日」的因素均值差呈现，不作因果推断。
 */
export function symptomCorrelations(
  records: ReadonlyArray<SymptomRecord> | null | undefined,
  logs: ReadonlyArray<SymptomLogLike> | null | undefined,
  windowDays = SYMPTOM_CORRELATION_WINDOW_DAYS,
): SymptomFactorComparison[] {
  const cutoff = windowCutoffKey(windowDays)
  const symptomDates = new Set<string>()
  if (Array.isArray(records)) {
    for (const r of records) {
      if (!r || !isValidKey(r.date)) continue
      if (cutoff && r.date < cutoff) continue
      symptomDates.add(r.date)
    }
  }
  const { sleepHours, mealCount } = collectDayFactors(Array.isArray(logs) ? logs : [])
  if (cutoff) {
    for (const key of [...sleepHours.keys()]) if (key < cutoff) sleepHours.delete(key)
    for (const key of [...mealCount.keys()]) if (key < cutoff) mealCount.delete(key)
  }
  return [
    compareFactor('sleep', '睡眠', 'h', sleepHours, symptomDates),
    compareFactor('meal', '饮食', '次', mealCount, symptomDates),
  ]
}

/** 症状记录在周期各阶段的分布 */
export interface SymptomPhaseCount {
  phase: CyclePhase
  label: string
  color: string
  count: number
}

/** 按周期阶段统计症状条数（无周期历史返回空数组） */
export function symptomPhaseBreakdown(
  records: ReadonlyArray<SymptomRecord> | null | undefined,
  cycleHistory: ReadonlyArray<CycleSample> | null | undefined,
): SymptomPhaseCount[] {
  if (!Array.isArray(cycleHistory) || cycleHistory.length === 0) return []
  if (!Array.isArray(records) || records.length === 0) {
    return phaseOrder().map(p => ({ phase: p, label: CYCLE_PHASE_META[p].label, color: CYCLE_PHASE_META[p].color, count: 0 }))
  }
  const stats = learnCycleLength(cycleHistory)
  const tally = new Map<CyclePhase, number>()
  for (const r of records) {
    if (!r || !isValidKey(r.date)) continue
    const info = cyclePhaseAt(r.date, cycleHistory, stats)
    if (!info.hasData || info.phase === 'unknown') continue
    tally.set(info.phase, (tally.get(info.phase) ?? 0) + 1)
  }
  return phaseOrder().map(p => ({
    phase: p,
    label: CYCLE_PHASE_META[p].label,
    color: CYCLE_PHASE_META[p].color,
    count: tally.get(p) ?? 0,
  }))
}

function phaseOrder(): CyclePhase[] {
  return ['menstrual', 'follicular', 'ovulation', 'luteal']
}

/** 中性陈述：只描述症状在周期阶段上的分布，不作判断 */
export function symptomPhaseInsight(counts: ReadonlyArray<SymptomPhaseCount> | null | undefined): string {
  if (!Array.isArray(counts) || counts.length === 0) {
    return '记录周期后，这里会出现症状与周期阶段的分布。'
  }
  const total = counts.reduce((s, c) => s + c.count, 0)
  if (total === 0) return '暂无可归入周期阶段的症状记录。'
  const top = counts.reduce((a, b) => (b.count > a.count ? b : a))
  return `近 ${total} 条症状记录中，${top.count} 条出现在${top.label}。`
}
