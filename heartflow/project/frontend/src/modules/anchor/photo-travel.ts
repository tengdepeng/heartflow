// ============================================================
// B4 · 地点 / 旅行相册（派生视图，不复制照片）
// ------------------------------------------------------------
// 地点字段存在 PhotoEntry 本体（见 photo-location.ts），本模块只负责：
//   1. 默认关闭的独立开关（关闭时面板只显示开关，行为零变化）
//   2. 按地点分组出「旅行相册」——纯派生，不复制图片、不改原条目
//   3. 把地点名写进 C2 检索索引已存在的文档（没有文档就不凭空造）
// 零联网、零账号；坐标与名字都来自本地地图室或用户手填。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import type { PhotoEntry } from './photo-diary'
import {
  locationCoordOf,
  locationFieldsOf,
  locationLabelOf,
  travelKeyOf,
  type PhotoLatLng,
  type PhotoLocationFields,
  type PhotoPlaceLike,
} from './photo-location'
import { loadPhotoSearch, upsertSearchDoc } from './photo-search-index'

export const PHOTO_TRAVEL_KEY = 'hf:anchor:photo_travel'

export interface PhotoTravelData {
  version: 1
  enabled: boolean
}

export const DEFAULT_PHOTO_TRAVEL: PhotoTravelData = { version: 1, enabled: false }

export function normalizePhotoTravel(raw: unknown): PhotoTravelData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_TRAVEL }
  const d = raw as Partial<PhotoTravelData>
  return { version: 1, enabled: d.enabled === true }
}

export function loadPhotoTravel(): PhotoTravelData {
  return normalizePhotoTravel(getKV<PhotoTravelData | null>(PHOTO_TRAVEL_KEY, null))
}

export function setPhotoTravelEnabled(enabled: boolean): PhotoTravelData {
  const next = normalizePhotoTravel({ version: 1, enabled: enabled === true })
  setKV(PHOTO_TRAVEL_KEY, next)
  return next
}

/** 一本旅行相册：同一地点下的所有日记条目（按日期倒序） */
export interface TravelAlbum {
  key: string
  locationId?: string
  name: string
  city: string
  coord?: PhotoLatLng
  entries: PhotoEntry[]
  photoCount: number
  latestDate: string
  cover: { date: string; index: number; thumb: string } | null
}

/**
 * 按地点聚合。未指派的条目不进任何相册；同一地点的多条日记合并为一本。
 * 排序：最近到访日期倒序 → 地点名字符串序（保证确定性，不依赖 Map 插入顺序）。
 */
export function groupTravelAlbums(
  entries: PhotoEntry[],
  places: PhotoPlaceLike[] = [],
): TravelAlbum[] {
  const byKey = new Map<string, PhotoEntry[]>()
  const meta = new Map<string, PhotoLocationFields>()
  for (const e of entries) {
    const fields = locationFieldsOf(e)
    const key = travelKeyOf(fields)
    if (!key) continue
    const list = byKey.get(key) ?? []
    list.push(e)
    byKey.set(key, list)
    if (!meta.has(key) && fields) meta.set(key, fields)
  }

  const albums: TravelAlbum[] = []
  for (const [key, list] of byKey) {
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date))
    const first = sorted[0]
    const fields = meta.get(key)
    const place = fields?.locationId ? places.find(p => p.id === fields.locationId) : undefined
    const name = locationLabelOf(fields, places) || '未命名地点'
    const firstThumb = first.thumbs[0] || first.images[0] || ''
    albums.push({
      key,
      ...(fields?.locationId ? { locationId: fields.locationId } : {}),
      name,
      city: place?.city || '',
      coord: locationCoordOf(fields, places),
      entries: sorted,
      photoCount: sorted.reduce((n, e) => n + e.images.length, 0),
      latestDate: first.date,
      cover: firstThumb ? { date: first.date, index: 0, thumb: firstThumb } : null,
    })
  }
  return albums.sort((a, b) => b.latestDate.localeCompare(a.latestDate) || a.name.localeCompare(b.name))
}

/**
 * 地点名写入 C2 索引：只更新已存在的照片文档，不在索引里凭空造条目。
 * 清除地点时传空 fields，会把 location 置空；OCR / 标签 / 属性等字段全部保留。
 */
export function syncTravelLocationToIndex(
  entry: PhotoEntry,
  places: PhotoPlaceLike[] = [],
  // 不传第三参 = 继承条目当前地点；显式传 undefined = 清除地点
  fields?: PhotoLocationFields | undefined,
): void {
  const effective = arguments.length < 3 ? locationFieldsOf(entry) : fields
  const data = loadPhotoSearch()
  const existing = new Set(data.docs.map(d => d.key))
  const label = locationLabelOf(effective, places)
  for (let i = 0; i < entry.images.length; i++) {
    const key = `${entry.date}#${i}`
    if (existing.has(key)) upsertSearchDoc({ key, location: label })
  }
}
