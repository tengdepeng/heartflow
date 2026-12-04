// ============================================================
// C1 · 智能相册（条件式筛选视图，默认关）
// ------------------------------------------------------------
// 相册只保存筛选条件，不复制照片、不另建副本表；命中数由 filterPhotoEntries
// 实时派生。条件与相册列表都落在独立 KV，脏数据 fail-soft。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import type { PhotoEntry } from './photo-diary'
import { filterPhotoEntries, type IPhotoFilter } from './photo-diary-analytics'

export const PHOTO_SMART_ALBUMS_KEY = 'hf:anchor:photo_smart_albums'

export interface SmartAlbum {
  id: string
  name: string
  filter: IPhotoFilter
  createdAt: string
}

export interface SmartAlbumsData {
  version: 1
  enabled: boolean
  albums: SmartAlbum[]
}

export const DEFAULT_SMART_ALBUMS: SmartAlbumsData = { version: 1, enabled: false, albums: [] }

function cleanString(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function cleanDateKey(v: unknown): string | undefined {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined
}

/** 逐个字段校验筛选条件：非法字段丢弃，合法字段原值保留（保证往返深拷贝一致） */
export function normalizeSmartFilter(raw: unknown): IPhotoFilter {
  if (!raw || typeof raw !== 'object') return {}
  const d = raw as Partial<IPhotoFilter>
  const filter: IPhotoFilter = {}
  if (typeof d.keyword === 'string') filter.keyword = d.keyword
  const dateFrom = cleanDateKey(d.dateFrom)
  if (dateFrom) filter.dateFrom = dateFrom
  const dateTo = cleanDateKey(d.dateTo)
  if (dateTo) filter.dateTo = dateTo
  if (d.albumId === null) filter.albumId = null
  else if (typeof d.albumId === 'string' && d.albumId.trim()) filter.albumId = d.albumId
  if (Array.isArray(d.tags)) {
    const tags = d.tags.filter((t): t is string => typeof t === 'string' && !!t.trim())
    if (tags.length) filter.tags = [...tags]
  }
  if (typeof d.favoriteOnly === 'boolean') filter.favoriteOnly = d.favoriteOnly
  return filter
}

export function normalizeSmartAlbums(raw: unknown): SmartAlbumsData {
  if (!raw || typeof raw !== 'object') return { version: 1, enabled: false, albums: [] }
  const d = raw as Partial<SmartAlbumsData>
  const seen = new Set<string>()
  const albums: SmartAlbum[] = Array.isArray(d.albums)
    ? d.albums.flatMap((x): SmartAlbum[] => {
      if (!x || typeof x !== 'object') return []
      const id = cleanString(x.id)
      const name = cleanString(x.name)
      if (!id.trim() || !name.trim() || seen.has(id)) return []
      seen.add(id)
      return [{
        id,
        name,
        filter: normalizeSmartFilter(x.filter),
        createdAt: cleanString(x.createdAt),
      }]
    })
    : []
  return { version: 1, enabled: d.enabled === true, albums }
}

export function loadSmartAlbums(): SmartAlbumsData {
  return normalizeSmartAlbums(getKV<SmartAlbumsData | null>(PHOTO_SMART_ALBUMS_KEY, null))
}

function save(data: SmartAlbumsData): SmartAlbumsData {
  const next = normalizeSmartAlbums(data)
  setKV(PHOTO_SMART_ALBUMS_KEY, next)
  return next
}

export function setSmartAlbumsEnabled(enabled: boolean): SmartAlbumsData {
  return save({ ...loadSmartAlbums(), enabled: enabled === true })
}

function newId(): string {
  return `sa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** 保存当前筛选条件为智能相册；filter 深拷贝，避免与调用方的 reactive 共享引用 */
export function saveSmartAlbum(name: string, filter: IPhotoFilter): SmartAlbumsData {
  const data = loadSmartAlbums()
  const cleanName = typeof name === 'string' ? name.trim() : ''
  if (!cleanName) return data
  const album: SmartAlbum = {
    id: newId(),
    name: cleanName,
    filter: normalizeSmartFilter(JSON.parse(JSON.stringify(filter)) as IPhotoFilter),
    createdAt: new Date().toISOString(),
  }
  return save({ ...data, albums: [album, ...data.albums] })
}

export function deleteSmartAlbum(id: string): SmartAlbumsData {
  const data = loadSmartAlbums()
  return save({ ...data, albums: data.albums.filter(a => a.id !== id) })
}

export function renameSmartAlbum(id: string, name: string): SmartAlbumsData {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  if (!cleanName) return loadSmartAlbums()
  const data = loadSmartAlbums()
  return save({
    ...data,
    albums: data.albums.map(a => a.id === id ? { ...a, name: cleanName } : a),
  })
}

/** 命中天数（条目级「任一张命中即算这天」），不复制照片本体 */
export function smartHits(entries: PhotoEntry[], filter: IPhotoFilter): number {
  return filterPhotoEntries(entries, filter).length
}
