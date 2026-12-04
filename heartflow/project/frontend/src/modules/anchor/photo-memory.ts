// ============================================================
// E1 · 回忆触发频率 + 排除项（纯函数层，零 DOM / 零 KV 依赖）
// ------------------------------------------------------------
// 回忆派生（那年今日 / 每日一瞬）本来就是只读派生：本层只提供过滤谓词，
// 不碰原图、不写日记数据、不联网。日期键定长 YYYY-MM-DD，字典序即时间序。
//
// weekly 口径：**自然周（周一为起点）**，上界为 todayKey（不纳入未来日期）。
// 选自然周而非「近 7 天」：与「同周 once」的提醒语义一致，且周起始可由
// todayKey 确定性推导，边界可单测（周日 / 周一跨周）。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

/** 回忆触发频率三态 */
export type MemoryFrequency = 'daily' | 'weekly' | 'off'

export const MEMORY_FREQUENCIES: readonly MemoryFrequency[] = ['daily', 'weekly', 'off'] as const
export const DEFAULT_MEMORY_FREQUENCY: MemoryFrequency = 'daily'

/** 排除项硬上限（fail-soft） */
export const MEMORY_EXCLUDE_LIMITS = {
  maxItems: 30,
  maxLength: 40,
} as const

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 频率白名单：严格三态，拒绝原型键与任意字符串 */
export function isMemoryFrequency(raw: unknown): raw is MemoryFrequency {
  return typeof raw === 'string' && (MEMORY_FREQUENCIES as readonly string[]).indexOf(raw) >= 0
}

/** 非法频率一律回落 daily（= 现有行为） */
export function normalizeMemoryFrequency(raw: unknown): MemoryFrequency {
  return isMemoryFrequency(raw) ? raw : DEFAULT_MEMORY_FREQUENCY
}

/** 日期键合法性：定长 + 真实日历日期（拒绝 2026-99-99 这类） */
export function isValidDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !DATE_KEY_RE.test(raw)) return false
  const y = Number(raw.slice(0, 4))
  const m = Number(raw.slice(5, 7))
  const d = Number(raw.slice(8, 10))
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/**
 * 排除项归一化：只保留字符串、trim、去空、超长截断到 maxLength，
 * 大小写不敏感去重（先到先得，保持顺序），最多 maxItems 条。
 */
export function normalizeExcludes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (out.length >= MEMORY_EXCLUDE_LIMITS.maxItems) break
    if (typeof item !== 'string') continue
    const text = item.trim().slice(0, MEMORY_EXCLUDE_LIMITS.maxLength)
    if (!text) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(text)
  }
  return out
}

/**
 * 本自然周的周一日期键。非法 todayKey 返回 ''（调用方据此跳过过滤）。
 * getLocalDateKey 自带 NaN / 年份越界防御，保证返回定长键。
 */
export function weekStartKey(todayKey: string): string {
  if (!isValidDateKey(todayKey)) return ''
  const y = Number(todayKey.slice(0, 4))
  const m = Number(todayKey.slice(5, 7))
  const d = Number(todayKey.slice(8, 10))
  const dt = new Date(y, m - 1, d)
  const daysFromMonday = (dt.getDay() + 6) % 7 // 周日=6，周一=0
  dt.setDate(dt.getDate() - daysFromMonday)
  return getLocalDateKey(dt)
}

/**
 * 频率过滤（纯函数，不修改入参）：
 * - daily：原样返回**同一数组引用**（默认关/默认频率逐字节零变化）；
 * - off：返回空数组（回忆区不渲染）；
 * - weekly：只保留合法日期且落在 [本周一, todayKey] 的条目。
 */
export function filterByFrequency<T extends { date: string }>(
  items: readonly T[],
  frequency: MemoryFrequency,
  todayKey: string,
): T[] {
  const freq = normalizeMemoryFrequency(frequency)
  if (freq === 'daily') return items as T[]
  if (freq === 'off') return []
  const start = weekStartKey(todayKey)
  if (!start) return []
  return items.filter(item => isValidDateKey(item.date) && item.date >= start && item.date <= todayKey)
}

/** 排除字段：标签 / 地点 / 事件 / 说明，四类文本包含匹配 */
export interface MemoryExcludeFields {
  tags?: readonly string[]
  location?: string
  event?: string
  caption?: string
}

/** 任一字段包含任一排除关键词即排除（大小写不敏感；空排除恒 false） */
export function matchesExclude(fields: MemoryExcludeFields, excludes: readonly string[]): boolean {
  const list = normalizeExcludes(excludes)
  if (!list.length) return false
  const parts: string[] = []
  if (fields.tags) for (const t of fields.tags) if (typeof t === 'string' && t.trim()) parts.push(t)
  for (const key of ['location', 'event', 'caption'] as const) {
    const v = fields[key]
    if (typeof v === 'string' && v.trim()) parts.push(v)
  }
  if (!parts.length) return false
  const haystack = parts.join(' ').toLowerCase()
  return list.some(keyword => haystack.indexOf(keyword.toLowerCase()) >= 0)
}

