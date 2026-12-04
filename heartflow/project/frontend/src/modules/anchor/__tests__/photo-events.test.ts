// B5：事件 / 场景自动分组——默认关 + KV 归一化 + 确定性纯函数 + 索引局部更新
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import type { PhotoEntry } from '../photo-diary'
import type { PhotoPlaceLike } from '../photo-location'
import { loadPhotoSearch, upsertSearchDoc } from '../photo-search-index'
import {
  DEFAULT_PHOTO_EVENTS,
  PHOTO_EVENTS_KEY,
  groupPhotoEvents,
  loadPhotoEvents,
  normalizePhotoEvents,
  setPhotoEventGapDays,
  setPhotoEventsEnabled,
  syncEventToIndex,
} from '../photo-events'

function entry(date: string, patch: Partial<PhotoEntry> = {}): PhotoEntry {
  return {
    id: `e_${date}_${Math.random().toString(36).slice(2, 6)}`,
    date,
    images: patch.images ?? [`img-${date}`],
    thumbs: patch.thumbs ?? [`thumb-${date}`],
    captions: patch.captions ?? [''],
    tags: patch.tags ?? [[]],
    edits: patch.edits ?? [null],
    createdAt: '2026-12-01T00:00:00.000Z',
    ...patch,
  }
}

const places: PhotoPlaceLike[] = [{ id: 'p1', name: '西湖', city: '杭州' }]

beforeEach(() => clearAll())

describe('photo-events 开关与 KV 归一化', () => {
  it('默认关闭，maxGapDays 默认 3', () => {
    expect(loadPhotoEvents()).toEqual(DEFAULT_PHOTO_EVENTS)
    expect(loadPhotoEvents().enabled).toBe(false)
  })

  it('脏数据 fail-soft：enabled 只认 true，间隔必须 1..31 整数', () => {
    expect(normalizePhotoEvents(null)).toEqual({ version: 1, enabled: false, maxGapDays: 3 })
    expect(normalizePhotoEvents({ enabled: 1, maxGapDays: 0 })).toEqual({ version: 1, enabled: false, maxGapDays: 3 })
    expect(normalizePhotoEvents({ enabled: true, maxGapDays: 32 })).toEqual({ version: 1, enabled: true, maxGapDays: 3 })
    expect(normalizePhotoEvents({ enabled: true, maxGapDays: 2.5 })).toEqual({ version: 1, enabled: true, maxGapDays: 3 })
    expect(normalizePhotoEvents({ enabled: true, maxGapDays: 7 })).toEqual({ version: 1, enabled: true, maxGapDays: 7 })
  })

  it('setter 写独立 KV；开启不影响间隔，改间隔不影响开关', async () => {
    expect(setPhotoEventsEnabled(true)).toEqual({ version: 1, enabled: true, maxGapDays: 3 })
    expect(setPhotoEventGapDays(7)).toEqual({ version: 1, enabled: true, maxGapDays: 7 })
    expect(setPhotoEventsEnabled(false)).toEqual({ version: 1, enabled: false, maxGapDays: 7 })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string)
    expect(raw.kvStore[PHOTO_EVENTS_KEY]).toEqual({ version: 1, enabled: false, maxGapDays: 7 })
  })

  // 历史坑：存储写入有防抖，vi.resetModules() 前必须先 flushStorage()
  it('flush 后重载模块可从 KV 恢复配置', async () => {
    setPhotoEventsEnabled(true)
    setPhotoEventGapDays(5)
    await flushStorage()
    vi.resetModules()
    const core = await import('../../../engine/storage/core')
    core.invalidateCache()
    const fresh = await import('../photo-events')
    expect(fresh.loadPhotoEvents()).toEqual({ version: 1, enabled: true, maxGapDays: 5 })
  })
})

