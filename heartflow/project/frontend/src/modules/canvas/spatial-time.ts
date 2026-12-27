// ============================================================
// 空间四维时间轴（院落 ↔ 3D 深房共用）
// ------------------------------------------------------------
// 规则只有一条：
//   offset < 0  → 已发生：只读真实记录（专注会话 / 阅读会话 / 心锚 / 手札）
//   offset = 0  → 今天：当前真实档案
//   offset > 0  → 尚未发生：基于最近 7 天真实记录的预判，没有记录就诚实说“暂不预判”
// 院落顶部的四维时间环与 reading-3d 的 #roomTime 共用 SPATIAL_DAY_OFFSET_KEY。
// ============================================================

import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { gardenSlotLabel } from '../garden/plant-growth'

export const SPATIAL_DAY_OFFSET_KEY = 'hf:spatial:day-offset'
export const SPATIAL_DAY_MIN = -7
export const SPATIAL_DAY_MAX = 7

export function clampSpatialDayOffset(value: number): number {
  const n = Number.isFinite(value) ? Math.round(value) : 0
  return Math.min(SPATIAL_DAY_MAX, Math.max(SPATIAL_DAY_MIN, n))
}

export function readSpatialDayOffset(): number {
  try {
    const raw = window.localStorage.getItem(SPATIAL_DAY_OFFSET_KEY)
    return clampSpatialDayOffset(Number(raw) || 0)
  } catch {
    return 0
  }
}

export function writeSpatialDayOffset(offset: number): number {
  const next = clampSpatialDayOffset(offset)
  try {
    // 顶层 localStorage 键：reading-3d.html 静态深房与 Vue 主壳直接共用同一游标
    // （不埋在 heartflow:storage 整库里，避免深房每次切换时间都要重写整库）
    window.localStorage.setItem(SPATIAL_DAY_OFFSET_KEY, String(next))
  } catch {
    // 存储不可用时仍允许本次视图切换
  }
  return next
}

export function spatialDateForOffset(offset: number, now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d
}

export function formatSpatialDayLabel(offset: number, now: Date = new Date()): string {
  const d = spatialDateForOffset(offset, now)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const tail = offset === 0 ? '今天' : offset < 0 ? '记录' : '预判'
  return `${mm}-${dd} ${tail}`
}

function toDateKey(value: unknown): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(d.getTime())) return ''
  return getLocalDateKey(d)
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

interface ISpatialDayAggregate {
  dateKey: string
  focusMinutes: number
  focusSessions: number
  napMinutes: number
  napSessions: number
  readingMinutes: number
  readingPages: number
  readingSessions: number
  anchorsDone: number
  journals: number
  restBreaks: number
  restMinutes: number
  restSleeps: number
  advisorMessages: number
  advisorWitnesses: number
  studyNotes: number
  totalRecords: number
}

export interface ISpatialForecast {
  basisDays: number
  hasBasis: boolean
  avgFocusMinutes: number
  avgNapMinutes: number
  avgReadingMinutes: number
  avgReadingPages: number
  avgJournals: number
  avgRestBreaks: number
  avgRestMinutes: number
  avgAdvisorMessages: number
  avgStudyNotes: number
  avgRecords: number
  forecastFocusMinutes: number
  forecastNapMinutes: number
  forecastReadingMinutes: number
  forecastReadingPages: number
  forecastJournals: number
  forecastRestBreaks: number
  forecastRestMinutes: number
  forecastAdvisorMessages: number
  forecastStudyNotes: number
  forecastRecords: number
}

export interface ISpatialDayFacts extends ISpatialDayAggregate {
  offset: number
  label: string
  isToday: boolean
  isPast: boolean
  isFuture: boolean
  gardenTodayMinutes: number
  plannedAnchors: number
  hasRecord: boolean
  forecast: ISpatialForecast
}

function readGardenTodayMinutes(dateKey: string): number {
  try {
    const raw = parseMaybeJson(storage.getKV<unknown>('ui:garden-plant-growth', {}))
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0
    let total = 0
    for (const slot of Object.values(raw as Record<string, unknown>)) {
      if (!slot || typeof slot !== 'object') continue
      const g = slot as Record<string, unknown>
      if (String(g.todayDate || '') !== dateKey) continue
      const minutes = Number(g.todayMinutes) || 0
      if (minutes > 0) total += minutes
    }
    return total
  } catch {
    return 0
  }
}

