// ============================================================
// G4 · 离线介质同步包（纯函数 + 本地 JSON，零网络）
// ------------------------------------------------------------
// 三方合并口径：id + date + updatedAt。
//   · id 唯一，date 仅作展示与冲突后缀；
//   · updatedAt 为 ISO 字符串（缺省回落到 date），较大者较新；
//   · 同 id 同时间但内容不同 ⇒ 不覆盖本地，把对方另存为冲突副本，绝不丢数据。
// 本模块只处理结构化数据，不 import photo-diary.ts（避免环）。
// ============================================================

import type { PhotoAnnotation, PhotoFrame, PhotoSticker } from './photo-edit'

export const SYNC_KIND = 'heartflow-photo-sync'
export const SYNC_VERSION = 1
const MAX_ENTRIES = 5000
const MAX_IMAGES = 200

/** 与 IPhotoImageEdit 同形；只在本模块局部定义，避免运行时 import photo-diary.ts 成环 */
export interface ISyncEdit {
  rotateTurns: number
  flipped: boolean
  filter: string
  crop?: { x: number; y: number; w: number; h: number }
  adjust?: {
    brightness: number
    contrast: number
    saturate: number
    exposure: number
    temperature: number
  }
  filterIntensity?: number
  filterBlend?: number
  annotations?: PhotoAnnotation[]
  stickers?: PhotoSticker[]
  frame?: PhotoFrame
}

export interface SyncEntry {
  id: string
  date: string
  images: string[]
  /** 缩略图 dataURL；与 images 同序，缺失位为空串 */
  thumbs?: string[]
  captions: string[]
  tags: string[][]
  edits: (ISyncEdit | null)[]
  /** 按图收藏；全 false 由数据层省略 */
  favorites?: boolean[]
  /** 每日一瞬选中的图序 */
  dailyPick?: number | null
  caption?: string
  albumId?: string
  /** H2 条目级私密标记 */
  private?: boolean
  /** A4 语音 dataURL（本地生成，随包走；不联网） */
  audio?: string
  /** B4 地点三字段 */
  locationId?: string
  locationName?: string
  latlng?: { lng: number; lat: number }
  /** 条目创建时间；必须随包走，否则导入会覆盖本机 createdAt */
  createdAt?: string
  /** ISO 时间；老数据无此字段时回落到 date */
  updatedAt?: string
  /**
   * 注意：A4 附件只存 idb: 引用，本体在 IndexedDB，离线 JSON 包不带本体，
   * 因此刻意不打包 attachments，避免跨设备产生悬空引用。
   */
}

export interface SyncPackage {
  kind: typeof SYNC_KIND
  version: number
  exportedAt: string
  entries: SyncEntry[]
}

export interface SyncMergeResult {
  entries: SyncEntry[]
  /** 只需落地到本地的差量：新增 / 覆盖 / 冲突副本；本地较新条目不在此列 */
  applied: SyncEntry[]
  added: number
  updated: number
  kept: number
  conflicts: number
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isImageDataUrl = (s: unknown): s is string => typeof s === 'string' && /^data:image\/[^;,]+;base64,[A-Za-z0-9+/=]+$/.test(s)
const isAudioDataUrl = (s: unknown): s is string => typeof s === 'string' && /^data:audio\/[^;,]+;base64,[A-Za-z0-9+/=]+$/.test(s)

function isEdit(v: unknown): v is ISyncEdit {
  if (!v || typeof v !== 'object') return false
  const e = v as Record<string, unknown>
  return Number.isInteger(e.rotateTurns) && typeof e.flipped === 'boolean' && typeof e.filter === 'string'
}

function validStamp(v: unknown, fallback: string): string {
  return typeof v === 'string' && v && !Number.isNaN(Date.parse(v)) ? v : fallback
}

function normalizeEntry(raw: unknown): SyncEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Record<string, unknown>
  if (typeof e.id !== 'string' || !e.id || typeof e.date !== 'string' || !DATE_RE.test(e.date)) return null
  if (!Array.isArray(e.images) || e.images.length > MAX_IMAGES || !e.images.every(isImageDataUrl)) return null
  const n = e.images.length
  const captions = Array.isArray(e.captions) ? e.captions : []
  const tags = Array.isArray(e.tags) ? e.tags : []
  const edits = Array.isArray(e.edits) ? e.edits : []
  const thumbs = Array.isArray(e.thumbs) ? e.thumbs : []
  const lat = e.latlng
  const latlng = lat && typeof lat === 'object'
    && typeof (lat as Record<string, unknown>).lng === 'number'
    && Number.isFinite((lat as Record<string, unknown>).lng as number)
    && typeof (lat as Record<string, unknown>).lat === 'number'
    && Number.isFinite((lat as Record<string, unknown>).lat as number)
    ? { lng: (lat as Record<string, unknown>).lng as number, lat: (lat as Record<string, unknown>).lat as number }
    : undefined
  const out: SyncEntry = {
    id: e.id,
    date: e.date,
    images: [...e.images] as string[],
    thumbs: Array.from({ length: n }, (_, i) => {
      const t = thumbs[i]
      return typeof t === 'string' && (t === '' || isImageDataUrl(t)) ? t : ''
    }),
    captions: Array.from({ length: n }, (_, i) => typeof captions[i] === 'string' ? captions[i] as string : ''),
    tags: Array.from({ length: n }, (_, i) => Array.isArray(tags[i]) ? (tags[i] as unknown[]).filter((x): x is string => typeof x === 'string') : []),
    edits: Array.from({ length: n }, (_, i) => isEdit(edits[i]) ? edits[i] as ISyncEdit : null),
  }
  if (Array.isArray(e.favorites)) {
    const favs = e.favorites as unknown[]
    out.favorites = Array.from({ length: n }, (_, i) => favs[i] === true)
  }
  if (e.dailyPick === null) out.dailyPick = null
  else if (Number.isInteger(e.dailyPick) && (e.dailyPick as number) >= 0 && (e.dailyPick as number) < n) {
    out.dailyPick = e.dailyPick as number
  }
  if (typeof e.caption === 'string') out.caption = e.caption
  if (typeof e.albumId === 'string') out.albumId = e.albumId
  if (typeof e.private === 'boolean') out.private = e.private
  if (isAudioDataUrl(e.audio)) out.audio = e.audio
  if (typeof e.locationId === 'string') out.locationId = e.locationId
  if (typeof e.locationName === 'string') out.locationName = e.locationName
  if (latlng) out.latlng = latlng
  const fallback = `${e.date}T00:00:00.000Z`
  out.createdAt = validStamp(e.createdAt, fallback)
  out.updatedAt = validStamp(e.updatedAt, fallback)
  return out
}

