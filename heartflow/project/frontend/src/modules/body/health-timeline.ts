// ============================================================
// 身体温室 · 只读健康时间轴投影（#113）
// ------------------------------------------------------------
// 目标：把散落在多套 KV 里的身体数据，投影成统一 HealthEvent[]，
//       供「今日决策引擎 / 行动复盘」消费。
//
// 宪法约束：
//   - 只读：本模块只调用 storage.getKV，**不写任何 KV、不改旧数据**；
//   - 不臆测：时间 / 数值非法时留空或跳过，不编造默认值；
//   - 本地日历日：有明确本地 date 的记录优先用 date，其余由 ISO 时刻
//     经 getLocalDateKey 推导（UTC+8 凌晨归当日，不用 toISOString().slice）；
//   - 可追溯：每条事件都带 rawRef（源 KV 键 + 源记录 id）。
// ============================================================

import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
// 键从独立常量模块取，不依赖会被 vi.mock 整体替换的 Pinia store
import {
  BODY_LOGS_KEY,
  CYCLE_KEY,
  FASTING_KEY,
  MEDICATION_DOSES_KEY,
  MERIDIAN_KEY,
  RESTING_HR_KEY,
  SIDE_EFFECTS_KEY,
} from './storage-keys'
import { BODY_METRIC_META, BODY_STORAGE_KEYS } from './types'
import { BODY_WISDOM_STORAGE_KEYS } from '../body-wisdom/types'
import type {
  BodyLog,
  CycleRecord,
  MeridianLog,
  SleepLogValue,
  SymptomLogValue,
} from '../../stores/health'
import type {
  BodyMetric,
  FastingSession,
  MedicationDose,
  RestingHrRecord,
  SideEffectLog,
  SleepRecord,
} from './types'
import type { MeridianRecord } from '../body-wisdom/types'

// ---- 公共契约 ----

/** 事件类型：只用「发生过什么」，不输出健康结论 */
export type HealthEventKind =
  | 'sleep'
  | 'exercise'
  | 'meal'
  | 'symptom'
  | 'cycle'
  | 'metric'
  | 'resting_hr'
  | 'hrv'
  | 'fasting'
  | 'medication_dose'
  | 'side_effect'
  | 'meridian'

/** 数据来源；当前存量数据全是 manual，import / derived 预留给后续导入与派生层 */
export type HealthEventSource = 'manual' | 'import' | 'derived'

/** 原始记录引用：可回溯到源 KV 与源记录 id */
export interface HealthEventRawRef {
  key: string
  id: string
}

/** 统一健康事件 */
export interface HealthEvent {
  /** 稳定 id = 源键:源记录 id */
  id: string
  kind: HealthEventKind
  /** 事件发生时刻（ISO UTC）；源数据无合法时刻时为空串 */
  at: string
  /** 本地日历日 YYYY-MM-DD；无法确定时为空串，绝不臆测 */
  localDate: string
  /** 主数值（睡眠/运动/禁食=分钟，心率=bpm，HRV=ms，症状/副作用=主观严重度） */
  value?: number
  unit?: string
  source: HealthEventSource
  rawRef: HealthEventRawRef
  /** 明细：只保留事实字段，不放建议 / 诊断 */
  detail?: Record<string, unknown>
}

/** 投影输入：显式传入便于纯函数测试；不传则从 storage 读 */
export interface HealthTimelineInput {
  bodyLogs?: unknown
  metrics?: unknown
  sleepRecords?: unknown
  restingHr?: unknown
  fastingSessions?: unknown
  medicationDoses?: unknown
  sideEffects?: unknown
  cycleData?: unknown
  meridianLogs?: unknown
  bodyWisdomMeridians?: unknown
}

// ---- 内部工具 ----

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

function validDateKey(v: unknown): string {
  return typeof v === 'string' && DATE_KEY_RE.test(v) ? v : ''
}

function isoAt(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

function localDay(at: string, explicit?: unknown): string {
  const preferred = validDateKey(explicit)
  if (preferred) return preferred
  if (!at) return ''
  return getLocalDateKey(new Date(at))
}

function finiteNumber(v: unknown): number | undefined {
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

/** storage 里同一 KV 可能是数组，也可能是 JSON.stringify 后的字符串，统一读出 */
function readArray<T>(key: string): T[] {
  try {
    // 用 null 作默认值：getKV 的「期望数组守卫」会在默认值为 [] 且
    // 实际存的是 JSON 字符串时直接回退 []，导致 string 形态读不到。
    const raw = storage.getKV<unknown>(key, null)
    if (Array.isArray(raw)) return raw as T[]
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed as T[]
    }
  } catch {
    // 坏数据不抛错、不臆测，按空集处理
  }
  return []
}

function readObject<T extends Record<string, unknown>>(key: string): T | null {
  try {
    const raw = storage.getKV<unknown>(key, null)
    if (isObject(raw)) return raw as T
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw)
      if (isObject(parsed)) return parsed as T
    }
  } catch {
    // 同上
  }
  return null
}