function buildAggregateMap(now: Date): {
  aggregates: Map<string, ISpatialDayAggregate>
  plannedAnchorsByDate: Map<string, number>
} {
  const aggregates = new Map<string, ISpatialDayAggregate>()
  const ensure = (dateKey: string): ISpatialDayAggregate => {
    let item = aggregates.get(dateKey)
    if (!item) {
      item = {
        dateKey,
        focusMinutes: 0,
        focusSessions: 0,
        napMinutes: 0,
        napSessions: 0,
        readingMinutes: 0,
        readingPages: 0,
        readingSessions: 0,
        anchorsDone: 0,
        journals: 0,
        restBreaks: 0,
        restMinutes: 0,
        restSleeps: 0,
        advisorMessages: 0,
        advisorWitnesses: 0,
        studyNotes: 0,
        totalRecords: 0,
      }
      aggregates.set(dateKey, item)
    }
    return item
  }

  // 1) 专注 / 小憩会话：顶层 schema.sessions，只有 completed 才算已发生
  try {
    const sessions = storage.getSessions()
    for (const s of sessions) {
      if (!s || s.status !== 'completed') continue
      const dateKey = toDateKey(s.completedAt || s.startedAt)
      if (!dateKey) continue
      const item = ensure(dateKey)
      const minutes = Math.max(0, Math.round((Number(s.elapsed) || Number(s.plannedDuration) || 0) / 60000))
      if (s.mode === 'nap') {
        if (minutes > 0) {
          item.napMinutes += minutes
          item.napSessions += 1
          item.totalRecords += 1
        }
      } else if (minutes > 0) {
        item.focusMinutes += minutes
        item.focusSessions += 1
        item.totalRecords += 1
      }
    }
  } catch {
    // ignore
  }

  // 2) 阅读会话：kvStore['hf:reading:sessions']（JSON 字符串）
  try {
    const raw = parseMaybeJson(storage.getKV<unknown>('hf:reading:sessions', '[]'))
    const list = Array.isArray(raw) ? raw : []
    for (const s of list) {
      if (!s || typeof s !== 'object') continue
      const item = s as Record<string, unknown>
      const dateKey = String(item.date || toDateKey(item.timestamp) || '')
      if (!dateKey || dateKey.length < 10) continue
      const key = dateKey.slice(0, 10)
      const minutes = Math.max(0, Math.round(Number(item.duration) || 0))
      const pages = Math.max(0, Math.round((Number(item.endPage) || 0) - (Number(item.startPage) || 0)))
      if (minutes <= 0 && pages <= 0) continue
      const agg = ensure(key)
      agg.readingMinutes += minutes
      agg.readingPages += pages
      agg.readingSessions += 1
      agg.totalRecords += 1
    }
  } catch {
    // ignore
  }

  // 3) 手札：兼容裸键与 hf: 前缀，按 id 去重
  try {
    const seen = new Set<string>()
    const combined: Array<Record<string, unknown>> = []
    for (const key of ['anchor_journals', 'hf:anchor_journals']) {
      // 注意：默认值不能传 [] —— getKV 的数组类型守卫会把已落盘的 JSON 字符串误判为脏数据并回退空数组
      const raw = parseMaybeJson(storage.getKV<unknown>(key, null))
      if (!Array.isArray(raw)) continue
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue
        const row = item as Record<string, unknown>
        const id = String(row.id || '')
        if (id) {
          if (seen.has(id)) continue
          seen.add(id)
        }
        combined.push(row)
      }
    }
    for (const row of combined) {
      const dateKey = toDateKey(row.createdAt)
      if (!dateKey) continue
      const agg = ensure(dateKey)
      agg.journals += 1
      agg.totalRecords += 1
    }
  } catch {
    // ignore
  }

  // 4) 心锚：完成算记录；目标日期算“已排计划”（不是预判）
  const plannedAnchorsByDate = new Map<string, number>()
  try {
    const anchors = storage.getAnchors()
    for (const a of anchors) {
      if (!a) continue
      if (a.done && a.doneAt) {
        const dateKey = toDateKey(a.doneAt)
        if (dateKey) {
          const agg = ensure(dateKey)
          agg.anchorsDone += 1
          agg.totalRecords += 1
        }
      }
      if (a.targetDate) {
        const target = String(a.targetDate).slice(0, 10)
        const todayKey = getLocalDateKey(now)
        if (target >= todayKey && !a.done) {
          plannedAnchorsByDate.set(target, (plannedAnchorsByDate.get(target) || 0) + 1)
        }
      }
    }
  } catch {
    // ignore
  }

  // 5) 息壤：休憩记录（数组）+ 睡眠记录（JSON 字符串）；只计真实落盘条目
  try {
    const rawBreaks = parseMaybeJson(storage.getKV<unknown>('rest:break_records', null))
    if (Array.isArray(rawBreaks)) {
      for (const entry of rawBreaks) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = String(row.date || toDateKey(row.createdAt) || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue
        const minutes = Math.max(0, Math.round(Number(row.duration) || 0))
        const agg = ensure(dateKey)
        agg.restBreaks += 1
        agg.restMinutes += minutes
        agg.totalRecords += 1
      }
    }
    const rawSleeps = parseMaybeJson(storage.getKV<unknown>('hf:rest:sleep_records', null))
    if (Array.isArray(rawSleeps)) {
      for (const entry of rawSleeps) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = String(row.date || toDateKey(row.wakeTime || row.bedtime) || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue
        const agg = ensure(dateKey)
        agg.restSleeps += 1
        agg.totalRecords += 1
      }
    }
  } catch {
    // ignore
  }

  // 6) 幕僚阁：对白（schema.advisorMessages）+ 见证（kv['hf:advisor:witnesses']）
  try {
    const messages = storage.getAdvisorMessages()
    if (Array.isArray(messages)) {
      for (const entry of messages) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as unknown as Record<string, unknown>
        const dateKey = toDateKey(row.at)
        if (!dateKey) continue
        const agg = ensure(dateKey)
        agg.advisorMessages += 1
        agg.totalRecords += 1
      }
    }
    const rawWitnesses = parseMaybeJson(storage.getKV<unknown>('hf:advisor:witnesses', null))
    if (Array.isArray(rawWitnesses)) {
      for (const entry of rawWitnesses) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = toDateKey(row.timestamp)
        if (!dateKey) continue
        const agg = ensure(dateKey)
        agg.advisorWitnesses += 1
        agg.totalRecords += 1
      }
    }
  } catch {
    // ignore
  }

  // 7) 思绪书房：非归档笔记，新建或更新当天各计 1 条（同一天同一篇只计一次）
  try {
    const notes = storage.getNotes()
    if (Array.isArray(notes)) {
      for (const entry of notes) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as unknown as Record<string, unknown>
        if (row.archived === true) continue
        const createdKey = toDateKey(row.createdAt)
        const updatedKey = toDateKey(row.updatedAt)
        const keys = new Set<string>()
        if (createdKey) keys.add(createdKey)
        if (updatedKey) keys.add(updatedKey)
        for (const key of keys) {
          const agg = ensure(key)
          agg.studyNotes += 1
          agg.totalRecords += 1
        }
      }
    }
  } catch {
    // ignore
  }

  return { aggregates, plannedAnchorsByDate }
}

