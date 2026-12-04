// ============================================================
// E4 · 地图轨迹回放（纯函数层，零 DOM / 零 KV / 零 IO / 零网络）
// ------------------------------------------------------------
// 只纳入「有有效坐标」的点位：latlng 成对合法，或 locationId 能在地点表里
// 解析出合法坐标。单独 locationName 不构成有效地点（与 photo-location.ts:76 同契约）。
// 同日多点聚合为一停：先按 (locationId|name|坐标) 字典序稳定排序，取首点的
// 坐标/名称，照片数累加 ⇒ 与输入顺序无关。
// Haversine 平均地球半径 6371.0088 km，结果用 toFixed(2) 后 Number() 归一，
// 口径确定（不是 Math.round 隐式口径）；距离累加在最后统一保留 2 位。
// ============================================================

export interface RouteLatLng { lat: number; lng: number }

/** E4 只需要最小结构，不 import photo-diary.ts（运行时零依赖） */
export interface RouteEntry {
  date: string
  locationId?: string
  locationName?: string
  latlng?: RouteLatLng
  images?: readonly unknown[]
}

/** 地点表最小结构（与 PhotoPlaceLike 兼容，结构类型避免运行时依赖） */
export interface RoutePlace {
  id: string
  name: string
  city?: string
  lat?: number
  lng?: number
}

export interface RoutePoint {
  date: string
  name: string
  lat: number
  lng: number
  photoCount: number
  locationId: string
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000
const EARTH_RADIUS_KM = 6371.0088

function isCoord(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isFinite(raw)
}
function validPair(raw: unknown): RouteLatLng | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Partial<RouteLatLng>
  if (!isCoord(p.lat) || !isCoord(p.lng)) return null
  if (p.lat < -90 || p.lat > 90 || p.lng < -180 || p.lng > 180) return null
  return { lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 }
}

/**
 * 单条 → 轨迹点。无有效坐标返回 null。
 * 地点名口径：地图地点（name[·city]）→ 自定义名 → locationId → 坐标串。
 */
export function normalizeRoutePoint(
  entry: RouteEntry | null | undefined,
  places: readonly RoutePlace[] = [],
): RoutePoint | null {
  if (!entry || typeof entry.date !== 'string' || !DATE_RE.test(entry.date)) return null
  const locationId = typeof entry.locationId === 'string' ? entry.locationId.trim() : ''
  let coord = validPair(entry.latlng)
  let place: RoutePlace | undefined
  if (!coord && locationId) {
    place = (places ?? []).find(p => p && p.id === locationId)
    if (place) coord = validPair({ lat: place.lat, lng: place.lng })
  }
  if (!coord) return null

  let name = ''
  if (place) name = place.city ? `${place.name} · ${place.city}` : place.name
  if (!name && typeof entry.locationName === 'string' && entry.locationName.trim()) name = entry.locationName.trim()
  if (!name && locationId) name = locationId
  if (!name) name = `${coord.lat}, ${coord.lng}`

  return {
    date: entry.date,
    name,
    lat: coord.lat,
    lng: coord.lng,
    photoCount: Array.isArray(entry.images) ? entry.images.length : 0,
    locationId,
  }
}

/** 同日聚合稳定排序键（与输入顺序无关） */
function stableKey(p: RoutePoint): string {
  return `${p.locationId}|${p.name}|${p.lat},${p.lng}`
}

/** 按日期升序串点；同日聚合成一停（首点坐标/名 + 照片数累加） */
export function buildRouteTimeline(
  entries: readonly RouteEntry[],
  places: readonly RoutePlace[] = [],
): RoutePoint[] {
  if (!Array.isArray(entries)) return []
  const points: RoutePoint[] = []
  for (const entry of entries) {
    const p = normalizeRoutePoint(entry, places)
    if (p) points.push(p)
  }
  points.sort((a, b) => a.date.localeCompare(b.date) || stableKey(a).localeCompare(stableKey(b)))
  const out: RoutePoint[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && last.date === p.date) {
      // 同日：保留已排序的首点坐标与名称，仅累加照片数
      last.photoCount += p.photoCount
      continue
    }
    out.push({ ...p })
  }
  return out
}