interface MakeEventArgs {
  kind: HealthEventKind
  rawKey: string
  rawId: string
  at: unknown
  date?: unknown
  value?: number
  unit?: string
  detail?: Record<string, unknown>
  source?: HealthEventSource
}

function makeEvent(args: MakeEventArgs): HealthEvent {
  const at = isoAt(args.at)
  const event: HealthEvent = {
    id: `${args.rawKey}:${args.rawId}`,
    kind: args.kind,
    at,
    localDate: localDay(at, args.date),
    source: args.source ?? 'manual',
    rawRef: { key: args.rawKey, id: args.rawId },
  }
  if (args.value !== undefined) event.value = args.value
  if (args.unit) event.unit = args.unit
  if (args.detail && Object.keys(args.detail).length > 0) event.detail = args.detail
  return event
}

// ---- 各数据源投影 ----

function projectBodyLogs(logs: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of logs) {
    if (!isObject(item)) continue
    const log = item as unknown as BodyLog
    if (typeof log.id !== 'string' || typeof log.at !== 'string') continue
    const detail: Record<string, unknown> = {}
    let kind: HealthEventKind | null = null
    let value: number | undefined
    let unit: string | undefined

    switch (log.type) {
      case 'sleep': {
        const v = log.value as Partial<SleepLogValue>
        const hours = finiteNumber(v?.hours)
        if (hours === undefined || hours <= 0) continue
        kind = 'sleep'
        value = Math.round(hours * 60)
        unit = 'min'
        if (v?.stages) detail.stages = v.stages
        if (v?.bedtime) detail.bedtime = v.bedtime
        if (v?.wakeTime) detail.wakeTime = v.wakeTime
        if (finiteNumber(v?.quality) !== undefined) detail.quality = v.quality
        detail.hours = hours
        break
      }
      case 'exercise': {
        const minutes = finiteNumber((log.value as { minutes?: unknown })?.minutes)
        if (minutes === undefined || minutes <= 0) continue
        kind = 'exercise'
        value = minutes
        unit = 'min'
        const type = (log.value as { type?: unknown })?.type
        if (typeof type === 'string' && type) detail.type = type
        break
      }
      case 'meal': {
        kind = 'meal'
        const note = (log.value as { note?: unknown })?.note
        if (typeof note === 'string' && note) detail.note = note
        break
      }
      case 'symptom': {
        const v = log.value as Partial<SymptomLogValue>
        if (typeof v?.name !== 'string' || !v.name.trim()) continue
        kind = 'symptom'
        value = finiteNumber(v.severity)
        unit = ''
        detail.name = v.name.trim()
        if (v.part) detail.part = v.part
        if (finiteNumber(v.durationMin) !== undefined) detail.durationMin = v.durationMin
        if (v.note) detail.note = v.note
        break
      }
      case 'cycle':
        // 周期以 hf:cycle_data 为真源，body_logs 里的 cycle 是双写副本，不重复投影
        continue
      default:
        continue
    }

    out.push(makeEvent({
      kind,
      rawKey: BODY_LOGS_KEY,
      rawId: log.id,
      at: log.at,
      value,
      unit,
      detail,
    }))
  }
  return out
}

function projectMetrics(metrics: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of metrics) {
    if (!isObject(item)) continue
    const m = item as unknown as BodyMetric
    if (typeof m.id !== 'string') continue
    const value = finiteNumber(m.value)
    if (value === undefined) continue
    const meta = BODY_METRIC_META[m.type]
    out.push(makeEvent({
      kind: 'metric',
      rawKey: BODY_STORAGE_KEYS.metrics,
      rawId: m.id,
      at: m.timestamp,
      date: m.date,
      value,
      unit: meta?.unit ?? (typeof m.unit === 'string' ? m.unit : undefined),
      detail: {
        metricType: m.type,
        ...(typeof m.note === 'string' && m.note ? { note: m.note } : {}),
      },
    }))
  }
  return out
}

function projectSleepRecords(records: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of records) {
    if (!isObject(item)) continue
    const s = item as unknown as SleepRecord
    if (typeof s.id !== 'string') continue
    const duration = finiteNumber(s.duration)
    out.push(makeEvent({
      kind: 'sleep',
      rawKey: BODY_STORAGE_KEYS.sleep,
      rawId: s.id,
      at: s.sleepAt || s.wakeAt,
      date: s.date,
      ...(duration !== undefined ? { value: duration, unit: 'min' } : {}),
      detail: {
        ...(finiteNumber(s.quality) !== undefined ? { quality: s.quality } : {}),
        ...(s.stages ? { stages: s.stages } : {}),
        ...(s.wakeAt ? { wakeAt: s.wakeAt } : {}),
        ...(s.dreamNote ? { dreamNote: s.dreamNote } : {}),
      },
    }))
  }
  return out
}

