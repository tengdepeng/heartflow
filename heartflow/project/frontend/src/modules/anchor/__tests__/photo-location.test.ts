// B4：地点字段纯函数 + 旅行相册派生 + C2 索引同步
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  locationCoordOf,
  locationLabelOf,
  normalizePhotoLocation,
  travelKeyOf,
} from '../photo-location'
import {
  groupTravelAlbums,
  loadPhotoTravel,
  normalizePhotoTravel,
  setPhotoTravelEnabled,
  syncTravelLocationToIndex,
} from '../photo-travel'
import { loadPhotoSearch, rebuildFromEntries, searchPhotoIndex, setPhotoSearchEnabled, upsertSearchDoc } from '../photo-search-index'
import type { PhotoEntry } from '../photo-diary'

beforeEach(() => clearAll())

function entry(date: string, patch: Record<string, unknown> = {}): PhotoEntry {
  return {
    id: `e_${date}`,
    date,
    images: ['img0'],
    thumbs: ['thumb0'],
    captions: [''],
    tags: [],
    edits: [],
    createdAt: `${date}T00:00:00.000Z`,
    ...patch,
  } as PhotoEntry
}

const places = [
  { id: 'p1', name: '西湖', city: '杭州', lng: 120.15, lat: 30.25 },
  { id: 'p2', name: '故宫', city: '北京', lng: 116.39, lat: 39.91 },
]

describe('photo-location 归一化', () => {
  it('地图地点与坐标可保留，坐标四舍五入到 4 位', () => {
    const f = normalizePhotoLocation({
      locationId: 'p1', locationName: '西湖', latlng: { lng: 120.14999, lat: 30.25001 },
    })
    expect(f).toEqual({ locationId: 'p1', locationName: '西湖', latlng: { lng: 120.15, lat: 30.25 } })
    expect(travelKeyOf(f)).toBe('id:p1')
    expect(locationLabelOf(f, places)).toBe('西湖 · 杭州')
    expect(locationCoordOf(f, places)).toEqual({ lng: 120.15, lat: 30.25 })
  })

  it('只有名字不算地点；坐标非法整对丢弃；空补丁用于清除', () => {
    expect(normalizePhotoLocation({ locationName: '只有名字' })).toBeUndefined()
    expect(normalizePhotoLocation({ locationId: 'p1', latlng: { lng: 999, lat: 30 } }))
      .toEqual({ locationId: 'p1' })
    expect(normalizePhotoLocation({ latlng: { lng: 120, lat: 91 } })).toBeUndefined()
    expect(normalizePhotoLocation({ locationId: '', locationName: null, latlng: null })).toBeUndefined()
  })

  it('地图地点继承坐标；无坐标时展示名回退到 id', () => {
    expect(locationCoordOf(normalizePhotoLocation({ locationId: 'p1' }), places))
      .toEqual({ lng: 120.15, lat: 30.25 })
    expect(locationLabelOf(normalizePhotoLocation({ locationId: 'missing' }), places)).toBe('missing')
  })
})

describe('photo-travel 旅行相册', () => {
  it('开关默认关，脏数据 fail-soft', () => {
    expect(loadPhotoTravel()).toEqual({ version: 1, enabled: false })
    expect(normalizePhotoTravel({ enabled: 1 })).toEqual({ version: 1, enabled: false })
    expect(setPhotoTravelEnabled(true).enabled).toBe(true)
    expect(loadPhotoTravel().enabled).toBe(true)
  })

  it('按地点聚合：未指派不进册、同地点合并、按最近日期倒序', () => {
    const entries = [
      entry('2026-12-01', { locationId: 'p1' }),
      entry('2026-12-03', { locationId: 'p2', latlng: { lng: 116.39, lat: 39.91 } }),
      entry('2026-12-02', { locationId: 'p1' }),
      entry('2026-12-04'),
    ]
    const albums = groupTravelAlbums(entries, places)
    expect(albums).toHaveLength(2)
    expect(albums[0]).toMatchObject({ key: 'id:p2', name: '故宫 · 北京', photoCount: 1, latestDate: '2026-12-03' })
    expect(albums[1]).toMatchObject({ key: 'id:p1', name: '西湖 · 杭州', photoCount: 2, latestDate: '2026-12-02' })
    expect(albums[1].entries.map(e => e.date)).toEqual(['2026-12-02', '2026-12-01'])
    expect(albums[1].cover).toMatchObject({ date: '2026-12-02', index: 0 })
  })

  it('自定义坐标按四舍五入后的 key 聚合', () => {
    const albums = groupTravelAlbums([
      entry('2026-12-01', { locationName: '海边', latlng: { lng: 120.1, lat: 30.2 } }),
      entry('2026-12-02', { locationName: '海边', latlng: { lng: 120.10001, lat: 30.2 } }),
    ], places)
    expect(albums).toHaveLength(1)
    expect(albums[0].key).toBe('geo:30.2,120.1')
    expect(albums[0].name).toBe('海边')
  })

  it('地点写入 C2 索引：只更新已存在文档，保留 OCR 与标签', () => {
    const e = entry('2026-12-01', { locationId: 'p1' })
    rebuildFromEntries([e], [])
    setPhotoSearchEnabled(true)
    upsertSearchDoc({ key: '2026-12-01#0', ocr: '门票', attrs: ['蓝'] })
    syncTravelLocationToIndex(e, places)
    const data = loadPhotoSearch()
    expect(data.docs).toHaveLength(1)
    expect(data.docs[0]).toMatchObject({ location: '西湖 · 杭州', ocr: '门票', attrs: ['蓝'] })
    expect(searchPhotoIndex('西湖', data)).toHaveLength(1)

    syncTravelLocationToIndex(e, places, undefined)
    expect(loadPhotoSearch().docs[0]).toMatchObject({ location: '', ocr: '门票' })
  })
})