/** Haversine 大圆距离（km，保留 2 位小数）；非法坐标返回 0 */
export function haversineKm(a: RouteLatLng, b: RouteLatLng): number {
  const pa = validPair(a)
  const pb = validPair(b)
  if (!pa || !pb) return 0
  const rad = (d: number): number => (d * Math.PI) / 180
  const dLat = rad(pb.lat - pa.lat)
  const dLng = rad(pb.lng - pa.lng)
  const lat1 = rad(pa.lat)
  const lat2 = rad(pb.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  const km = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
  return Number(km.toFixed(2))
}

export interface RouteLeg {
  from: string
  to: string
  km: number
}

export interface RouteSummary {
  stops: string[]
  startDate: string
  endDate: string
  spanDays: number
  photoCount: number
  /** 地点名 → 停留天数（按去重日期计） */
  stayDays: Record<string, number>
  totalDistanceKm: number
  legs: RouteLeg[]
}

/** 空摘要（无点时全 0 / 空串） */
function emptySummary(): RouteSummary {
  return {
    stops: [], startDate: '', endDate: '', spanDays: 0, photoCount: 0,
    stayDays: {}, totalDistanceKm: 0, legs: [],
  }
}

/** 行程摘要：地点去重按名称（大小写不敏感），停留天数按去重日期 */
export function buildRouteSummary(points: readonly RoutePoint[]): RouteSummary {
  if (!Array.isArray(points) || !points.length) return emptySummary()
  const list = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const stops: string[] = []
  const stopKeys = new Set<string>()
  const stayDays: Record<string, number> = Object.create(null) as Record<string, number>
  const seenStay = new Set<string>()
  let photoCount = 0
  for (const p of list) {
    const key = p.name.toLowerCase()
    if (!stopKeys.has(key)) { stopKeys.add(key); stops.push(p.name); stayDays[p.name] = 0 }
    const stayKey = `${key}@${p.date}`
    if (!seenStay.has(stayKey)) { seenStay.add(stayKey); stayDays[p.name] += 1 }
    photoCount += Math.max(0, p.photoCount)
  }
  const legs: RouteLeg[] = []
  let rawTotal = 0
  for (let i = 1; i < list.length; i++) {
    const km = haversineKm(list[i - 1], list[i])
    rawTotal += km
    legs.push({ from: list[i - 1].name, to: list[i].name, km })
  }
  const startMs = Date.UTC(
    Number(list[0].date.slice(0, 4)), Number(list[0].date.slice(5, 7)) - 1, Number(list[0].date.slice(8, 10)),
  )
  const endMs = Date.UTC(
    Number(list[list.length - 1].date.slice(0, 4)),
    Number(list[list.length - 1].date.slice(5, 7)) - 1,
    Number(list[list.length - 1].date.slice(8, 10)),
  )
  return {
    stops,
    startDate: list[0].date,
    endDate: list[list.length - 1].date,
    spanDays: Math.round((endMs - startMs) / MS_PER_DAY) + 1,
    photoCount,
    stayDays,
    totalDistanceKm: Number(rawTotal.toFixed(2)),
    legs,
  }
}

/**
 * 时间轴定位：命中当天返回该点；否则返回最近的前一天点位；
 * 早于首点或空列表返回 null。（滑块不会跳到未来点）
 */
export function routePointAtDay(
  points: readonly RoutePoint[],
  dayKey: string,
): RoutePoint | null {
  if (!Array.isArray(points) || !points.length || !DATE_RE.test(dayKey)) return null
  const list = [...points].sort((a, b) => a.date.localeCompare(b.date))
  let found: RoutePoint | null = null
  for (const p of list) {
    if (p.date === dayKey) return p
    if (p.date < dayKey) found = p
    else break
  }
  return found
}
