// ============================================================
// B5 · 事件 / 场景自动分组（确定性派生视图，不复制照片）
// ------------------------------------------------------------
// 规则：日期邻近（UTC 日期差 ≤ maxGapDays）+ 同地点 或 同标签 ⇒ 聚成事件集。
// 默认关闭；纯函数、可重算、不写存储、不联网、不覆盖手工相册（albumId 全程不碰）。
// 只把事件名写进 C2 检索索引里**已存在**的照片文档，绝不凭空造文档。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import type { PhotoEntry } from './photo-diary'
import {
  locationFieldsOf,
  locationLabelOf,
  travelKeyOf,
  type PhotoPlaceLike,
} from './photo-location'
import { loadPhotoSearch, upsertSearchDoc } from './photo-search-index'

export const PHOTO_EVENTS_KEY = 'hf:anchor:photo_events'

export interface PhotoEventsData {
  version: 1
  enabled: boolean
  maxGapDays: number
}

export const DEFAULT_PHOTO_EVENTS: PhotoEventsData = {
  version: 1,
  enabled: false,
  maxGapDays: 3,
}

/** fail-soft 归一化：enabled 只认严格 true；间隔必须是 1..31 的整数，否则回落 3 */
export function normalizePhotoEvents(raw: unknown): PhotoEventsData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_EVENTS }
  const d = raw as Partial<PhotoEventsData>
  const gap = typeof d.maxGapDays === 'number' && Number.isInteger(d.maxGapDays)
    && d.maxGapDays >= 1 && d.maxGapDays <= 31
    ? d.maxGapDays
    : DEFAULT_PHOTO_EVENTS.maxGapDays
  return { version: 1, enabled: d.enabled === true, maxGapDays: gap }
}

export function loadPhotoEvents(): PhotoEventsData {
  return normalizePhotoEvents(getKV<PhotoEventsData | null>(PHOTO_EVENTS_KEY, null))
}

export function setPhotoEventsEnabled(enabled: boolean): PhotoEventsData {
  const next = normalizePhotoEvents({ ...loadPhotoEvents(), enabled: enabled === true })
  setKV(PHOTO_EVENTS_KEY, next)
  return next
}

export function setPhotoEventGapDays(days: number): PhotoEventsData {
  const next = normalizePhotoEvents({ ...loadPhotoEvents(), maxGapDays: days })
  setKV(PHOTO_EVENTS_KEY, next)
  return next
}

/** 一个事件集：同一段相邻日期里因同地点 / 同标签聚合起来的一组日记 */
export interface PhotoEventSet {
  /** 确定性 key：`${reasonKind}:${name}:${startDate}`，冲突追加序号 */
  key: string
  name: string
  /** 同地点 / 同标签 / 同地点 + 同标签，便于 UI 解释命中原因 */
  reason: string
  startDate: string
  endDate: string
  /** 按日期升序（同日保持输入原序） */
  entries: PhotoEntry[]
  photoCount: number
  cover: { date: string; index: number; thumb: string } | null
}

interface EventDraft {
  entries: PhotoEntry[]
  /** 合并过程中是否出现过同地点命中 */
  placeHit: boolean
  /** 合并过程中是否出现过同标签命中 */
  tagHit: boolean
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000

/**
 * 把 YYYY-MM-DD 折算成 UTC 日序号（仅用于相邻日期差，绝不用于展示或切业务日期键）。
 * 非法日期返回 NaN ⇒ 视为不相邻，不参与任何合并。
 */
function dayNumber(date: string): number {
  const m = DATE_RE.exec(date)
  if (!m) return NaN
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN
  const ms = Date.UTC(y, mo - 1, d)
  const utc = new Date(ms)
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d) return NaN
  return ms / MS_PER_DAY
}

/** 按图标签展平成集合（去空串、去空白），纯函数不改动原条目 */
function tagSetOf(entry: PhotoEntry): Set<string> {
  const out = new Set<string>()
  const groups = Array.isArray(entry.tags) ? entry.tags : []
  for (const group of groups) {
    if (!Array.isArray(group)) continue
    for (const raw of group) {
      if (typeof raw !== 'string' || !raw.trim()) continue
      out.add(raw.trim())
    }
  }
  return out
}

/** 交集按字典序返回，保证命中标签的展示不依赖 Set 插入顺序 */
function intersectTags(a: Set<string>, b: Set<string>): string[] {
  const out: string[] = []
  for (const t of a) if (b.has(t)) out.push(t)
  return out.sort((x, y) => x.localeCompare(y))
}

/** 与事件里最后一条（时间上最近的一条）比较命中条件 */
function matchWithLast(last: PhotoEntry, next: PhotoEntry): { place: boolean; tags: string[] } {
  const a = travelKeyOf(locationFieldsOf(last))
  const b = travelKeyOf(locationFieldsOf(next))
  return {
    place: !!a && a === b,
    tags: intersectTags(tagSetOf(last), tagSetOf(next)),
  }
}

