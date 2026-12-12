// ============================================================
// 统一条目 · 多视图投影 + 属性查询（对标 Notion 多维数据库 / Obsidian Dataview）
// 借鉴来源：市面记录软件横向调研 2026-12-12 · 第一批真缺口
//
// 范式：同一批 Entry，四种视图秒切（表格 / 看板 / 日历 / 时间线），
//       并支持按标签维度、标签值、状态、发生时间做本地属性查询。
// 宪法：纯本地纯函数——不读写存储、不联网、不 import vue/store；消费方深路径导入。
// 不造假：occurredAt 缺失的条目绝不编造日期，归入「无日期」桶。
// ============================================================

import type { Entry, EntryStatus, TagDimension } from './types'
import { entryText } from './projection'

// ------------------------------------------------------------
// 类型
// ------------------------------------------------------------

export type EntryViewMode = 'table' | 'board' | 'calendar' | 'timeline'

/** 表格视图行：一 Entry 一行，展示其客观属性 */
export interface EntryTableRow {
  id: string
  title: string
  excerpt: string
  status: EntryStatus
  tags: Array<{ value: string; dimension: TagDimension }>
  occurredAt: string | null
  recordedAt: string
}

/** 看板视图列：按标签维度分组，无标签单列 */
export interface EntryBoardColumn {
  key: string
  label: string
  entries: EntryTableRow[]
}

/** 日历视图日桶：只放真实 occurredAt 的条目 */
export interface EntryCalendarDay {
  date: string
  entries: EntryTableRow[]
}

/** 时间线视图节点：按时间排序，缺失日期排末尾 */
export interface EntryTimelineNode {
  entry: EntryTableRow
  date: string | null
}

/** 属性查询条件（Dataview 式，本地纯过滤） */
export interface EntryViewQuery {
  /** 按标签值筛选（命中任一即入） */
  tagValues?: string[]
  /** 按标签维度筛选 */
  dimensions?: TagDimension[]
  /** 按状态筛选 */
  statuses?: EntryStatus[]
  /** 发生时间下界（含，ISO 日期或时间戳） */
  from?: string
  /** 发生时间上界（含） */
  to?: string
}

const VIEW_MODES: readonly EntryViewMode[] = ['table', 'board', 'calendar', 'timeline']

export function isEntryViewMode(value: unknown): value is EntryViewMode {
  return typeof value === 'string' && (VIEW_MODES as readonly string[]).includes(value)
}

// ------------------------------------------------------------
// 投影：Entry → 表格行（四视图共用的最小单元）
// ------------------------------------------------------------

/** 取条目标题：优先 legacy.title，否则正文首行，再否则「无题条目」 */
export function entryViewTitle(entry: Entry): string {
  const legacy = entry.legacy?.title?.trim()
  if (legacy) return legacy
  const first = entryText(entry.body).split('\n').find((line) => line.trim()) ?? ''
  return first.trim() || '无题条目'
}

/** Entry → 表格行（不修改入参） */
export function toTableRow(entry: Entry): EntryTableRow {
  const text = entryText(entry.body)
  return {
    id: entry.id,
    title: entryViewTitle(entry),
    excerpt: text.slice(0, 120),
    status: entry.status,
    tags: entry.tags.map((t) => ({ value: t.value, dimension: t.dimension })),
    occurredAt: entry.timeline.occurredAt ?? null,
    recordedAt: entry.timeline.recordedAt,
  }
}

// ------------------------------------------------------------
// 属性查询（Dataview 式本地过滤）
// ------------------------------------------------------------

/** 按属性条件筛选 Entry；无条件时原样返回新数组 */
export function queryEntries(entries: readonly Entry[], query: EntryViewQuery = {}): Entry[] {
  const tagSet = query.tagValues?.length ? new Set(query.tagValues) : null
  const dimSet = query.dimensions?.length ? new Set(query.dimensions) : null
  const statusSet = query.statuses?.length ? new Set(query.statuses) : null

  return entries.filter((entry) => {
    if (statusSet && !statusSet.has(entry.status)) return false

    if (tagSet || dimSet) {
      const matched = entry.tags.some((tag) =>
        (!tagSet || tagSet.has(tag.value)) && (!dimSet || dimSet.has(tag.dimension)),
      )
      if (!matched) return false
    }

    const occurred = entry.timeline.occurredAt
    if ((query.from || query.to) && !occurred) return false
    if (query.from && occurred && occurred < query.from) return false
    if (query.to && occurred && occurred > query.to) return false

    return true
  })
}

// ------------------------------------------------------------
// 四视图投影
// ------------------------------------------------------------

/** 表格视图：按发生时间降序（无日期按记录时间兜底，但不伪造 occurredAt） */
export function buildTableView(entries: readonly Entry[]): EntryTableRow[] {
  return entries
    .map(toTableRow)
    .sort((a, b) => (b.occurredAt ?? b.recordedAt).localeCompare(a.occurredAt ?? a.recordedAt))
}

/** 看板视图：按标签值分列；无标签进「未分类」列。一列内按时间降序 */
export function buildBoardView(entries: readonly Entry[]): EntryBoardColumn[] {
  const groups = new Map<string, EntryTableRow[]>()
  for (const entry of entries) {
    const row = toTableRow(entry)
    const keys = row.tags.length
      ? row.tags.map((t) => t.value)
      : ['未分类']
    for (const key of keys) {
      const bucket = groups.get(key) ?? []
      bucket.push(row)
      groups.set(key, bucket)
    }
  }
  return Array.from(groups.entries())
    .map(([key, rows]) => ({
      key,
      label: key,
      entries: rows.sort((a, b) => (b.occurredAt ?? b.recordedAt).localeCompare(a.occurredAt ?? a.recordedAt)),
    }))
    .sort((a, b) => b.entries.length - a.entries.length || a.key.localeCompare(b.key))
}

/** 日历视图：只收真实 occurredAt 条目，按日期分桶；无日期条目不计入 */
export function buildCalendarView(entries: readonly Entry[]): EntryCalendarDay[] {
  const groups = new Map<string, EntryTableRow[]>()
  for (const entry of entries) {
    if (!entry.timeline.occurredAt) continue
    const date = entry.timeline.occurredAt.slice(0, 10)
    const bucket = groups.get(date) ?? []
    bucket.push(toTableRow(entry))
    groups.set(date, bucket)
  }
  return Array.from(groups.entries())
    .map(([date, rows]) => ({ date, entries: rows }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** 时间线视图：按有效时间降序；无日期条目排末尾（date=null，不编造） */
export function buildTimelineView(entries: readonly Entry[]): EntryTimelineNode[] {
  return entries
    .map((entry) => ({ entry: toTableRow(entry), date: entry.timeline.occurredAt?.slice(0, 10) ?? null }))
    .sort((a, b) => {
      if (a.date === null && b.date === null) return 0
      if (a.date === null) return 1
      if (b.date === null) return -1
      return b.date.localeCompare(a.date)
    })
}

/** 一次构建全部四视图（同一数据，四种看法） */
export function buildAllViews(entries: readonly Entry[]): {
  table: EntryTableRow[]
  board: EntryBoardColumn[]
  calendar: EntryCalendarDay[]
  timeline: EntryTimelineNode[]
} {
  return {
    table: buildTableView(entries),
    board: buildBoardView(entries),
    calendar: buildCalendarView(entries),
    timeline: buildTimelineView(entries),
  }
}
