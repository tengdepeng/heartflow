// 书架卡数据测试（P3 · 默认关的底层数据）：只读本地、最多 3 本、进度钳制
import { describe, it, expect, beforeEach, vi } from 'vitest'

const hoisted = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return { store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (hoisted.store.has(k) ? hoisted.store.get(k) : d),
    setKV: (k: string, v: unknown) => void hoisted.store.set(k, v),
  },
}))

import { readWidgetShelf } from '../bookshelf'

function setBooks(books: unknown): void {
  hoisted.store.set('hf:reading:books', JSON.stringify(books))
}

describe('书架卡数据 readWidgetShelf', () => {
  beforeEach(() => hoisted.store.clear())

  it('无数据 / 坏 JSON → 空数组', () => {
    expect(readWidgetShelf()).toEqual([])
    hoisted.store.set('hf:reading:books', '{bad json')
    expect(readWidgetShelf()).toEqual([])
  })

  it('status=reading 优先，最多 3 本', () => {
    setBooks([
      { title: 'A', status: 'want_to_read', currentPage: 0, totalPages: 100 },
      { title: 'B1', status: 'reading', currentPage: 25, totalPages: 100 },
      { title: 'B2', status: 'reading', currentPage: 50, totalPages: 100 },
      { title: 'B3', status: 'reading', currentPage: 75, totalPages: 100 },
      { title: 'B4', status: 'reading', currentPage: 90, totalPages: 100 },
    ])
    const r = readWidgetShelf()
    expect(r.map(x => x.title)).toEqual(['B1', 'B2', 'B3'])
    expect(r.map(x => x.progress)).toEqual([25, 50, 75])
  })

  it('无 reading 时按顺序兜底；进度缺页数=0，越界钳制', () => {
    setBooks([
      { title: 'X', currentPage: 5 },
      { title: 'Y', currentPage: 150, totalPages: 100 },
      { title: '  ', currentPage: 10, totalPages: 100 },
      { title: 'Z', currentPage: -10, totalPages: 100 },
    ])
    const r = readWidgetShelf()
    expect(r).toEqual([
      { title: 'X', progress: 0 },
      { title: 'Y', progress: 100 },
      { title: 'Z', progress: 0 },
    ])
  })

  it('有 lastPosition 时以续读位置为准，不被遗留 currentPage 抬高', () => {
    setBooks([
      { title: '巨型书', status: 'reading', currentPage: 639303, lastPosition: 5, totalPages: 639351 },
    ])
    expect(readWidgetShelf()).toEqual([{ title: '巨型书', progress: 0 }])
  })
})