function projectRestingHr(records: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of records) {
    if (!isObject(item)) continue
    const r = item as unknown as RestingHrRecord
    if (typeof r.id !== 'string') continue
    const bpm = finiteNumber(r.bpm)
    if (bpm === undefined || bpm <= 0) continue
    const base = {
      rawKey: RESTING_HR_KEY,
      at: r.at,
      date: r.date,
    }
    out.push(makeEvent({
      ...base,
      kind: 'resting_hr',
      rawId: r.id,
      value: Math.round(bpm),
      unit: 'bpm',
    }))
    const hrv = finiteNumber(r.hrv)
    if (hrv !== undefined && hrv > 0) {
      out.push(makeEvent({
        ...base,
        kind: 'hrv',
        rawId: `${r.id}:hrv`,
        value: Math.round(hrv),
        unit: 'ms',
      }))
    }
  }
  return out
}

function projectFasting(sessions: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of sessions) {
    if (!isObject(item)) continue
    const s = item as unknown as FastingSession
    if (typeof s.id !== 'string') continue
    const start = new Date(s.startedAt)
    const end = s.endedAt ? new Date(s.endedAt) : null
    const validStart = !Number.isNaN(start.getTime())
    const validEnd = !!end && !Number.isNaN(end.getTime())
    // 进行中的会话不臆测实际时长，只记录事实
    const minutes = validStart && validEnd
      ? Math.max(0, Math.round((end!.getTime() - start.getTime()) / 60000))
      : undefined
    out.push(makeEvent({
      kind: 'fasting',
      rawKey: FASTING_KEY,
      rawId: s.id,
      at: s.startedAt,
      date: s.date,
      ...(minutes !== undefined ? { value: minutes, unit: 'min' } : {}),
      detail: {
        presetKey: s.presetKey,
        plannedHours: s.plannedHours,
        ongoing: !validEnd,
        ...(s.reflection ? { reflection: s.reflection } : {}),
      },
    }))
  }
  return out
}

function projectMedicationDoses(doses: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of doses) {
    if (!isObject(item)) continue
    const d = item as unknown as MedicationDose
    if (typeof d.id !== 'string') continue
    out.push(makeEvent({
      kind: 'medication_dose',
      rawKey: MEDICATION_DOSES_KEY,
      rawId: d.id,
      at: d.at,
      date: d.date,
      value: 1,
      unit: '次',
      detail: {
        itemId: d.itemId,
        ...(d.slot ? { slot: d.slot } : {}),
        skipped: !!d.skipped,
        ...(d.note ? { note: d.note } : {}),
      },
    }))
  }
  return out
}

function projectSideEffects(list: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of list) {
    if (!isObject(item)) continue
    const s = item as unknown as SideEffectLog
    if (typeof s.id !== 'string') continue
    const severity = finiteNumber(s.severity)
    out.push(makeEvent({
      kind: 'side_effect',
      rawKey: SIDE_EFFECTS_KEY,
      rawId: s.id,
      at: s.at,
      date: s.date,
      ...(severity !== undefined ? { value: severity, unit: '' } : {}),
      detail: {
        name: s.name,
        ...(s.itemId ? { itemId: s.itemId } : {}),
        ...(s.note ? { note: s.note } : {}),
      },
    }))
  }
  return out
}

function projectCycle(data: unknown): HealthEvent[] {
  if (!isObject(data)) return []
  const c = data as unknown as CycleRecord
  const out: HealthEvent[] = []
  const history = Array.isArray(c.history) ? c.history : []
  for (const h of history) {
    if (!isObject(h)) continue
    const start = validDateKey(h.start)
    if (!start) continue
    const duration = finiteNumber(h.duration)
    out.push(makeEvent({
      kind: 'cycle',
      rawKey: CYCLE_KEY,
      rawId: `cycle:${start}`,
      at: '',
      date: start,
      ...(duration !== undefined ? { value: duration, unit: '天' } : {}),
    }))
  }
  // 老数据可能只有 lastStart / lastDuration 而无 history
  if (out.length === 0) {
    const last = validDateKey(c.lastStart)
    if (last) {
      const duration = finiteNumber(c.lastDuration)
      out.push(makeEvent({
        kind: 'cycle',
        rawKey: CYCLE_KEY,
        rawId: `cycle:${last}`,
        at: '',
        date: last,
        ...(duration !== undefined ? { value: duration, unit: '天' } : {}),
      }))
    }
  }
  return out
}