/**
 * 排除项过滤（纯函数）：第三参是字段解析器，兼容「那年今日含 entry」与
 * 「每日一瞬只有 date+caption」两种派生形态。空排除时返回**同一数组引用**。
 */
export function filterByExcludes<T>(
  items: readonly T[],
  excludes: readonly string[],
  fieldsOf: (item: T) => MemoryExcludeFields,
): T[] {
  const list = normalizeExcludes(excludes)
  if (!list.length) return items as T[]
  return items.filter(item => !matchesExclude(fieldsOf(item), list))
}

/** 搜索索引文档形态（只取 E1 需要的字段，避免反向依赖 KV 模块） */
export interface MemoryFieldDoc {
  key: string
  date: string
  caption: string
  tags: string[]
  location: string
  event: string
}

/** 日记条目形态（只取 E1 需要的字段，type 由调用方满足） */
export interface MemoryFieldEntry {
  date: string
  caption?: string
  captions?: readonly string[]
  tags?: readonly (readonly string[])[]
  locationName?: string
  locationId?: string
}

function pushUnique(bucket: string[], seen: Set<string>, raw: unknown): void {
  if (typeof raw !== 'string' || !raw.trim()) return
  const text = raw.trim()
  const key = text.toLowerCase()
  if (seen.has(key)) return
  seen.add(key)
  bucket.push(text)
}

/**
 * 按日期聚合排除字段（纯函数）：合并日记条目与检索索引文档，
 * 供 onThisDay（有 entry）与 dailyMoments（只有 date）共用同一口径。
 */
interface MemoryFieldSlot {
  tags: string[]
  captions: string[]
  locations: string[]
  events: string[]
  seenTags: Set<string>
  seenLoc: Set<string>
  seenEvent: Set<string>
}

export function buildMemoryFields(
  entries: readonly MemoryFieldEntry[],
  docs: readonly MemoryFieldDoc[],
): Map<string, MemoryExcludeFields> {
  const slots = new Map<string, MemoryFieldSlot>()
  const slotOf = (date: string): MemoryFieldSlot => {
    let s = slots.get(date)
    if (!s) {
      s = { tags: [], captions: [], locations: [], events: [], seenTags: new Set(), seenLoc: new Set(), seenEvent: new Set() }
      slots.set(date, s)
    }
    return s
  }

  for (const entry of entries ?? []) {
    if (!entry || !entry.date) continue
    const s = slotOf(entry.date)
    for (const group of entry.tags ?? []) {
      if (!Array.isArray(group)) continue
      for (const t of group) pushUnique(s.tags, s.seenTags, t)
    }
    for (const c of entry.captions ?? []) pushUnique(s.captions, s.seenTags, c)
    pushUnique(s.captions, s.seenTags, entry.caption)
    pushUnique(s.locations, s.seenLoc, entry.locationName)
    pushUnique(s.locations, s.seenLoc, entry.locationId)
  }
  for (const doc of docs ?? []) {
    if (!doc || !doc.date) continue
    const s = slotOf(doc.date)
    for (const t of doc.tags ?? []) pushUnique(s.tags, s.seenTags, t)
    pushUnique(s.captions, s.seenTags, doc.caption)
    pushUnique(s.locations, s.seenLoc, doc.location)
    pushUnique(s.events, s.seenEvent, doc.event)
  }

  const out = new Map<string, MemoryExcludeFields>()
  for (const [date, s] of slots) {
    out.set(date, {
      tags: s.tags,
      location: s.locations.join(' '),
      event: s.events.join(' '),
      caption: s.captions.join(' '),
    })
  }
  return out
}

/**
 * 页面内提醒判定（无系统通知、无后台定时器）：
 * - off：false；todayKey 非法：false；
 * - daily：上次提醒日 != 今天；
 * - weekly：上次提醒日与今天不在同一自然周（无记录=true）。
 */
export function shouldRemind(
  frequency: MemoryFrequency,
  lastReminderKey: string,
  todayKey: string,
): boolean {
  const freq = normalizeMemoryFrequency(frequency)
  if (freq === 'off' || !isValidDateKey(todayKey)) return false
  if (!isValidDateKey(lastReminderKey)) return true
  if (freq === 'daily') return lastReminderKey !== todayKey
  return weekStartKey(lastReminderKey) !== weekStartKey(todayKey)
}