describe('groupPhotoEvents 纯函数', () => {
  it('同地点 + 邻近 → 1 组，地点名命名，封面取最近日期', () => {
    const groups = groupPhotoEvents([
      entry('2026-12-03', { locationId: 'p1', thumbs: ['t3'] }),
      entry('2026-12-01', { locationId: 'p1', thumbs: ['t1'] }),
    ], places, 3)
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      name: '西湖 · 杭州',
      reason: '同地点',
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      photoCount: 2,
      cover: { date: '2026-12-03', index: 0, thumb: 't3' },
    })
    expect(groups[0].entries.map(e => e.date)).toEqual(['2026-12-01', '2026-12-03'])
  })

  it('同标签 + 邻近 → 1 组，共同标签命名', () => {
    const groups = groupPhotoEvents([
      entry('2026-12-01', { tags: [['旅行']] }),
      entry('2026-12-02', { images: ['img-a', 'img-b'], tags: [['旅行', '海边'], ['海边']] }),
    ], [], 3)
    expect(groups).toHaveLength(1)
    expect(groups[0].reason).toBe('同标签')
    expect(groups[0].name).toBe('旅行')
    expect(groups[0].photoCount).toBe(3)
  })

  it('同地点 + 同标签 → reason 标记为两者', () => {
    const groups = groupPhotoEvents([
      entry('2026-12-01', { locationId: 'p1', tags: [['旅行']] }),
      entry('2026-12-02', { locationId: 'p1', tags: [['旅行']] }),
    ], places, 3)
    expect(groups).toHaveLength(1)
    expect(groups[0].reason).toBe('同地点 + 同标签')
    expect(groups[0].key).toBe('both:西湖 · 杭州:2026-12-01')
  })

  it('超过阈值不合并；单条孤立日记不成组', () => {
    expect(groupPhotoEvents([
      entry('2026-12-01', { locationId: 'p1' }),
      entry('2026-12-05', { locationId: 'p1' }),
    ], places, 3)).toEqual([])
    expect(groupPhotoEvents([entry('2026-12-01')], places, 3)).toEqual([])
    expect(groupPhotoEvents([], places, 3)).toEqual([])
  })

  it('不同地点且无共同标签不合并', () => {
    expect(groupPhotoEvents([
      entry('2026-12-01', { locationId: 'p1', tags: [['甲']] }),
      entry('2026-12-02', { locationId: 'p2', tags: [['乙']] }),
    ], places, 3)).toEqual([])
  })

  it('输出按 startDate 倒序 / name 兜底，输入顺序打乱结果不变', () => {
    const olderA = entry('2026-12-01', { tags: [['甲']] })
    const olderB = entry('2026-12-02', { tags: [['甲']] })
    const newerA = entry('2026-12-10', { tags: [['乙']] })
    const newerB = entry('2026-12-11', { tags: [['乙']] })
    const a = groupPhotoEvents([olderA, olderB, newerA, newerB], [], 3)
    const b = groupPhotoEvents([newerB, olderB, newerA, olderA], [], 3)
    expect(a.map(g => [g.name, g.startDate, g.key])).toEqual(b.map(g => [g.name, g.startDate, g.key]))
    expect(a.map(g => [g.startDate, g.name])).toEqual([
      ['2026-12-10', '乙'],
      ['2026-12-01', '甲'],
    ])
  })

  it('同名同日事件追加确定性序号，key 不冲突', () => {
    const a = entry('2026-12-01', { locationId: 'p1', locationName: '同城' })
    const b = entry('2026-12-02', { locationId: 'p1', locationName: '同城' })
    const c = entry('2026-12-01', { locationId: 'p2', locationName: '同城' })
    const d = entry('2026-12-02', { locationId: 'p2', locationName: '同城' })
    const groups = groupPhotoEvents([a, b, c, d], [], 3)
    expect(groups).toHaveLength(2)
    expect(groups[0].key).toBe('place:同城:2026-12-01')
    expect(groups[1].key).toBe('place:同城:2026-12-01:2')
    expect(new Set(groups.map(g => g.key)).size).toBe(2)
  })

  it('纯函数：不写 KV、不联网，也不修改输入数组', () => {
    const list = [entry('2026-12-01', { tags: [['旅行']] }), entry('2026-12-02', { tags: [['旅行']] })]
    const snapshot = JSON.stringify(list)
    groupPhotoEvents(list, places, 3)
    expect(JSON.stringify(list)).toBe(snapshot)
    expect(loadPhotoEvents()).toEqual(DEFAULT_PHOTO_EVENTS)
    expect(loadPhotoSearch().docs).toEqual([])
  })
})

describe('syncEventToIndex', () => {
  it('只写已存在文档，清空 event 且不破坏其它字段', () => {
    upsertSearchDoc({
      key: '2026-12-01#0',
      date: '2026-12-01',
      ocr: '门票',
      location: '西湖',
      tags: ['旅行'],
      attrs: ['蓝'],
      event: '旧事件',
    })
    const e = entry('2026-12-01', { images: ['i0', 'i1'], thumbs: ['t0', 't1'] })
    syncEventToIndex(e, '新事件')
    const docs = loadPhotoSearch().docs
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({
      key: '2026-12-01#0',
      event: '新事件',
      ocr: '门票',
      location: '西湖',
      tags: ['旅行'],
      attrs: ['蓝'],
    })
    syncEventToIndex(e, '')
    expect(loadPhotoSearch().docs[0].event).toBe('')
    expect(loadPhotoSearch().docs[0].ocr).toBe('门票')
  })
})