function emptyAggregate(dateKey: string): ISpatialDayAggregate {
  return {
    dateKey,
    focusMinutes: 0,
    focusSessions: 0,
    napMinutes: 0,
    napSessions: 0,
    readingMinutes: 0,
    readingPages: 0,
    readingSessions: 0,
    anchorsDone: 0,
    journals: 0,
    restBreaks: 0,
    restMinutes: 0,
    restSleeps: 0,
    advisorMessages: 0,
    advisorWitnesses: 0,
    studyNotes: 0,
    totalRecords: 0,
  }
}

/** 读取某一天的“记录（过去/今天）”或“预判（未来）”事实。 */
export function loadSpatialDayFacts(offset: number, now: Date = new Date()): ISpatialDayFacts {
  const clamped = clampSpatialDayOffset(offset)
  const dateKey = getLocalDateKey(spatialDateForOffset(clamped, now))
  const { aggregates, plannedAnchorsByDate } = buildAggregateMap(now)

  const todayKey = getLocalDateKey(now)
  const windowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  windowStart.setDate(windowStart.getDate() - 6)

  let sumFocus = 0
  let sumNap = 0
  let sumReadingMin = 0
  let sumReadingPages = 0
  let sumJournals = 0
  let sumRestBreaks = 0
  let sumRestMinutes = 0
  let sumAdvisorMessages = 0
  let sumStudyNotes = 0
  let sumRecords = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(windowStart)
    d.setDate(d.getDate() + i)
    const key = getLocalDateKey(d)
    const agg = aggregates.get(key)
    if (!agg) continue
    sumFocus += agg.focusMinutes
    sumNap += agg.napMinutes
    sumReadingMin += agg.readingMinutes
    sumReadingPages += agg.readingPages
    sumJournals += agg.journals
    sumRestBreaks += agg.restBreaks
    sumRestMinutes += agg.restMinutes
    sumAdvisorMessages += agg.advisorMessages
    sumStudyNotes += agg.studyNotes
    sumRecords += agg.totalRecords
  }
  const hasBasis = sumFocus > 0 || sumNap > 0 || sumReadingMin > 0 || sumReadingPages > 0 || sumRecords > 0
  const forecast: ISpatialForecast = {
    basisDays: 7,
    hasBasis,
    avgFocusMinutes: sumFocus / 7,
    avgNapMinutes: sumNap / 7,
    avgReadingMinutes: sumReadingMin / 7,
    avgReadingPages: sumReadingPages / 7,
    avgJournals: sumJournals / 7,
    avgRestBreaks: sumRestBreaks / 7,
    avgRestMinutes: sumRestMinutes / 7,
    avgAdvisorMessages: sumAdvisorMessages / 7,
    avgStudyNotes: sumStudyNotes / 7,
    avgRecords: sumRecords / 7,
    forecastFocusMinutes: clamped > 0 && hasBasis ? Math.round((sumFocus / 7) * clamped) : 0,
    forecastNapMinutes: clamped > 0 && hasBasis ? Math.round((sumNap / 7) * clamped) : 0,
    forecastReadingMinutes: clamped > 0 && hasBasis ? Math.round((sumReadingMin / 7) * clamped) : 0,
    forecastReadingPages: clamped > 0 && hasBasis ? Math.round((sumReadingPages / 7) * clamped) : 0,
    forecastJournals: clamped > 0 && hasBasis ? Math.round((sumJournals / 7) * clamped) : 0,
    forecastRestBreaks: clamped > 0 && hasBasis && sumRestBreaks > 0 ? Math.round((sumRestBreaks / 7) * clamped) : 0,
    forecastRestMinutes: clamped > 0 && hasBasis && sumRestMinutes > 0 ? Math.round((sumRestMinutes / 7) * clamped) : 0,
    forecastAdvisorMessages: clamped > 0 && hasBasis && sumAdvisorMessages > 0 ? Math.round((sumAdvisorMessages / 7) * clamped) : 0,
    forecastStudyNotes: clamped > 0 && hasBasis && sumStudyNotes > 0 ? Math.round((sumStudyNotes / 7) * clamped) : 0,
    forecastRecords: clamped > 0 && hasBasis ? Math.round((sumRecords / 7) * clamped) : 0,
  }

  const base = aggregates.get(dateKey) || emptyAggregate(dateKey)
  const isToday = clamped === 0
  const gardenTodayMinutes = isToday ? readGardenTodayMinutes(todayKey) : 0
  const hasRecord =
    base.totalRecords > 0 ||
    base.focusMinutes > 0 ||
    base.napMinutes > 0 ||
    base.readingMinutes > 0 ||
    base.readingPages > 0 ||
    base.journals > 0 ||
    base.restBreaks > 0 ||
    base.restSleeps > 0 ||
    base.advisorMessages > 0 ||
    base.advisorWitnesses > 0 ||
    base.studyNotes > 0 ||
    gardenTodayMinutes > 0

  return {
    ...base,
    offset: clamped,
    label: formatSpatialDayLabel(clamped, now),
    isToday,
    isPast: clamped < 0,
    isFuture: clamped > 0,
    gardenTodayMinutes,
    plannedAnchors: plannedAnchorsByDate.get(dateKey) || 0,
    hasRecord,
    forecast,
  }
}