function reasonOf(placeHit: boolean, tagHit: boolean): string {
  if (placeHit && tagHit) return '同地点 + 同标签'
  return placeHit ? '同地点' : '同标签'
}

function reasonKindOf(reason: string): string {
  if (reason === '同地点 + 同标签') return 'both'
  return reason === '同地点' ? 'place' : 'tag'
}

/**
 * 确定性事件分组（纯函数）：输入顺序打乱不影响结果，同日保持原序。
 * 贪心：按日期升序逐条尝试并入第一个命中的事件集；一条日记只归入一个事件。
 * 至少 2 条才成组，单条孤立日记被丢弃。
 */
export function groupPhotoEvents(
  entries: PhotoEntry[],
  places: PhotoPlaceLike[] = [],
  maxGapDays: number = 3,
): PhotoEventSet[] {
  const gap = Number.isInteger(maxGapDays) && maxGapDays >= 1 && maxGapDays <= 31
    ? maxGapDays
    : DEFAULT_PHOTO_EVENTS.maxGapDays
  const source = Array.isArray(entries) ? entries : []
  // 显式带原下标做兜底排序：同日严格保持输入原序，不依赖 Array.sort 的稳定性实现。
  const sorted = source
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.index - b.index)
    .map(x => x.entry)

  const drafts: EventDraft[] = []
  for (const entry of sorted) {
    const day = dayNumber(entry.date)
    let target: EventDraft | undefined = undefined
    let hitPlace = false
    let hitTags: string[] = []
    for (const draft of drafts) {
      const last = draft.entries[draft.entries.length - 1]
      const lastDay = dayNumber(last.date)
      if (!Number.isFinite(day) || !Number.isFinite(lastDay)) continue
      if (day < lastDay || day - lastDay > gap) continue
      const hit = matchWithLast(last, entry)
      if (!hit.place && hit.tags.length === 0) continue
      target = draft
      hitPlace = hit.place
      hitTags = hit.tags
      break // 一个条目只归入第一个命中的事件集
    }
    if (target) {
      target.entries.push(entry)
      target.placeHit = target.placeHit || hitPlace
      target.tagHit = target.tagHit || hitTags.length > 0
    } else {
      drafts.push({ entries: [entry], placeHit: hitPlace, tagHit: hitTags.length > 0 })
    }
  }

  const built: PhotoEventSet[] = []
  for (const draft of drafts) {
    if (draft.entries.length < 2) continue
    const list = draft.entries
    const startDate = list[0].date
    const endDate = list[list.length - 1].date

    // 共同地点：所有条目都指向同一非空地点时才取地点名作标题。
    const keys = list.map(e => travelKeyOf(locationFieldsOf(e)))
    const commonKey = keys.length > 0 && keys.every(k => !!k && k === keys[0]) ? keys[0] : ''
    const placeName = commonKey ? locationLabelOf(locationFieldsOf(list[0]), places) : ''

    // 共同标签：整组标签集合的交集，字典序最小的那个作标题。
    let common = tagSetOf(list[0])
    for (let i = 1; i < list.length; i++) common = new Set(intersectTags(common, tagSetOf(list[i])))
    const sharedTags = [...common].sort((a, b) => a.localeCompare(b))

    const name = placeName || sharedTags[0] || `${startDate} ~ ${endDate}`
    const reason = reasonOf(draft.placeHit, draft.tagHit)
    const latest = list[list.length - 1]
    const thumb = latest.thumbs[0] || latest.images[0] || ''
    built.push({
      key: '', // 排序后再分配，序号随输出顺序而非输入/Map 插入顺序
      name,
      reason,
      startDate,
      endDate,
      entries: list,
      photoCount: list.reduce((n, e) => n + e.images.length, 0),
      cover: thumb ? { date: latest.date, index: 0, thumb } : null,
    })
  }

  built.sort((a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name))
  const used = new Set<string>()
  for (const item of built) {
    const base = `${reasonKindOf(item.reason)}:${item.name}:${item.startDate}`
    let key = base
    let seq = 2
    while (used.has(key)) key = `${base}:${seq++}`
    used.add(key)
    item.key = key
  }
  return built
}

/**
 * 事件名写入 C2 索引：只更新已存在的照片文档，不在索引里凭空造条目。
 * 传空 eventName 即清空；OCR / 地点 / 标签 / 属性等其它字段全部保留。
 */
export function syncEventToIndex(entry: PhotoEntry, eventName: string): void {
  const data = loadPhotoSearch()
  const existing = new Set(data.docs.map(d => d.key))
  const name = typeof eventName === 'string' ? eventName : ''
  for (let i = 0; i < entry.images.length; i++) {
    const key = `${entry.date}#${i}`
    if (existing.has(key)) upsertSearchDoc({ key, event: name })
  }
}
