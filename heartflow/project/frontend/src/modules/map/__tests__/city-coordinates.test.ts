import { describe, it, expect } from 'vitest'
import {
  CITY_COORDS,
  lookupPlaceCoords,
  planCoordFill,
  applyCoordFill,
  fillMissingPlaceCoords,
} from '../city-coordinates'
import type { Place } from '../map'

function place(patch: Partial<Place> & Pick<Place, 'id' | 'name' | 'city'>): Place {
  return {
    type: 'city', note: '', visitCount: 1, at: '2026-12-13T00:00:00.000Z', _expanded: false,
    ...patch,
  }
}

describe('本地城市坐标解析', () => {
  it('精确城市名命中', () => {
    expect(lookupPlaceCoords({ name: '故宫', city: '北京' })?.coord).toEqual(CITY_COORDS['北京'])
    expect(lookupPlaceCoords({ name: '埃菲尔铁塔', city: '巴黎' })?.coord).toEqual(CITY_COORDS['巴黎'])
  })

  it('行政后缀与「中国」前缀命中，且来源标记为 city', () => {
    const r = lookupPlaceCoords({ name: '西湖', city: '杭州市西湖区' })
    expect(r?.coord).toEqual(CITY_COORDS['杭州'])
    expect(r?.source).toBe('city')
    expect(lookupPlaceCoords({ name: '长城', city: '中国北京' })?.coord).toEqual(CITY_COORDS['北京'])
  })

  it('城市为空时退回地点名，不做模糊包含误判', () => {
    expect(lookupPlaceCoords({ name: '东京', city: '' })?.coord).toEqual(CITY_COORDS['东京'])
    expect(lookupPlaceCoords({ name: '东京塔', city: '' })).toBeUndefined()
    expect(lookupPlaceCoords({ name: '南京东路', city: '' })).toBeUndefined()
    expect(lookupPlaceCoords({ name: '故宫', city: '火星' })).toBeUndefined()
  })
})

describe('批量补全地点坐标', () => {
  it('只补无坐标地点，已有坐标和手填值原样保留', () => {
    const places = [
      place({ id: 'a', name: '故宫', city: '北京' }),
      place({ id: 'b', name: '外滩', city: '上海', lng: 999, lat: 999, note: '手填坐标' }),
      place({ id: 'c', name: '某处', city: '火星' }),
      place({ id: 'd', name: '西湖', city: '杭州市西湖区' }),
    ]
    const { plan, places: next } = fillMissingPlaceCoords(places)
    expect(plan.located).toBe(1)
    expect(plan.matched.map(m => m.id)).toEqual(['a', 'd'])
    expect(plan.unmatched.map(m => m.id)).toEqual(['c'])
    expect(next.find(p => p.id === 'a')?.lng).toBe(CITY_COORDS['北京']!.lng)
    expect(next.find(p => p.id === 'b')?.note).toBe('手填坐标')
    expect(next.find(p => p.id === 'b')?.lng).toBe(999)
    expect(next.find(p => p.id === 'c')?.lng).toBeUndefined()
    expect(next.find(p => p.id === 'd')?.lat).toBe(CITY_COORDS['杭州']!.lat)
  })

  it('不改原数组、不复用被替换对象的引用', () => {
    const original = [place({ id: 'a', name: '故宫', city: '北京' }), place({ id: 'b', name: '外滩', city: '上海' })]
    const snapshot = JSON.parse(JSON.stringify(original))
    const { places: next } = fillMissingPlaceCoords(original)
    expect(original).toEqual(snapshot)
    expect(next[0]).not.toBe(original[0])
    expect(next[0]?._expanded).toBe(false)
    expect(next[1]?.visitCount).toBe(1)
  })

  it('只有一侧坐标时不猜、不覆盖，留给手填', () => {
    const p = place({ id: 'x', name: '故宫', city: '北京', lng: 116.4 })
    const plan = planCoordFill([p])
    expect(plan.matched).toHaveLength(0)
    expect(plan.unmatched.map(u => u.id)).toEqual(['x'])
    expect(applyCoordFill([p], plan)[0]).toBe(p)
  })

  it('被忽略的地点完全不参与预览统计，也不被补全', () => {
    const places = [
      place({ id: 'a', name: '故宫', city: '北京' }),
      place({ id: 'b', name: '火星站', city: '火星' }),
      place({ id: 'c', name: '西湖', city: '杭州', lng: 120.15, lat: 30.27 }),
    ]
    const plan = planCoordFill(places, ['b'])
    expect(plan.matched.map(m => m.id)).toEqual(['a'])
    expect(plan.unmatched).toEqual([])
    expect(plan.located).toBe(1)
    expect(applyCoordFill(places, plan).find(p => p.id === 'b')).toBe(places[1])
  })

  it('预览计划与确认应用分离，空计划不改变任何引用', () => {
    const p = place({ id: 'a', name: '故宫', city: '北京' })
    const plan = planCoordFill([p])
    expect(p.lng).toBeUndefined()
    expect(plan.matched[0]).toMatchObject({ id: 'a', source: 'city' })
    const applied = applyCoordFill([p], plan)
    expect(applied[0]?.lng).toBe(CITY_COORDS['北京']!.lng)
    const empty = planCoordFill(applied)
    expect(empty.matched).toHaveLength(0)
    expect(empty.located).toBe(1)
    expect(applyCoordFill(applied, empty)[0]).toBe(applied[0])
  })
})