/**
 * 冷启动/重新进入时的游标兜底：上次停在「未来」但近 7 天没有任何可外推记录时，
 * 不能让用户一打开就落在空预判页，默默回到「今天」并把游标写回 0。
 * 有记录依据的未来视图、以及过去/今天视图保持不变。
 */
export function resolveBootSpatialDayOffset(now: Date = new Date()): number {
  const saved = readSpatialDayOffset()
  if (saved > 0) {
    const facts = loadSpatialDayFacts(saved, now)
    if (!facts.forecast.hasBasis) {
      writeSpatialDayOffset(0)
      return 0
    }
  }
  return saved
}

/** 院落顶部时间条的摘要句（过去/今天只报记录；未来只报预判或诚实留白）。 */
export function buildSpatialTimeSummary(facts: ISpatialDayFacts): string {
  if (facts.isFuture) {
    if (!facts.forecast.hasBasis) return '近 7 天没有足够记录，暂不预判'
    const parts: string[] = []
    if (facts.forecast.forecastFocusMinutes > 0) parts.push(`专注 +${facts.forecast.forecastFocusMinutes} 分`)
    if (facts.forecast.forecastReadingPages > 0 || facts.forecast.forecastReadingMinutes > 0) {
      const pageText = facts.forecast.forecastReadingPages > 0 ? ` +${facts.forecast.forecastReadingPages} 页` : ''
      const minText = facts.forecast.forecastReadingMinutes > 0 ? ` / ${facts.forecast.forecastReadingMinutes} 分` : ''
      parts.push(`阅读${pageText}${minText}`)
    }
    if (facts.forecast.forecastJournals > 0) parts.push(`手札 +${facts.forecast.forecastJournals} 篇`)
    if (facts.forecast.forecastRestMinutes > 0) parts.push(`休憩 +${facts.forecast.forecastRestMinutes} 分`)
    else if (facts.forecast.forecastRestBreaks > 0) parts.push(`休憩 +${facts.forecast.forecastRestBreaks} 次`)
    if (facts.forecast.forecastAdvisorMessages > 0) parts.push(`幕僚对白 +${facts.forecast.forecastAdvisorMessages} 条`)
    if (facts.forecast.forecastStudyNotes > 0) parts.push(`思绪 +${facts.forecast.forecastStudyNotes} 篇`)
    if (facts.plannedAnchors > 0) parts.push(`已排心锚 ${facts.plannedAnchors} 项`)
    return parts.length
      ? `按近 7 天记录预判：${parts.join(' · ')}`
      : '近 7 天记录里没有可外推的量，暂不预判'
  }
  if (!facts.hasRecord) return '这一天没有留下记录'
  const parts: string[] = []
  if (facts.focusMinutes > 0) parts.push(`专注 ${facts.focusMinutes} 分`)
  if (facts.readingMinutes > 0 || facts.readingPages > 0) {
    parts.push(`阅读 ${facts.readingMinutes} 分 / ${facts.readingPages} 页`)
  }
  if (facts.anchorsDone > 0) parts.push(`心锚 ${facts.anchorsDone} 项`)
  if (facts.journals > 0) parts.push(`手札 ${facts.journals} 篇`)
  if (facts.napMinutes > 0) parts.push(`小憩 ${facts.napMinutes} 分`)
  if (facts.restBreaks > 0 || facts.restMinutes > 0) parts.push(`休憩 ${facts.restBreaks} 次 / ${facts.restMinutes} 分`)
  if (facts.restSleeps > 0) parts.push(`睡眠 ${facts.restSleeps} 条`)
  if (facts.advisorMessages > 0) parts.push(`幕僚对白 ${facts.advisorMessages} 条`)
  if (facts.advisorWitnesses > 0) parts.push(`见证 ${facts.advisorWitnesses} 条`)
  if (facts.studyNotes > 0) parts.push(`思绪 ${facts.studyNotes} 篇`)
  if (facts.isToday && facts.gardenTodayMinutes > 0 && facts.focusMinutes === 0) {
    parts.unshift(`心流花园 ${facts.gardenTodayMinutes} 分`)
  }
  return parts.join(' · ') || '这一天没有留下记录'
}

export type TSpatialLedgerKind = 'focus' | 'nap' | 'reading' | 'journal' | 'anchor' | 'garden' | 'rest' | 'advisor' | 'study'
export type TSpatialRoomId = 'reading' | 'garden' | 'anchor' | 'study' | 'rest' | 'advisor'

/** 六间 4D 房的中文名：院落账本 / 跨房跳转共用的唯一口径 */
export const SPATIAL_ROOM_NAMES: Record<TSpatialRoomId, string> = {
  reading: '阅览殿',
  garden: '情绪花房',
  anchor: '逐日心锚',
  study: '思绪书房',
  rest: '息壤',
  advisor: '幕僚阁',
}

