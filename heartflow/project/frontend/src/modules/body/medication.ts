// ============================================================
// 身体温室 · 用药 / 补剂追踪引擎（INCR-591）
// 条目归一化 / 今日待办时点 / 依从率 / 逐日服药序列 / 副作用统计
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判：
// - 仅记录用户自填的用药与补剂信息，不给用药建议、不做剂量指导、不下诊断；
// - 依从率仅作「记录完成度」的事实对照，不使用「漏服/危险/异常」等评判字眼；
// - 副作用与症状分开记录，只呈现频次与程度；
// - 所有日键均走本地日历日，避免 UTC 切日歧义。
// ============================================================

import { getLocalDateKey } from '../../utils/time'
import type {
  MedicationItem,
  MedicationDose,
  SideEffectLog,
  MedicationKind,
  MedicationFrequency,
  SymptomSeverity,
} from './types'

/** 条目类型元数据 */
export const MEDICATION_KIND_META: Record<MedicationKind, { label: string; icon: string }> = {
  medication: { label: '药品', icon: '💊' },
  supplement: { label: '补剂', icon: '🧴' },
}

/** 服药频率元数据 */
export const MEDICATION_FREQUENCY_META: Record<MedicationFrequency, { label: string }> = {
  daily: { label: '每日' },
  weekly: { label: '每周' },
  asNeeded: { label: '按需' },
}

/** 常见副作用预设（可自由输入自定义名，预设仅作快捷入口） */
export const SIDE_EFFECT_PRESETS: readonly string[] = [
  '恶心', '头晕', '嗜睡', '口干', '胃部不适', '食欲变化',
  '便秘', '腹泻', '皮疹', '情绪波动', '心悸', '失眠',
]

/** 非医疗口径声明（UI 须显式呈现） */
export const MEDICATION_DISCLAIMER =
  '用药与补剂记录仅用于自我管理，不构成任何用药建议、诊断或剂量指导；具体用法请遵医嘱。'

/** 依从率默认观察窗口（天） */
export const MEDICATION_ADHERENCE_WINDOW_DAYS = 30
/** 逐日服药默认窗口（天） */
export const MEDICATION_SERIES_WINDOW_DAYS = 14

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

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

/** 归一化严重度到 0-3 */
function clampSeverity(v: unknown): SymptomSeverity {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0
  return (n < 0 ? 0 : n > 3 ? 3 : n) as SymptomSeverity
}

/** 规范化时点 HH:MM，非法返回空串 */
export function normalizeTimeSlot(v: unknown): string {
  if (typeof v !== 'string') return ''
  const t = v.trim()
  return TIME_RE.test(t) ? t : ''
}

/** 规范化每周服药日：去重、仅保留 0-6、升序 */
export function normalizeWeekdays(v: unknown): number[] {
  if (!Array.isArray(v)) return []
  const set = new Set<number>()
  for (const d of v) {
    const n = typeof d === 'number' ? Math.round(d) : NaN
    if (Number.isInteger(n) && n >= 0 && n <= 6) set.add(n)
  }
  return [...set].sort((a, b) => a - b)
}

/** 用药条目录入载荷 */
export interface MedicationItemInput {
  name: string
  kind?: MedicationKind
  amount?: number
  unit?: string
  frequency?: MedicationFrequency
  times?: string[]
  weekdays?: number[]
  startDate?: string
  endDate?: string
  note?: string
  enabled?: boolean
}