const FEELING_SCORE: Record<string, number> = { good: 2, ok: 1, bad: 0 }

function projectMeridianLogs(logs: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of logs) {
    if (!isObject(item)) continue
    const m = item as unknown as MeridianLog
    const score = FEELING_SCORE[m.feeling]
    if (score === undefined) continue
    const date = validDateKey(m.date)
    const rawId = `${date || 'nodate'}:${m.hour}`
    out.push(makeEvent({
      kind: 'meridian',
      rawKey: MERIDIAN_KEY,
      rawId,
      at: m.at,
      date: m.date,
      value: score,
      unit: '级',
      detail: {
        hour: m.hour,
        feeling: m.feeling,
        ...(m.organ ? { organ: m.organ } : {}),
        ...(m.name ? { name: m.name } : {}),
      },
    }))
  }
  return out
}

function projectBodyWisdomMeridians(records: unknown[]): HealthEvent[] {
  const out: HealthEvent[] = []
  for (const item of records) {
    if (!isObject(item)) continue
    const m = item as unknown as MeridianRecord
    if (typeof m.id !== 'string') continue
    const score = FEELING_SCORE[m.feeling]
    if (score === undefined) continue
    out.push(makeEvent({
      kind: 'meridian',
      rawKey: BODY_WISDOM_STORAGE_KEYS.MERIDIANS,
      rawId: m.id,
      at: m.recordedAt,
      value: score,
      unit: '级',
      detail: { hour: m.hour, feeling: m.feeling, meridian: m.meridian, ...(m.note ? { note: m.note } : {}) },
    }))
  }
  return out
}

// ---- 公共 API ----

function eventSortKey(e: HealthEvent): string {
  return e.at || `${e.localDate}T00:00:00.000Z`
}

/** 纯函数：把显式传入的存量数据投影为统一事件；同 id 去重，按时间升序。 */
export function buildHealthTimeline(input: HealthTimelineInput = {}): HealthEvent[] {
  const events: HealthEvent[] = [
    ...projectBodyLogs(asArray(input.bodyLogs)),
    ...projectMetrics(asArray(input.metrics)),
    ...projectSleepRecords(asArray(input.sleepRecords)),
    ...projectRestingHr(asArray(input.restingHr)),
    ...projectFasting(asArray(input.fastingSessions)),
    ...projectMedicationDoses(asArray(input.medicationDoses)),
    ...projectSideEffects(asArray(input.sideEffects)),
    ...projectCycle(input.cycleData),
    ...projectMeridianLogs(asArray(input.meridianLogs)),
    ...projectBodyWisdomMeridians(asArray(input.bodyWisdomMeridians)),
  ]

  const seen = new Set<string>()
  const deduped = events.filter((e) => {
    if (seen.has(e.id)) return false
    seen.add(e.id)
    return true
  })
  return deduped.sort((a, b) => {
    const ka = eventSortKey(a)
    const kb = eventSortKey(b)
    return ka < kb ? -1 : ka > kb ? 1 : 0
  })
}

/** 只读：从 storage 拉取各存量数据源并投影；不写任何 KV。 */
export function readHealthTimeline(): HealthEvent[] {
  return buildHealthTimeline({
    bodyLogs: readArray(BODY_LOGS_KEY),
    metrics: readArray(BODY_STORAGE_KEYS.metrics),
    sleepRecords: readArray(BODY_STORAGE_KEYS.sleep),
    restingHr: readArray(RESTING_HR_KEY),
    fastingSessions: readArray(FASTING_KEY),
    medicationDoses: readArray(MEDICATION_DOSES_KEY),
    sideEffects: readArray(SIDE_EFFECTS_KEY),
    cycleData: readObject(CYCLE_KEY),
    meridianLogs: readArray(MERIDIAN_KEY),
    bodyWisdomMeridians: readArray(BODY_WISDOM_STORAGE_KEYS.MERIDIANS),
  })
}

/** 按本地日历日分组；无法确定日期的事件不进任何分组。 */
export function groupByLocalDate(
  events: ReadonlyArray<HealthEvent>,
): Record<string, HealthEvent[]> {
  const out: Record<string, HealthEvent[]> = {}
  for (const e of events) {
    if (!e.localDate) continue
    if (!out[e.localDate]) out[e.localDate] = []
    out[e.localDate].push(e)
  }
  return out
}

/** 按类型筛选，保持传入顺序。 */
export function eventsOfKind(
  events: ReadonlyArray<HealthEvent>,
  kind: HealthEventKind,
): HealthEvent[] {
  return events.filter((e) => e.kind === kind)
}