/** 每条真实记录属于哪间房：点账本条目即可直达发生这件事的房间（“记录即门”） */
export const SPATIAL_LEDGER_ROOM_BY_KIND: Record<TSpatialLedgerKind, TSpatialRoomId> = {
  focus: 'garden',
  nap: 'garden',
  garden: 'garden',
  reading: 'reading',
  journal: 'anchor',
  anchor: 'anchor',
  rest: 'rest',
  advisor: 'advisor',
  study: 'study',
}

export interface ISpatialLedgerItem {
  id: string
  dateKey: string
  time: string
  kind: TSpatialLedgerKind
  label: string
  title: string
  detail: string
  /** 发生这条记录的 4D 房间；旧数据缺省时按 kind 在 loadSpatialDayLedger 补齐 */
  roomId: TSpatialRoomId
}

export interface ISpatialBasisDay {
  dateKey: string
  label: string
  focusMinutes: number
  readingMinutes: number
  readingPages: number
  napMinutes: number
  journals: number
  restBreaks: number
  restMinutes: number
  advisorMessages: number
  advisorWitnesses: number
  studyNotes: number
  records: number
}

export interface ISpatialPlannedItem {
  id: string
  text: string
}

export interface ISpatialRecentDay {
  offset: number
  dateKey: string
  label: string
  count: number
  roomCount: number
  rooms: TSpatialRoomId[]
}

export interface ISpatialDayLedger {
  facts: ISpatialDayFacts
  items: ISpatialLedgerItem[]
  plannedItems: ISpatialPlannedItem[]
  basisDays: ISpatialBasisDay[]
  basisActiveDays: number
  formulas: string[]
  /** 近 7 天（今天及过去 6 天）真实记录摘要，与预判窗口同一口径；只统计已发生记录 */
  recentDays: ISpatialRecentDay[]
}

const JOURNAL_TYPE_LABELS: Record<string, string> = {
  diary: '日记',
  review: '复盘',
  insight: '感悟',
  gratitude: '感恩',
  reflection: '反思',
}

const LEDGER_KIND_ORDER: Record<TSpatialLedgerKind, number> = {
  focus: 0,
  nap: 1,
  reading: 2,
  journal: 3,
  anchor: 4,
  garden: 5,
  rest: 6,
  advisor: 7,
  study: 8,
}

function formatClock(value: unknown): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function readReadingBookTitles(): Map<string, string> {
  const titles = new Map<string, string>()
  try {
    const raw = parseMaybeJson(storage.getKV<unknown>('hf:reading:books', null))
    if (!Array.isArray(raw)) return titles
    for (const book of raw) {
      if (!book || typeof book !== 'object') continue
      const row = book as Record<string, unknown>
      const id = String(row.id || '')
      if (id) titles.set(id, String(row.title || '未命名书'))
    }
  } catch {
    // ignore
  }
  return titles
}

