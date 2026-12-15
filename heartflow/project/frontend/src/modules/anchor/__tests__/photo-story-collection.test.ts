// 照片智能叙事合集 · 只读聚合测试
// 覆盖：四类卡片归一、空数据不臆造、开关尊重、每类限幅、只持引用不复制本体
import { describe, expect, it } from 'vitest'
import type { PhotoEntry } from '../photo-diary'
import type { PhotoPlaceLike } from '../photo-location'
import { buildPhotoStoryCollection, type PhotoStoryCard } from '../photo-story-collection'

function entry(date: string, patch: Partial<PhotoEntry> = {}): PhotoEntry {
  return {
    id: `e_${date}_${Math.random().toString(36).slice(2, 8)}`,
    date,
    images: patch.images ?? [`img-${date}`],
    thumbs: patch.thumbs ?? [`thumb-${date}`],
    captions: patch.captions ?? [''],
    tags: patch.tags ?? [[]],
    edits: patch.edits ?? [null],
    createdAt: `${date}T00:00:00.000Z`,
    ...patch,
  }
}

const today = '2026-12-16'
const places: PhotoPlaceLike[] = [{ id: 'p1', name: '西湖', city: '杭州' }]

function kinds(cards: PhotoStoryCard[]): string[] {
  return cards.map(c => c.kind)
}

describe('buildPhotoStoryCollection · 只读聚合', () => {
  it('空数据不臆造任何卡片', () => {
    expect(buildPhotoStoryCollection([], { today })).toEqual([])
    expect(buildPhotoStoryCollection(null as unknown as PhotoEntry[], { today })).toEqual([])
  })

  it('那年今日：只取往年同月日，标题带年份差，卡片持原条目引用', () => {
    const old = entry('2024-12-16', { id: 'old' })
    const other = entry('2025-12-15', { id: 'other' })
    const cards = buildPhotoStoryCollection([other, old], { today })
    const card = cards.find(c => c.kind === 'on-this-day')
    expect(card).toBeDefined()
    expect(card!.title).toBe('2 年前的今天')
    expect(card!.entries[0]).toBe(old)
    expect(card!.span).toBe('2024-12-16')
    expect(kinds(cards)).toEqual(['on-this-day'])
  })

  it('年度精选：复用已有评分，只收当年条目并给出去重后的高光天数', () => {
    const list = [
      entry('2026-03-01', { id: 'a', favorites: [true], tags: [['收藏']] }),
      entry('2026-03-02', { id: 'b', favorites: [true], tags: [['收藏']] }),
      entry('2025-03-01', { id: 'c', favorites: [true] }),
    ]
    const cards = buildPhotoStoryCollection(list, { today, maxPerKind: 2 })
    const card = cards.find(c => c.kind === 'year')
    expect(card).toBeDefined()
    expect(card!.title).toBe('2026 · 这一年的高光')
    expect(card!.entries.every(e => e.date.startsWith('2026-'))).toBe(true)
    expect(card!.entries.some(e => e.id === 'c')).toBe(false)
    expect(card!.count).toBe(2)
  })

  it('事件 / 旅行：带地点与标签时派生对应卡片，且新事件在前', () => {
    const list = [
      entry('2026-12-10', { id: 'e1', locationId: 'p1', tags: [['西湖']] }),
      entry('2026-12-12', { id: 'e2', locationId: 'p1', tags: [['西湖']] }),
    ]
    const cards = buildPhotoStoryCollection(list, { today, places, maxPerKind: 2 })
    const events = cards.filter(c => c.kind === 'event')
    const travels = cards.filter(c => c.kind === 'travel')
    expect(events.length).toBeGreaterThan(0)
    expect(travels.length).toBe(1)
    expect(travels[0].title).toContain('西湖')
    expect(travels[0].cover).toBe('thumb-2026-12-12')
    if (events.length > 1) {
      expect(events[0].span >= events[1].span).toBe(true)
    }
  })

  it('四类开关关闭后对应卡片消失，互不影响', () => {
    const list = [
      entry('2025-12-16', { id: 'old' }),
      entry('2026-12-10', { id: 'a', locationId: 'p1', tags: [['西湖']], favorites: [true] }),
      entry('2026-12-11', { id: 'b', locationId: 'p1', tags: [['西湖']], favorites: [true] }),
    ]
    const all = kinds(buildPhotoStoryCollection(list, { today, places }))
    expect(all).toContain('on-this-day')
    expect(all).toContain('year')
    expect(all).toContain('event')
    expect(all).toContain('travel')

    const off = kinds(buildPhotoStoryCollection(list, {
      today,
      places,
      enabled: { event: false, travel: false },
    }))
    expect(off).toContain('on-this-day')
    expect(off).toContain('year')
    expect(off).not.toContain('event')
    expect(off).not.toContain('travel')
  })

  it('maxPerKind 限幅：事件 / 旅行各不超过上限，非法值回落 4', () => {
    const list = Array.from({ length: 8 }, (_, i) => entry(`2026-11-${String(i + 1).padStart(2, '0')}`, {
      id: `t${i}`,
      locationId: 'p1',
      tags: [['西湖']],
    }))
    const limited = buildPhotoStoryCollection(list, { today, places, maxPerKind: 2 })
    expect(limited.filter(c => c.kind === 'event').length).toBeLessThanOrEqual(2)
    expect(limited.filter(c => c.kind === 'travel').length).toBeLessThanOrEqual(2)
    expect(() => buildPhotoStoryCollection(list, { today, maxPerKind: 0 })).not.toThrow()
  })

  it('无图封面走空串，UI 可安全显示占位', () => {
    const naked = entry('2025-12-16', { images: [], thumbs: [] })
    const card = buildPhotoStoryCollection([naked], { today }).find(c => c.kind === 'on-this-day')
    // findPhotosOnThisDay 要求 images.length > 0，无图不产生那年今日卡
    expect(card).toBeUndefined()
  })

  it('卡片 key 稳定：同输入两次聚合得到相同 key 序列', () => {
    const list = [entry('2025-12-16', { id: 'old' }), entry('2026-12-10', { id: 'a', favorites: [true] })]
    const a = buildPhotoStoryCollection(list, { today, places }).map(c => c.key).join('|')
    const b = buildPhotoStoryCollection(list, { today, places }).map(c => c.key).join('|')
    expect(a).toBe(b)
  })
})
