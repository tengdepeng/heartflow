// ============================================================
// 地图室 · 本地城市经纬度表与「批量补全地点坐标」
// 完全离线：不联网、不请求地理编码服务、不上传任何地点数据。
// 只补「既无经度也无纬度」的地点；已有坐标（含手填）永不覆盖。
// ============================================================

import type { Place } from './map'

export interface Coord { lng: number; lat: number }

/** 内置城市经纬度（与 MapRoom 原有表一致，原样迁出以便复用/测试） */
export const CITY_COORDS: Record<string, Coord> = {
  '北京': { lng: 116.41, lat: 39.90 }, '上海': { lng: 121.47, lat: 31.23 }, '广州': { lng: 113.26, lat: 23.13 },
  '深圳': { lng: 114.06, lat: 22.54 }, '成都': { lng: 104.07, lat: 30.57 }, '杭州': { lng: 120.15, lat: 30.27 },
  '西安': { lng: 108.95, lat: 34.27 }, '重庆': { lng: 106.55, lat: 29.56 }, '武汉': { lng: 114.30, lat: 30.59 },
  '南京': { lng: 118.80, lat: 32.06 }, '天津': { lng: 117.20, lat: 39.13 }, '苏州': { lng: 120.62, lat: 31.32 },
  '厦门': { lng: 118.09, lat: 24.48 }, '昆明': { lng: 102.83, lat: 24.88 }, '哈尔滨': { lng: 126.53, lat: 45.80 },
  '拉萨': { lng: 91.14, lat: 29.65 }, '乌鲁木齐': { lng: 87.62, lat: 43.82 }, '香港': { lng: 114.17, lat: 22.32 },
  '台北': { lng: 121.56, lat: 25.03 }, '青岛': { lng: 120.38, lat: 36.07 }, '大连': { lng: 121.62, lat: 38.91 },
  '长沙': { lng: 112.94, lat: 28.23 },
  '东京': { lng: 139.69, lat: 35.69 }, '首尔': { lng: 126.98, lat: 37.57 }, '新加坡': { lng: 103.82, lat: 1.35 },
  '曼谷': { lng: 100.50, lat: 13.76 }, '巴黎': { lng: 2.35, lat: 48.86 }, '伦敦': { lng: -0.13, lat: 51.51 },
  '纽约': { lng: -74.01, lat: 40.71 }, '洛杉矶': { lng: -118.24, lat: 34.05 }, '旧金山': { lng: -122.42, lat: 37.77 },
  '悉尼': { lng: 151.21, lat: -33.87 }, '柏林': { lng: 13.40, lat: 52.52 }, '罗马': { lng: 12.50, lat: 41.90 },
  '迪拜': { lng: 55.27, lat: 25.20 }, '开普敦': { lng: 18.42, lat: -33.92 }, '里约': { lng: -43.17, lat: -22.91 },
  '莫斯科': { lng: 37.62, lat: 55.75 }, '多伦多': { lng: -79.38, lat: 43.65 }, '温哥华': { lng: -123.12, lat: 49.28 },
  '开罗': { lng: 31.24, lat: 30.04 },
}

/** 行政后缀首字：城市名后紧跟这些字才认作同一城市（避免「南京东路」误命中南京） */
const ADMIN_MARKERS = ['市', '区', '县', '省', '州', '盟', '地', '特', '自']

function normalize(s: string): string {
  return String(s || '').trim().replace(/[\s·・.,，、()（）]/g, '')
}

function coordOf(key: string): Coord {
  const c = CITY_COORDS[key]!
  return { lng: c.lng, lat: c.lat }
}

/** 按「城市 → 地点名」顺序解析坐标；只认精确名或行政后缀，不做模糊包含 */
export function lookupPlaceCoords(place: Pick<Place, 'city' | 'name'>): { coord: Coord; source: 'city' | 'name' } | undefined {
  const fields: Array<{ value: string; source: 'city' | 'name' }> = [
    { value: normalize(place.city), source: 'city' },
    { value: normalize(place.name), source: 'name' },
  ]
  for (const field of fields) {
    if (!field.value) continue
    let s = field.value
    if (s.startsWith('中国')) s = s.slice(2)
    if (CITY_COORDS[s]) return { coord: coordOf(s), source: field.source }
    for (const key of Object.keys(CITY_COORDS)) {
      if (!s.startsWith(key)) continue
      const rest = s.slice(key.length)
      if (rest.length > 0 && ADMIN_MARKERS.includes(rest[0]!)) {
        return { coord: coordOf(key), source: field.source }
      }
    }
  }
  return undefined
}

export function isLocatedCoord(v: number | undefined): v is number {
  return typeof v === 'number' && isFinite(v)
}

export interface CoordMatch {
  id: string
  name: string
  city: string
  lng: number
  lat: number
  source: 'city' | 'name'
}

export interface CoordUnmatched { id: string; name: string; city: string }

export interface CoordFillPlan {
  matched: CoordMatch[]
  unmatched: CoordUnmatched[]
  /** 已有坐标（含手填）的数量，永不参与补全 */
  located: number
}

/** 生成补全预览：不修改任何地点；被忽略的地点完全不参与统计 */
export function planCoordFill(places: readonly Place[], ignoredIds: readonly string[] = []): CoordFillPlan {
  const plan: CoordFillPlan = { matched: [], unmatched: [], located: 0 }
  for (const p of places) {
    if (ignoredIds.includes(p.id)) continue
    if (isLocatedCoord(p.lng) && isLocatedCoord(p.lat)) { plan.located++; continue }
    // 只有一侧有值 = 数据不完整，交还用户手填，不擅自覆盖/猜测
    if (p.lng !== undefined || p.lat !== undefined) { plan.unmatched.push({ id: p.id, name: p.name, city: p.city }); continue }
    const found = lookupPlaceCoords(p)
    if (found) plan.matched.push({ id: p.id, name: p.name, city: p.city, lng: found.coord.lng, lat: found.coord.lat, source: found.source })
    else plan.unmatched.push({ id: p.id, name: p.name, city: p.city })
  }
  return plan
}

/** 应用补全：返回新数组，仅替换命中的地点对象；其余引用与字段原样保留 */
export function applyCoordFill(places: readonly Place[], plan: CoordFillPlan): Place[] {
  const byId = new Map(plan.matched.map(m => [m.id, m]))
  return places.map(p => {
    const m = byId.get(p.id)
    if (!m) return p
    if ((isLocatedCoord(p.lng) && isLocatedCoord(p.lat))) return p
    return { ...p, lng: m.lng, lat: m.lat }
  })
}

/** 一步补全（单测/调用方便捷入口） */
export function fillMissingPlaceCoords(places: readonly Place[], ignoredIds: readonly string[] = []): { places: Place[]; plan: CoordFillPlan } {
  const plan = planCoordFill(places, ignoredIds)
  return { places: applyCoordFill(places, plan), plan }
}