function buildSpatialLedgerRaw(now: Date): {
  itemsByDate: Map<string, ISpatialLedgerItem[]>
  plannedByDate: Map<string, ISpatialPlannedItem[]>
} {
  const itemsByDate = new Map<string, ISpatialLedgerItem[]>()
  const plannedByDate = new Map<string, ISpatialPlannedItem[]>()
  const pushItem = (item: Omit<ISpatialLedgerItem, 'roomId'> & { roomId?: TSpatialRoomId }) => {
    // 发生房缺省时按 kind 补齐，与 loadSpatialDayLedger.withRoomId 口径一致
    const full: ISpatialLedgerItem = {
      ...item,
      roomId: item.roomId || SPATIAL_LEDGER_ROOM_BY_KIND[item.kind] || ('reading' as TSpatialRoomId),
    }
    const list = itemsByDate.get(full.dateKey) || []
    list.push(full)
    itemsByDate.set(full.dateKey, list)
  }

  // 1) 专注 / 小憩：只有 completed 才算已发生
  try {
    for (const s of storage.getSessions()) {
      if (!s || s.status !== 'completed') continue
      const stamp = s.completedAt || s.startedAt
      const dateKey = toDateKey(stamp)
      if (!dateKey) continue
      const minutes = Math.max(0, Math.round((Number(s.elapsed) || Number(s.plannedDuration) || 0) / 60000))
      if (minutes <= 0) continue
      const isNap = s.mode === 'nap'
      const tags = Array.isArray(s.tags) ? s.tags.map(tag => String(tag || '').trim()).filter(Boolean) : []
      const remark = typeof s.note === 'string' ? s.note.trim() : ''
      const modeDetail = s.mode === 'pomodoro'
        ? '番茄钟'
        : s.mode === 'countdown'
          ? '倒计时'
          : s.mode === 'countup'
            ? '正计时'
            : s.mode === 'free'
              ? '自由计时'
              : isNap ? '主动小憩' : '专注计时'
      pushItem({
        id: `session:${s.id || `${dateKey}:${stamp || ''}:${minutes}`}`,
        dateKey,
        time: formatClock(stamp),
        kind: isNap ? 'nap' : 'focus',
        label: isNap ? '小憩' : '专注',
        title: isNap ? `小憩 ${minutes} 分钟` : `专注 ${minutes} 分钟`,
        detail: remark || (tags.length ? `${modeDetail} · ${tags.slice(0, 3).join(' / ')}` : modeDetail),
      })
    }
  } catch {
    // ignore
  }

  // 2) 阅读会话：只列真实落盘记录，不补造
  try {
    const bookTitles = readReadingBookTitles()
    const raw = parseMaybeJson(storage.getKV<unknown>('hf:reading:sessions', null))
    const list = Array.isArray(raw) ? raw : []
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue
      const row = entry as Record<string, unknown>
      const dateKey = String(row.date || toDateKey(row.timestamp) || '').slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue
      const startPage = Math.max(0, Math.round(Number(row.startPage) || 0))
      const endPage = Math.max(0, Math.round(Number(row.endPage) || 0))
      const minutes = Math.max(0, Math.round(Number(row.duration) || 0))
      const pages = Math.max(0, endPage - startPage)
      if (minutes <= 0 && pages <= 0) continue
      const bookTitle = bookTitles.get(String(row.bookId || '')) || ''
      const bits: string[] = []
      if (startPage > 0 || endPage > 0) bits.push(`第 ${startPage} → ${endPage} 页`)
      if (pages > 0) bits.push(`+${pages} 页`)
      if (minutes > 0) bits.push(`${minutes} 分钟`)
      pushItem({
        id: `reading:${String(row.id || `${dateKey}:${startPage}:${endPage}:${minutes}`)}`,
        dateKey,
        time: formatClock(row.timestamp),
        kind: 'reading',
        label: '阅读',
        title: bookTitle ? `《${bookTitle}》` : '阅读记录',
        detail: bits.join(' · '),
      })
    }
  } catch {
    // ignore
  }

  // 3) 手札：与聚合口径一致，兼容裸键与 hf: 前缀并按 id 去重
  try {
    const seen = new Set<string>()
    const combined: Array<Record<string, unknown>> = []
    for (const key of ['anchor_journals', 'hf:anchor_journals']) {
      const raw = parseMaybeJson(storage.getKV<unknown>(key, null))
      if (!Array.isArray(raw)) continue
      for (const entry of raw) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const id = String(row.id || '')
        if (id) {
          if (seen.has(id)) continue
          seen.add(id)
        }
        combined.push(row)
      }
    }
    for (const row of combined) {
      const dateKey = toDateKey(row.createdAt)
      if (!dateKey) continue
      const typeLabel = JOURNAL_TYPE_LABELS[String(row.type || '')] || '手札'
      const content = String(row.content || '').replace(/\s+/g, ' ').trim()
      const preview = content.length > 36 ? `${content.slice(0, 36)}…` : content
      pushItem({
        id: `journal:${String(row.id || `${dateKey}:${String(row.title || '')}`)}`,
        dateKey,
        time: formatClock(row.createdAt),
        kind: 'journal',
        label: '手札',
        title: String(row.title || '未命名手札'),
        detail: preview ? `${typeLabel} · ${preview}` : typeLabel,
      })
    }
  } catch {
    // ignore
  }

  // 4) 心锚：完成是真实记录；未完成且有目标日期的是“已排计划”，不算预判
  try {
    const todayKey = getLocalDateKey(now)
    for (const a of storage.getAnchors()) {
      if (!a) continue
      if (a.done && a.doneAt) {
        const dateKey = toDateKey(a.doneAt)
        if (dateKey) {
          pushItem({
            id: `anchor-done:${a.id || dateKey}`,
            dateKey,
            time: formatClock(a.doneAt),
            kind: 'anchor',
            label: '心锚',
            title: '完成心锚',
            detail: String(a.text || '未命名心锚'),
          })
        }
      }
      if (a.targetDate && !a.done) {
        const targetKey = String(a.targetDate).slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(targetKey) && targetKey >= todayKey) {
          const list = plannedByDate.get(targetKey) || []
          list.push({ id: String(a.id || `${targetKey}:${list.length}`), text: String(a.text || '未命名心锚') })
          plannedByDate.set(targetKey, list)
        }
      }
    }
  } catch {
    // ignore
  }

  // 5) 心流花园：只补今天（历史无逐日快照时已在聚合里回退到专注会话，不伪造花园历史）
  try {
    const todayKey = getLocalDateKey(now)
    const raw = parseMaybeJson(storage.getKV<unknown>('ui:garden-plant-growth', null))
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [slotId, value] of Object.entries(raw as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue
        const g = value as Record<string, unknown>
        if (String(g.todayDate || '') !== todayKey) continue
        const minutes = Math.max(0, Math.round(Number(g.todayMinutes) || 0))
        if (minutes <= 0) continue
        const cycle = Math.max(0, Math.round(Number(g.cycleMinutes) || 0))
        pushItem({
          id: `garden:${todayKey}:${slotId}`,
          dateKey: todayKey,
          time: formatClock(g.lastFocusAt),
          kind: 'garden',
          label: '花园',
          title: `心流花园 · ${gardenSlotLabel(slotId)}`,
          detail: `今日已照料 ${minutes} 分 · 本轮 ${cycle}/75 分`,
        })
      }
    }
  } catch {
    // ignore
  }

  // 6) 息壤：休憩记录 + 睡眠记录（只列真实落盘条目）
  try {
    const rawBreaks = parseMaybeJson(storage.getKV<unknown>('rest:break_records', null))
    if (Array.isArray(rawBreaks)) {
      for (const entry of rawBreaks) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = String(row.date || toDateKey(row.createdAt) || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue
        const minutes = Math.max(0, Math.round(Number(row.duration) || 0))
        const mood = Math.max(0, Math.round(Number(row.mood) || 0))
        const note = typeof row.note === 'string' ? row.note.trim() : ''
        pushItem({
          id: `rest:${String(row.id || `${dateKey}:${String(row.createdAt || '')}`)}`,
          dateKey,
          time: formatClock(row.createdAt || row.timestamp),
          kind: 'rest',
          label: '休憩',
          title: `休憩 ${minutes} 分钟`,
          detail: note || (mood > 0 ? `心情 ${mood}/5` : '真实休憩记录'),
        })
      }
    }
    const rawSleeps = parseMaybeJson(storage.getKV<unknown>('hf:rest:sleep_records', null))
    if (Array.isArray(rawSleeps)) {
      for (const entry of rawSleeps) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = String(row.date || toDateKey(row.wakeTime || row.bedtime) || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue
        const minutes = Math.max(0, Math.round(Number(row.duration) || 0))
        const quality = Math.max(0, Math.round(Number(row.quality) || 0))
        pushItem({
          id: `sleep:${String(row.id || `${dateKey}:${String(row.wakeTime || row.bedtime || '')}`)}`,
          dateKey,
          time: formatClock(row.wakeTime || row.bedtime),
          kind: 'rest',
          label: '睡眠',
          title: `睡眠 ${minutes} 分钟`,
          detail: quality > 0 ? `质量 ${quality}/5` : '真实睡眠记录',
        })
      }
    }
  } catch {
    // ignore
  }

  // 7) 幕僚阁：对白 + 见证
  try {
    const messages = storage.getAdvisorMessages()
    if (Array.isArray(messages)) {
      for (const entry of messages) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as unknown as Record<string, unknown>
        const dateKey = toDateKey(row.at)
        if (!dateKey) continue
        const text = String(row.text || '').replace(/\s+/g, ' ').trim()
        const preview = text.length > 36 ? `${text.slice(0, 36)}…` : text
        pushItem({
          id: `advisor-msg:${String(row.id || `${dateKey}:${String(row.at || '')}`)}`,
          dateKey,
          time: formatClock(row.at),
          kind: 'advisor',
          label: '幕僚对白',
          title: '幕僚对白',
          detail: preview || '真实对白记录',
        })
      }
    }
    const rawWitnesses = parseMaybeJson(storage.getKV<unknown>('hf:advisor:witnesses', null))
    if (Array.isArray(rawWitnesses)) {
      for (const entry of rawWitnesses) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as Record<string, unknown>
        const dateKey = toDateKey(row.timestamp)
        if (!dateKey) continue
        pushItem({
          id: `advisor-wit:${String(row.id || `${dateKey}:${String(row.timestamp || '')}`)}`,
          dateKey,
          time: formatClock(row.timestamp),
          kind: 'advisor',
          label: '见证',
          title: String(row.title || '幕僚见证'),
          detail: String(row.eventType || '真实见证记录'),
        })
      }
    }
  } catch {
    // ignore
  }

  // 8) 思绪书房：非归档笔记的新建/更新（同一天同一篇只列一条）
  try {
    const notes = storage.getNotes()
    if (Array.isArray(notes)) {
      for (const entry of notes) {
        if (!entry || typeof entry !== 'object') continue
        const row = entry as unknown as Record<string, unknown>
        if (row.archived === true) continue
        const createdKey = toDateKey(row.createdAt)
        const updatedKey = toDateKey(row.updatedAt)
        const title = String(row.title || '未命名笔记')
        const content = String(row.content || '').replace(/\s+/g, ' ').trim()
        const preview = content.length > 36 ? `${content.slice(0, 36)}…` : content
        const dateKey = createdKey || updatedKey
        if (!dateKey) continue
        const isNew = createdKey === dateKey
        pushItem({
          id: `study:${String(row.id || `${dateKey}:${title}`)}:${dateKey}`,
          dateKey,
          time: formatClock(isNew ? row.createdAt : row.updatedAt),
          kind: 'study',
          label: '思绪',
          title: isNew ? `新建《${title}》` : `更新《${title}》`,
          detail: preview || (isNew ? '新建笔记' : '更新笔记'),
        })
      }
    }
  } catch {
    // ignore
  }

  for (const list of itemsByDate.values()) {
    list.sort((a, b) => {
      const ta = a.time || '99:99'
      const tb = b.time || '99:99'
      if (ta !== tb) return ta < tb ? -1 : 1
      const ka = LEDGER_KIND_ORDER[a.kind] ?? 9
      const kb = LEDGER_KIND_ORDER[b.kind] ?? 9
      return ka - kb
    })
  }

  return { itemsByDate, plannedByDate }
}

