// ============================================================
// B4 · 照片地点字段（纯函数叶子模块）
// ------------------------------------------------------------
// 地点是 PhotoEntry 的可选字段，不另建「照片副本表」：
//   - locationId   指向地图室地点（Place.id），有名字与城市
//   - locationName 自定义地点名（无地图地点时手写）
//   - latlng       经纬度，地图室地点自动继承，也可手填
//
// 本模块只做归一化、分组 key 和展示名推导；没有任何 IO、没有网络。
// 被 photo-diary.ts（落盘/回收站）与 photo-travel.ts（旅行相册 UI）共用，
// 放在叶子层避免两者互相 import 成环。
// ============================================================

export interface PhotoLatLng {
  lng: number
  lat: number
}

/** 用户可提交的地点补丁；null / 空串表示清除该字段 */
export interface PhotoLocationPatch {
  locationId?: string | null
  locationName?: string | null
  latlng?: PhotoLatLng | null
}

/** 真正落盘的三字段（全空时不产生对象，避免给普通条目塞空壳） */
export interface PhotoLocationFields {
  locationId?: string
  locationName?: string
  latlng?: PhotoLatLng
}

/** 展示地点所需的最小地点形状（结构类型，避免依赖地图 store 的运行时模块） */
export interface PhotoPlaceLike {
  id: string
  name: string
  city?: string
  lng?: number
  lat?: number
}

function cleanStr(v: unknown): string {
  return typeof v === 'string' && v.trim() ? v.trim() : ''
}

function cleanCoord(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  return v
}

/**
 * 归一化地点补丁。
 * - 经纬度必须成对且落在合法范围，否则整对丢弃（不接受半截坐标）
 * - 经纬度只保留 4 位小数（≈11m），避免浮点尾数造成分组 key 抖动
 * - 没有地图地点 id 也没有坐标时，单独的名字不构成有效地点（拒绝半截数据）
 */
export function normalizePhotoLocation(raw: unknown): PhotoLocationFields | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const locationId = cleanStr(r.locationId)
  const locationName = cleanStr(r.locationName)
  const rawLatLng = r.latlng && typeof r.latlng === 'object'
    ? (r.latlng as Record<string, unknown>)
    : null
  const rawLat = rawLatLng ? rawLatLng.lat : (r as Record<string, unknown>).lat
  const rawLng = rawLatLng ? rawLatLng.lng : (r as Record<string, unknown>).lng
  const lat = cleanCoord(rawLat)
  const lng = cleanCoord(rawLng)
  const hasPair = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  const latlng: PhotoLatLng | undefined = hasPair
    ? { lat: Math.round((lat as number) * 1e4) / 1e4, lng: Math.round((lng as number) * 1e4) / 1e4 }
    : undefined

  // 显式清除：字段都是 null / 空串 ⇒ undefined，由调用方展开时覆盖旧值
  if (!locationId && !locationName && !latlng) return undefined
  if (!locationId && !latlng) return undefined

  return {
    ...(locationId ? { locationId } : {}),
    ...(locationName ? { locationName } : {}),
    ...(latlng ? { latlng } : {}),
  }
}

/** 从任意条目/回收站对象上取有效地点；无效返回 undefined */
export function locationFieldsOf(raw: unknown): PhotoLocationFields | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const latlngRaw = r.latlng && typeof r.latlng === 'object' ? r.latlng : undefined
  return normalizePhotoLocation({
    locationId: r.locationId,
    locationName: r.locationName,
    latlng: latlngRaw,
  })
}

/** 地点分组 key：地图地点 id 优先，其次四舍五入后的坐标；无地点返回空串 */
export function travelKeyOf(fields: PhotoLocationFields | undefined): string {
  if (!fields) return ''
  if (fields.locationId) return `id:${fields.locationId}`
  if (fields.latlng) return `geo:${fields.latlng.lat},${fields.latlng.lng}`
  return ''
}

/** 地点展示名：地图地点 → 自定义名 → 坐标串 */
export function locationLabelOf(
  fields: PhotoLocationFields | undefined,
  places: PhotoPlaceLike[] = [],
): string {
  if (!fields) return ''
  if (fields.locationId) {
    const p = places.find(x => x.id === fields.locationId)
    if (p) return p.city ? `${p.name} · ${p.city}` : p.name
    return fields.locationName || fields.locationId
  }
  if (fields.locationName) return fields.locationName
  if (fields.latlng) return `${fields.latlng.lat}, ${fields.latlng.lng}`
  return ''
}

/** 坐标展示：给地图地点补坐标、给自定义地点回显 */
export function locationCoordOf(
  fields: PhotoLocationFields | undefined,
  places: PhotoPlaceLike[] = [],
): PhotoLatLng | undefined {
  if (!fields) return undefined
  if (fields.latlng) return fields.latlng
  if (fields.locationId) {
    const p = places.find(x => x.id === fields.locationId)
    if (p && typeof p.lng === 'number' && typeof p.lat === 'number') {
      return { lng: p.lng, lat: p.lat }
    }
  }
  return undefined
}
