// E4：轨迹回放纯函数——有效坐标、同日聚合、Haversine、停留天数/距离、
// 时间轴定位边界、空数据、确定性（乱序输入同结果）。
import { describe, expect, it } from 'vitest'
import {
  buildRouteSummary,
  buildRouteTimeline,
  haversineKm,
  normalizeRoutePoint,
  routePointAtDay,
  type RouteEntry,
  type RoutePlace,
} from '../photo-route-replay'

const BEIJING = { lat: 39.9042, lng: 116.4074 }
const SHANGHAI = { lat: 31.2304, lng: 121.4737 }
const PLACES: RoutePlace[] = [{ id: 'p_bj', name: '北京', city: '北京', lat: 39.9042, lng: 116.4074 }]

const entry = (date: string, patch: Partial<RouteEntry> = {}): RouteEntry => ({
  date, images: ['img'], ...patch,
})

describe('normalizeRoutePoint 有效性契约', () => {
  it('合法 latlng 纳入，坐标保留 4 位小数', () => {
    const p = normalizeRoutePoint(entry('2026-01-01', {
      latlng: { lat: 39.9042, lng: 116.4074 }, locationName: '北京',
    }))
    expect(p).toMatchObject({ date: '2026-01-01', name: '北京', lat: 39.9042, lng: 116.4074, photoCount: 1 })
  })

  it('越界坐标 / 半截坐标 / 非法日期 / 单独地点名一律丢弃', () => {
    expect(normalizeRoutePoint(entry('2026-01-01', { latlng: { lat: 91, lng: 0 } }))).toBeNull()
    expect(normalizeRoutePoint(entry('2026-01-01', { latlng: { lat: 0, lng: -181 } }))).toBeNull()
    expect(normalizeRoutePoint(entry('2026-01-01', { latlng: { lat: 1 } as never }))).toBeNull()
    expect(normalizeRoutePoint(entry('bad', { latlng: BEIJING }))).toBeNull()
    expect(normalizeRoutePoint(entry('2026-01-01', { locationName: '只有名字' }))).toBeNull()
    expect(normalizeRoutePoint(null)).toBeNull()
  })

  it('无 latlng 时可用 locationId 从地点表解析坐标；解析不到则丢弃', () => {
    const p = normalizeRoutePoint(entry('2026-01-01', { locationId: 'p_bj' }), PLACES)
    expect(p).toMatchObject({ name: '北京 · 北京', lat: 39.9042, lng: 116.4074 })
    expect(normalizeRoutePoint(entry('2026-01-02', { locationId: 'p_unknown' }), PLACES)).toBeNull()
    expect(normalizeRoutePoint(entry('2026-01-03', { locationId: 'p_bj' }), [])).toBeNull()
  })
})

describe('buildRouteTimeline 按日串点', () => {
  const entries = [
    entry('2026-01-03', { latlng: SHANGHAI, locationName: '上海', images: ['a', 'b'] }),
    entry('2026-01-01', { latlng: BEIJING, locationName: '北京', images: ['a'] }),
    entry('2026-01-03', { latlng: BEIJING, locationName: '北京', images: ['c'] }),
    entry('2026-01-02', { locationName: '无效地点' }), // 无坐标，丢弃
  ]

  it('日期升序；同日聚合成一停（首点坐标 + 照片数累加）', () => {
    const points = buildRouteTimeline(entries)
    expect(points.map(p => p.date)).toEqual(['2026-01-01', '2026-01-03'])
    expect(points[1].photoCount).toBe(3)
    expect(points[1].lat).toBe(39.9042) // 同日按稳定键排序，北京在首
  })

  it('确定性：乱序输入同结果，空输入返回空', () => {
    expect(buildRouteTimeline([...entries].reverse())).toEqual(buildRouteTimeline(entries))
    expect(buildRouteTimeline([])).toEqual([])
    expect(buildRouteTimeline(null as unknown as RouteEntry[])).toEqual([])
  })
})

describe('haversineKm 单位口径', () => {
  it('北京→上海 ≈ 1067.31 km，2 位小数确定值', () => {
    expect(haversineKm(BEIJING, SHANGHAI)).toBe(1067.31)
    expect(haversineKm(SHANGHAI, BEIJING)).toBe(1067.31)
  })

  it('同点 0，非法坐标 0，不产生 NaN', () => {
    expect(haversineKm(BEIJING, BEIJING)).toBe(0)
    expect(haversineKm({ lat: 999, lng: 0 }, BEIJING)).toBe(0)
    expect(haversineKm(null as never, BEIJING)).toBe(0)
  })
})

describe('buildRouteSummary 行程摘要', () => {
  it('地点去重、跨度含首尾、停留天数与距离累加', () => {
    const points = buildRouteTimeline([
      entry('2026-01-01', { latlng: BEIJING, locationName: '北京', images: ['a', 'b'] }),
      entry('2026-01-03', { latlng: SHANGHAI, locationName: '上海', images: ['c'] }),
      entry('2026-01-04', { latlng: SHANGHAI, locationName: '上海', images: ['d', 'e', 'f'] }),
    ])
    const s = buildRouteSummary(points)
    expect(s.stops).toEqual(['北京', '上海'])
    expect(s.startDate).toBe('2026-01-01')
    expect(s.endDate).toBe('2026-01-04')
    expect(s.spanDays).toBe(4)
    expect(s.photoCount).toBe(6)
    expect(s.stayDays).toEqual({ 北京: 1, 上海: 2 })
    expect(s.legs).toHaveLength(2)
    expect(s.legs[0]).toEqual({ from: '北京', to: '上海', km: 1067.31 })
    expect(s.legs[1].km).toBe(0)
    expect(s.totalDistanceKm).toBe(1067.31)
  })

  it('空 / 单点稳健', () => {
    expect(buildRouteSummary([])).toMatchObject({ stops: [], spanDays: 0, totalDistanceKm: 0 })
    const one = buildRouteTimeline([entry('2026-02-02', { latlng: BEIJING, locationName: '北京' })])
    const s = buildRouteSummary(one)
    expect(s.spanDays).toBe(1)
    expect(s.legs).toEqual([])
    expect(s.totalDistanceKm).toBe(0)
  })
})

describe('routePointAtDay 时间轴定位', () => {
  const points = buildRouteTimeline([
    entry('2026-01-01', { latlng: BEIJING, locationName: '北京' }),
    entry('2026-01-03', { latlng: SHANGHAI, locationName: '上海' }),
  ])
  it('命中当天 / 无该日回退最近前一点 / 早于首点 null / 晚于末点取末点', () => {
    expect(routePointAtDay(points, '2026-01-03')?.name).toBe('上海')
    expect(routePointAtDay(points, '2026-01-02')?.name).toBe('北京')
    expect(routePointAtDay(points, '2025-12-31')).toBeNull()
    expect(routePointAtDay(points, '2026-01-10')?.name).toBe('上海')
    expect(routePointAtDay(points, 'bad')).toBeNull()
    expect(routePointAtDay([], '2026-01-01')).toBeNull()
  })
})