/** 归一化用药条目（缺少名称返回 null） */
export function normalizeMedicationItem(
  input: (MedicationItemInput & { id?: string; createdAt?: string }) | null | undefined,
): MedicationItem | null {
  if (!input) return null
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return null

  const kind: MedicationKind = input.kind === 'supplement' ? 'supplement' : 'medication'
  const frequency: MedicationFrequency =
    input.frequency === 'weekly' || input.frequency === 'asNeeded' ? input.frequency : 'daily'

  const times = Array.isArray(input.times)
    ? [...new Set(input.times.map(normalizeTimeSlot).filter(Boolean))].sort()
    : []
  const weekdays = frequency === 'weekly' ? normalizeWeekdays(input.weekdays) : []

  const amount =
    typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0
      ? input.amount
      : undefined
  const unit = typeof input.unit === 'string' && input.unit.trim() ? input.unit.trim() : undefined

  return {
    id:
      typeof input.id === 'string' && input.id
        ? input.id
        : `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    kind,
    amount,
    unit,
    frequency,
    times,
    weekdays: weekdays.length ? weekdays : undefined,
    startDate: isValidKey(input.startDate) ? input.startDate : getLocalDateKey(),
    endDate: isValidKey(input.endDate) ? input.endDate : undefined,
    note: typeof input.note === 'string' && input.note.trim() ? input.note.trim() : undefined,
    enabled: input.enabled !== false,
    createdAt:
      typeof input.createdAt === 'string' && input.createdAt ? input.createdAt : new Date().toISOString(),
  }
}

/** 归一化条目列表（丢弃无效项，保持顺序） */
export function medicationsFromItems(
  items: ReadonlyArray<MedicationItem> | null | undefined,
): MedicationItem[] {
  if (!Array.isArray(items)) return []
  const out: MedicationItem[] = []
  for (const it of items) {
    const n = normalizeMedicationItem(it)
    if (n) out.push(n)
  }
  return out
}

/** 服药记录录入载荷 */
export interface MedicationDoseInput {
  itemId: string
  slot?: string
  skipped?: boolean
  note?: string
}

/** 归一化服药记录（缺少条目 id 返回 null） */
export function normalizeDose(
  input: (MedicationDoseInput & { id?: string; at?: string; date?: string }) | null | undefined,
): MedicationDose | null {
  if (!input) return null
  const itemId = typeof input.itemId === 'string' ? input.itemId.trim() : ''
  if (!itemId) return null
  const at = typeof input.at === 'string' && input.at ? input.at : new Date().toISOString()
  const date = isValidKey(input.date) ? input.date : getLocalDateKey(new Date(at))
  const slot = normalizeTimeSlot(input.slot)
  return {
    id:
      typeof input.id === 'string' && input.id
        ? input.id
        : `dose_${date}_${itemId}_${slot || 'x'}`,
    itemId,
    slot: slot || undefined,
    skipped: input.skipped === true,
    note: typeof input.note === 'string' && input.note.trim() ? input.note.trim() : undefined,
    date,
    at,
  }
}

/** 归一化服药记录列表（可按近 N 日窗口过滤），按时间倒序 */
export function dosesFromList(
  list: ReadonlyArray<MedicationDose> | null | undefined,
  windowDays = 0,
  today: string = getLocalDateKey(),
): MedicationDose[] {
  if (!Array.isArray(list)) return []
  const cutoff = windowDays > 0 ? addDays(today, -(Math.floor(windowDays) - 1)) : null
  const out: MedicationDose[] = []
  for (const raw of list) {
    const d = normalizeDose(raw)
    if (!d) continue
    if (cutoff && d.date < cutoff) continue
    out.push(d)
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** 条目在观察窗口内被安排服药的所有本地日键（按需 / 停用返回空） */
export function scheduledDatesInWindow(
  item: MedicationItem,
  windowDays: number,
  today: string = getLocalDateKey(),
): string[] {
  if (!item || !item.enabled || item.frequency === 'asNeeded') return []
  const days =
    Number.isFinite(windowDays) && windowDays > 0
      ? Math.floor(windowDays)
      : MEDICATION_ADHERENCE_WINDOW_DAYS
  const start = addDays(today, -(days - 1))
  const out: string[] = []
  for (let i = 0; i < days; i++) {
    const key = addDays(start, i)
    if (key < item.startDate) continue
    if (item.endDate && key > item.endDate) continue
    if (item.frequency === 'weekly') {
      const wd = parseLocalDay(key).getDay()
      if (!(item.weekdays ?? []).includes(wd)) continue
    }
    out.push(key)
  }
  return out
}

/** 条目在今日是否被安排 */
function isScheduledOn(item: MedicationItem, key: string): boolean {
  if (item.frequency === 'asNeeded') return false
  if (key < item.startDate) return false
  if (item.endDate && key > item.endDate) return false
  if (item.frequency === 'weekly') {
    return (item.weekdays ?? []).includes(parseLocalDay(key).getDay())
  }
  return true
}

/** 单条目依从统计 */
export interface MedicationAdherence {
  itemId: string
  name: string
  kind: MedicationKind
  /** 计划次数（按需为 0） */
  planned: number
  /** 已服次数 */
  taken: number
  /** 跳过次数 */
  skipped: number
  /** 记录完成度 0-100（无计划时为 null） */
  rate: number | null
}

/** 按条目统计近 N 日「计划 / 已服 / 跳过 / 完成度」 */
export function medicationAdherence(
  items: ReadonlyArray<MedicationItem> | null | undefined,
  doses: ReadonlyArray<MedicationDose> | null | undefined,
  windowDays = MEDICATION_ADHERENCE_WINDOW_DAYS,
  today: string = getLocalDateKey(),
): MedicationAdherence[] {
  const list = medicationsFromItems(items)
  const doseList = Array.isArray(doses)
    ? (doses.map(normalizeDose).filter(Boolean) as MedicationDose[])
    : []
  const cutoff = windowDays > 0 ? addDays(today, -(Math.floor(windowDays) - 1)) : null

  return list.map(item => {
    const dates = scheduledDatesInWindow(item, windowDays, today)
    const slots = item.times.length || 1
    const planned = item.frequency === 'asNeeded' ? 0 : dates.length * slots
    let taken = 0
    let skipped = 0
    for (const d of doseList) {
      if (d.itemId !== item.id) continue
      if (cutoff && d.date < cutoff) continue
      if (d.skipped) skipped++
      else taken++
    }
    const rate = planned > 0 ? Math.min(100, Math.round((taken / planned) * 100)) : null
    return { itemId: item.id, name: item.name, kind: item.kind, planned, taken, skipped, rate }
  })
}

/** 今日某个待办时点 */
export interface MedicationTodaySlot {
  itemId: string
  name: string
  kind: MedicationKind
  /** 计划时点 HH:MM（按需/无时点为空串） */
  slot: string
  taken: boolean
  skipped: boolean
  /** 时点是否已到 */
  due: boolean
}

/** 今日所有计划时点（含已服 / 已跳过） */
export function medicationTodaySlots(
  items: ReadonlyArray<MedicationItem> | null | undefined,
  doses: ReadonlyArray<MedicationDose> | null | undefined,
  today: string = getLocalDateKey(),
  now: Date = new Date(),
): MedicationTodaySlot[] {
  const list = medicationsFromItems(items).filter(i => i.enabled)
  const doseList = Array.isArray(doses)
    ? (doses.map(normalizeDose).filter(Boolean) as MedicationDose[])
    : []
  const nowHHMM = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  const out: MedicationTodaySlot[] = []
  for (const item of list) {
    if (!isScheduledOn(item, today)) continue
    const slots = item.times.length ? item.times : ['']
    for (const slot of slots) {
      const match = doseList.find(
        d => d.itemId === item.id && d.date === today && (d.slot ?? '') === slot,
      )
      out.push({
        itemId: item.id,
        name: item.name,
        kind: item.kind,
        slot,
        taken: !!match && !match.skipped,
        skipped: !!match && !!match.skipped,
        due: slot ? slot <= nowHHMM : true,
      })
    }
  }
  return out
}

/** 今日尚未记录（未服且未跳过）的时点 */
export function pendingMedicationSlots(
  items: ReadonlyArray<MedicationItem> | null | undefined,
  doses: ReadonlyArray<MedicationDose> | null | undefined,
  today: string = getLocalDateKey(),
  now: Date = new Date(),
): MedicationTodaySlot[] {
  return medicationTodaySlots(items, doses, today, now).filter(s => !s.taken && !s.skipped)
}

/** 逐日服药序列 */
export interface MedicationDay {
  date: string
  taken: number
  skipped: number
  hasData: boolean
}

/** 近 N 个本地日历日的服药 / 跳过条数 */
export function medicationDailySeries(
  doses: ReadonlyArray<MedicationDose> | null | undefined,
  windowDays = MEDICATION_SERIES_WINDOW_DAYS,
  today: string = getLocalDateKey(),
): MedicationDay[] {
  const days =
    Number.isFinite(windowDays) && windowDays > 0
      ? Math.floor(windowDays)
      : MEDICATION_SERIES_WINDOW_DAYS
  const takenBy = new Map<string, number>()
  const skippedBy = new Map<string, number>()
  if (Array.isArray(doses)) {
    for (const raw of doses) {
      const d = normalizeDose(raw)
      if (!d || !isValidKey(d.date)) continue
      if (d.skipped) skippedBy.set(d.date, (skippedBy.get(d.date) ?? 0) + 1)
      else takenBy.set(d.date, (takenBy.get(d.date) ?? 0) + 1)
    }
  }
  const out: MedicationDay[] = []
  for (let i = days - 1; i >= 0; i--) {
    const key = addDays(today, -i)
    const taken = takenBy.get(key) ?? 0
    const skipped = skippedBy.get(key) ?? 0
    out.push({ date: key, taken, skipped, hasData: taken + skipped > 0 })
  }
  return out
}

/** 副作用录入载荷（严重度缺省为 0） */
export interface SideEffectInput {
  name: string
  severity?: number
  itemId?: string
  note?: string
}

/** 归一化副作用记录（缺少名称返回 null） */
export function normalizeSideEffect(
  input: (SideEffectInput & { id?: string; at?: string; date?: string }) | null | undefined,
): SideEffectLog | null {
  if (!input) return null
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return null
  const at = typeof input.at === 'string' && input.at ? input.at : new Date().toISOString()
  const date = isValidKey(input.date) ? input.date : getLocalDateKey(new Date(at))
  return {
    id:
      typeof input.id === 'string' && input.id
        ? input.id
        : `se_${date}_${name}`,
    name,
    severity: clampSeverity(input.severity),
    itemId: typeof input.itemId === 'string' && input.itemId ? input.itemId : undefined,
    note: typeof input.note === 'string' && input.note.trim() ? input.note.trim() : undefined,
    date,
    at,
  }
}

/** 归一化副作用记录列表（可按近 N 日窗口过滤），按时间倒序 */
export function sideEffectsFromList(
  list: ReadonlyArray<SideEffectLog> | null | undefined,
  windowDays = 0,
  today: string = getLocalDateKey(),
): SideEffectLog[] {
  if (!Array.isArray(list)) return []
  const cutoff = windowDays > 0 ? addDays(today, -(Math.floor(windowDays) - 1)) : null
  const out: SideEffectLog[] = []
  for (const raw of list) {
    const r = normalizeSideEffect(raw)
    if (!r) continue
    if (cutoff && r.date < cutoff) continue
    out.push(r)
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** 单个副作用的统计 */
export interface SideEffectStat {
  name: string
  count: number
  avgSeverity: number
  maxSeverity: SymptomSeverity
  lastDate: string
}

/** 按副作用名聚合：频次 + 平均/最高严重度，按频次降序（同频按名称升序） */
export function sideEffectStats(
  records: ReadonlyArray<SideEffectLog> | null | undefined,
  windowDays = 0,
  today: string = getLocalDateKey(),
): SideEffectStat[] {
  if (!Array.isArray(records)) return []
  const cutoff = windowDays > 0 ? addDays(today, -(Math.floor(windowDays) - 1)) : null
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
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** 副作用按关联条目的分布 */
export interface SideEffectItemStat {
  itemId: string
  name: string
  count: number
  avgSeverity: number
}

/** 按关联用药条目聚合副作用（未关联归入「未关联」） */
export function sideEffectByMedication(
  records: ReadonlyArray<SideEffectLog> | null | undefined,
  items: ReadonlyArray<MedicationItem> | null | undefined,
): SideEffectItemStat[] {
  if (!Array.isArray(records) || records.length === 0) return []
  const nameById = new Map<string, string>()
  for (const it of medicationsFromItems(items)) nameById.set(it.id, it.name)

  const map = new Map<string, { count: number; sum: number }>()
  for (const r of records) {
    if (!r) continue
    const key = r.itemId && nameById.has(r.itemId) ? r.itemId : ''
    const cur = map.get(key)
    if (!cur) map.set(key, { count: 1, sum: clampSeverity(r.severity) })
    else {
      cur.count += 1
      cur.sum += clampSeverity(r.severity)
    }
  }
  return [...map.entries()]
    .map(([itemId, s]) => ({
      itemId,
      name: itemId ? nameById.get(itemId) ?? '未关联' : '未关联',
      count: s.count,
      avgSeverity: Math.round((s.sum / s.count) * 10) / 10,
    }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** 中性陈述：只描述记录完成度，不作评判 */
export function medicationAdherenceInsight(
  list: ReadonlyArray<MedicationAdherence> | null | undefined,
): string {
  if (!Array.isArray(list) || list.length === 0) {
    return '添加用药或补剂后，这里会出现近期的记录完成度。'
  }
  const rated = list.filter(a => a.rate !== null)
  if (rated.length === 0) return '暂无可统计的固定时点记录（按需条目不计完成度）。'
  const totalPlanned = rated.reduce((s, a) => s + a.planned, 0)
  const totalTaken = rated.reduce((s, a) => s + a.taken, 0)
  if (totalPlanned === 0) return '近期待办时点为 0，暂无可统计的记录。'
  const pct = Math.round((totalTaken / totalPlanned) * 100)
  return `近期共 ${totalPlanned} 个计划时点，已记录 ${totalTaken} 个（${pct}%）。`
}