/** 打包；非法条目直接跳过（fail-soft），但包结构本身始终合法 */
export function buildSyncPackage(entries: readonly SyncEntry[], device = '本地设备'): string {
  const seen = new Set<string>()
  const clean: SyncEntry[] = []
  for (const raw of entries) {
    const e = normalizeEntry(raw)
    if (!e || seen.has(e.id)) continue
    seen.add(e.id)
    clean.push(e)
  }
  const pkg: SyncPackage = {
    kind: SYNC_KIND,
    version: SYNC_VERSION,
    exportedAt: new Date().toISOString(),
    entries: clean,
  }
  return JSON.stringify({ ...pkg, device: device.slice(0, 60) })
}

/** 解析：结构与条目不合法一律返回 null（fail-closed） */
export function parseSyncPackage(text: string): SyncPackage | null {
  if (typeof text !== 'string' || text.length > 100 * 1024 * 1024) return null
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (p.kind !== SYNC_KIND || p.version !== SYNC_VERSION) return null
  if (typeof p.exportedAt !== 'string' || !p.exportedAt) return null
  if (!Array.isArray(p.entries) || p.entries.length > MAX_ENTRIES) return null
  const entries: SyncEntry[] = []
  for (const item of p.entries) {
    const e = normalizeEntry(item)
    if (!e) return null
    entries.push(e)
  }
  return { kind: SYNC_KIND, version: SYNC_VERSION, exportedAt: p.exportedAt, entries }
}

function stamp(e: SyncEntry): string {
  return e.updatedAt || e.date
}

/** 显式字段顺序，避免本地对象与解析对象的键序差异造成假冲突 */
function canonicalOf(e: SyncEntry): string {
  return JSON.stringify({
    id: e.id,
    date: e.date,
    images: e.images,
    thumbs: e.thumbs ?? [],
    captions: e.captions,
    tags: e.tags,
    edits: e.edits,
    favorites: e.favorites,
    dailyPick: e.dailyPick,
    caption: e.caption,
    albumId: e.albumId,
    private: e.private,
    audio: e.audio,
    locationId: e.locationId,
    locationName: e.locationName,
    latlng: e.latlng,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  })
}

function sameContent(a: SyncEntry, b: SyncEntry): boolean {
  return canonicalOf(a) === canonicalOf(b)
}

/** 三方合并：本地为准，较新的对方覆盖；同时间异内容保留冲突副本 */
export function mergeSyncPackages(local: readonly SyncEntry[], incoming: readonly SyncEntry[]): SyncMergeResult {
  const result: SyncEntry[] = local.map(e => ({ ...e }))
  const applied: SyncEntry[] = []
  const byId = new Map(result.map(e => [e.id, e]))
  let added = 0, updated = 0, kept = 0, conflicts = 0
  for (const raw of incoming) {
    const e = { ...raw }
    const current = byId.get(e.id)
    if (!current) {
      result.push(e)
      applied.push(e)
      byId.set(e.id, e)
      added++
      continue
    }
    const a = stamp(current), b = stamp(e)
    if (b > a) {
      const idx = result.indexOf(current)
      result[idx] = e
      byId.set(e.id, e)
      applied.push(e)
      updated++
    } else if (a > b || sameContent(current, e)) {
      kept++
    } else {
      let copyId = `${e.id}@conflict-${e.date}`
      let suffix = 2
      while (byId.has(copyId)) copyId = `${e.id}@conflict-${e.date}-${suffix++}`
      const copy = { ...e, id: copyId }
      result.push(copy)
      applied.push(copy)
      byId.set(copyId, copy)
      conflicts++
    }
  }
  return { entries: result, applied, added, updated, kept, conflicts }
}
