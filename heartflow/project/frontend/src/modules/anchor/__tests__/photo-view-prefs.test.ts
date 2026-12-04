// B1：视图顺序 / 默认视图记忆——默认关、fail-soft、深拷贝与持久化
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_VIEW_PREFS,
  PHOTO_VIEW_PREFS_KEY,
  loadPhotoViewPrefs,
  normalizePhotoViewPrefs,
  reorderViewMode,
  setPhotoViewDefault,
  setPhotoViewEnabled,
  setPhotoViewOrder,
} from '../photo-view-prefs'

beforeEach(() => clearAll())

describe('photo-view-prefs 默认关与归一化', () => {
  it('默认关：顺序为 11 项原始序，默认视图 month，零写入', () => {
    expect(loadPhotoViewPrefs()).toEqual(DEFAULT_PHOTO_VIEW_PREFS)
    expect(DEFAULT_PHOTO_VIEW_PREFS.order).toHaveLength(11)
    expect(loadPhotoViewPrefs().defaultView).toBe('month')
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('fail-soft：非数组 / 非法 mode / 重复 / 缺失全部修正', () => {
    const a = normalizePhotoViewPrefs({ enabled: 1, order: 'bad', defaultView: 'trash' })
    expect(a.enabled).toBe(false)
    expect(a.order).toEqual([...DEFAULT_PHOTO_VIEW_PREFS.order])
    expect(a.defaultView).toBe('month')

    const b = normalizePhotoViewPrefs({
      enabled: true,
      order: ['stats', 'stats', 'bogus', 'album', 'month'],
      defaultView: 'stats',
    })
    expect(b.enabled).toBe(true)
    expect(b.defaultView).toBe('stats')
    expect(b.order).toEqual([
      'stats', 'album', 'month',
      'corridor', 'calendar', 'map', 'favorites', 'daily', 'tags', 'dupes', 'storage',
    ])
    expect(new Set(b.order).size).toBe(11)
  })
})

describe('reorderViewMode', () => {
  it('移动且不改入参，越界原样返回', () => {
    const source = ['a', 'b', 'c', 'd']
    expect(reorderViewMode(source, 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(source).toEqual(['a', 'b', 'c', 'd'])
    expect(reorderViewMode(source, -1, 2)).toEqual(source)
    expect(reorderViewMode(source, 1, 99)).toEqual(source)
    expect(reorderViewMode(source, 1, 1)).toEqual(source)
  })
})

describe('CRUD 持久化与深拷贝', () => {
  it('开关 / 顺序 / 默认视图各自独立持久化，外部数组改动不污染 KV', async () => {
    setPhotoViewEnabled(true)
    const order = ['storage', ...DEFAULT_PHOTO_VIEW_PREFS.order.filter(m => m !== 'storage')]
    setPhotoViewOrder(order)
    setPhotoViewDefault('storage')
    const saved = loadPhotoViewPrefs()
    expect(saved).toMatchObject({ enabled: true, defaultView: 'storage' })
    expect(saved.order[0]).toBe('storage')

    order[0] = 'corridor' // 外部改动不影响已存副本
    expect(loadPhotoViewPrefs().order[0]).toBe('storage')

    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_VIEW_PREFS_KEY]).toMatchObject({ enabled: true, defaultView: 'storage' })

    expect(setPhotoViewDefault('bogus').defaultView).toBe('month')
    expect(loadPhotoViewPrefs().defaultView).toBe('month')
    expect(loadPhotoViewPrefs().order[0]).toBe('storage')
  })
})