/**
 * 时间账本：给“这一天”一份可逐条核对的明细。
 * 过去/今天列出真实记录条目；未来列出近 7 天依据、逐日数值与预判公式。
 */
export function loadSpatialDayLedger(offset: number, now: Date = new Date()): ISpatialDayLedger {
  const facts = loadSpatialDayFacts(offset, now)
  const dateKey = getLocalDateKey(spatialDateForOffset(facts.offset, now))
  const { itemsByDate, plannedByDate } = buildSpatialLedgerRaw(now)
  const withRoomId = (item: ISpatialLedgerItem): ISpatialLedgerItem => ({
    ...item,
    roomId: item.roomId || SPATIAL_LEDGER_ROOM_BY_KIND[item.kind] || ('reading' as TSpatialRoomId),
  })
  const items = (itemsByDate.get(dateKey) || []).map(withRoomId)
  const plannedItems = plannedByDate.get(dateKey) || []
  const recentDays: ISpatialRecentDay[] = []

  const basisDays: ISpatialBasisDay[] = []
  let basisActiveDays = 0
  let sumFocus = 0
  let sumNap = 0
  let sumReadingMin = 0
  let sumReadingPages = 0
  let sumJournals = 0
  let sumRestBreaks = 0
  let sumRestMinutes = 0
  let sumAdvisorMessages = 0
  let sumStudyNotes = 0
  let sumRecords = 0
  // 一次聚合遍历就够：不在账本里重复读 7 次全库
  const { aggregates } = buildAggregateMap(now)
  const windowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  windowStart.setDate(windowStart.getDate() - 6)
  for (let i = 0; i < 7; i++) {
    const d = new Date(windowStart)
    d.setDate(d.getDate() + i)
    const key = getLocalDateKey(d)
    const day = aggregates.get(key) || emptyAggregate(key)
    const records = day.totalRecords
    if (records > 0) basisActiveDays += 1
    sumFocus += day.focusMinutes
    sumNap += day.napMinutes
    sumReadingMin += day.readingMinutes
    sumReadingPages += day.readingPages
    sumJournals += day.journals
    sumRestBreaks += day.restBreaks
    sumRestMinutes += day.restMinutes
    sumAdvisorMessages += day.advisorMessages
    sumStudyNotes += day.studyNotes
    sumRecords += records
    const dayItems = (itemsByDate.get(key) || []).map(withRoomId)
    const rooms: TSpatialRoomId[] = []
    for (const item of dayItems) {
      if (item.roomId && !rooms.includes(item.roomId)) rooms.push(item.roomId)
    }
    recentDays.push({
      offset: i - 6,
      dateKey: key,
      label: key.slice(5),
      count: dayItems.length,
      roomCount: rooms.length,
      rooms,
    })
    basisDays.push({
      dateKey: key,
      label: key.slice(5),
      focusMinutes: day.focusMinutes,
      readingMinutes: day.readingMinutes,
      readingPages: day.readingPages,
      napMinutes: day.napMinutes,
      journals: day.journals,
      restBreaks: day.restBreaks,
      restMinutes: day.restMinutes,
      advisorMessages: day.advisorMessages,
      advisorWitnesses: day.advisorWitnesses,
      studyNotes: day.studyNotes,
      records,
    })
  }

  const formulas: string[] = []
  if (facts.isFuture) {
    if (!facts.forecast.hasBasis) {
      formulas.push('近 7 天没有可外推的真实记录（分母固定按 7 天计），因此不预测任何增量。')
    } else {
      const d = facts.offset
      if (facts.forecast.forecastFocusMinutes > 0) {
        formulas.push(`专注：近 7 天合计 ${sumFocus} 分 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastFocusMinutes} 分`)
      }
      if (facts.forecast.forecastReadingPages > 0) {
        formulas.push(`阅读页数：近 7 天合计 ${sumReadingPages} 页 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastReadingPages} 页`)
      }
      if (facts.forecast.forecastReadingMinutes > 0) {
        formulas.push(`阅读时长：近 7 天合计 ${sumReadingMin} 分 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastReadingMinutes} 分`)
      }
      if (facts.forecast.forecastNapMinutes > 0) {
        formulas.push(`小憩：近 7 天合计 ${sumNap} 分 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastNapMinutes} 分`)
      }
      if (facts.forecast.forecastJournals > 0) {
        formulas.push(`手札：近 7 天合计 ${sumJournals} 篇 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastJournals} 篇`)
      }
      if (facts.forecast.forecastRestMinutes > 0) {
        formulas.push(`休憩时长：近 7 天合计 ${sumRestMinutes} 分 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastRestMinutes} 分`)
      }
      if (facts.forecast.forecastRestBreaks > 0) {
        formulas.push(`休憩次数：近 7 天合计 ${sumRestBreaks} 次 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastRestBreaks} 次`)
      }
      if (facts.forecast.forecastAdvisorMessages > 0) {
        formulas.push(`幕僚对白：近 7 天合计 ${sumAdvisorMessages} 条 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastAdvisorMessages} 条`)
      }
      if (facts.forecast.forecastStudyNotes > 0) {
        formulas.push(`思绪笔记：近 7 天合计 ${sumStudyNotes} 篇 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastStudyNotes} 篇`)
      }
      if (facts.forecast.forecastRecords > 0) {
        formulas.push(`总记录：近 7 天合计 ${sumRecords} 条 ÷ 7 × ${d} 天 ≈ +${facts.forecast.forecastRecords} 条`)
      }
    }
  }

  return { facts, items, plannedItems, basisDays, basisActiveDays, formulas, recentDays }
}

/** 当日真实足迹的一段：按账本时间顺序，相邻同房合并；仅来自真实记录，不含预判 */
export interface ISpatialDayTrailStop {
  id: string
  time: string
  endTime: string
  roomId: TSpatialRoomId
  label: string
  count: number
}

export function buildSpatialDayTrail(items: ISpatialLedgerItem[]): ISpatialDayTrailStop[] {
  const stops: ISpatialDayTrailStop[] = []
  for (const item of items || []) {
    if (!item || !item.roomId) continue
    const last = stops[stops.length - 1]
    if (last && last.roomId === item.roomId) {
      last.count += 1
      if (item.time) last.endTime = item.time
      continue
    }
    const label = SPATIAL_ROOM_NAMES[item.roomId] || SPATIAL_ROOM_NAMES.reading
    const time = item.time || ''
    stops.push({
      id: item.id,
      time,
      endTime: time,
      roomId: item.roomId,
      label,
      count: 1,
    })
  }
  return stops
}