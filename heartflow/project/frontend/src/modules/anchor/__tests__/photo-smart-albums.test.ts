// C1：智能相册默认关、KV 归一化 / 增删改 / 筛选往返 / 命中天数
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import { setKV } from '../../../engine/storage/kv'
import type { PhotoEntry } from '../photo-diary'
import type { IPhotoFilter } from '../photo-diary-analytics'
import {
  DEFAULT_SMART_ALBUMS,
  PHOTO_SMART_ALBUMS_KEY,
  deleteSmartAlbum,
  loadSmartAlbums,
  normalizeSmartAlbums,
  renameSmartAlbum,
  saveSmartAlbum,
  setSmartAlbumsEnabled,
  smartHits,
} from '../photo-smart-albums'

function entry(date: string, caption: string, tags: string[]): PhotoEntry {
  return {
    id: `e_${date}`,
    date,
    images: ['img'],
    thumbs: ['thumb'],
    captions: [caption],
    tags: [tags],
    edits: [null],
    createdAt: '2026-12-01T00:00:00.000Z',
  }
}

const entries = [
  entry('2026-12-01', '海边日落', ['旅行', '海']),
  entry('2026-12-02', '公园散步', ['日常']),
  entry('2026-12-03', '海边早餐', ['旅行', '海']),
]

beforeEach(() => clearAll())

describe('photo-smart-albums 默认关与归一化', () => {
  it('默认关、零写入', () => {
    expect(loadSmartAlbums()).toEqual(DEFAULT_SMART_ALBUMS)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('fail-soft：非法 id / name / 重复 id / 非法 filter 字段被丢弃', () => {
    const n = normalizeSmartAlbums({
      enabled: 1,
      albums: [
        { id: 'a1', name: 'A', filter: { keyword: 5, tags: ['x', 2], dateFrom: 'bad', albumId: null, favoriteOnly: 'yes' } },
        { id: '', name: '跳过', filter: {} },
        { id: 'a1', name: '重复', filter: {} },
        { id: 'a2', name: '', filter: {} },
        null,
      ],
    })
    expect(n.enabled).toBe(false)
    expect(n.albums).toHaveLength(1)
    expect(n.albums[0].filter).toEqual({ albumId: null, tags: ['x'] })
  })
})

describe('增删改持久化与筛选往返', () => {
  it('保存 / 改名 / 删除均落 KV，filter 深拷贝不受外部改动影响', async () => {
    expect(setSmartAlbumsEnabled(true).enabled).toBe(true)
    const filter: IPhotoFilter = { keyword: '海边', tags: ['旅行'] }
    let data = saveSmartAlbum('海边旅行', filter)
    expect(data.albums).toHaveLength(1)
    const id = data.albums[0].id
    expect(data.albums[0].filter).toEqual(filter)

    // 调用方事后修改原对象，不应污染已存相册
    filter.keyword = '被改坏'
    expect(loadSmartAlbums().albums[0].filter.keyword).toBe('海边')

    data = renameSmartAlbum(id, '改名后')
    expect(loadSmartAlbums().albums[0].name).toBe('改名后')

    // 刷新模块实例后仍能恢复（先 flush 再 resetModules）
    await flushStorage()
    vi.resetModules()
    const fresh = await import('../photo-smart-albums')
    expect(fresh.loadSmartAlbums().albums[0]).toMatchObject({ id, name: '改名后' })
    // 当前模块的删除基于同一份 KV 快照，继续用静态 import 完成删除断言
    data = deleteSmartAlbum(id)
    expect(data.albums).toEqual([])
    expect(loadSmartAlbums().albums).toEqual([])
  })
})

describe('smartHits', () => {
  it('复用条目级筛选，返回命中天数且不复制照片', () => {
    expect(smartHits(entries, {})).toBe(3)
    expect(smartHits(entries, { keyword: '海边' })).toBe(2)
    expect(smartHits(entries, { tags: ['旅行', '海'] })).toBe(2)
    expect(smartHits(entries, { dateFrom: '2026-12-02', dateTo: '2026-12-02' })).toBe(1)
    expect(smartHits(entries, { keyword: '不存在' })).toBe(0)
  })

  it('持久化后的 filter 仍能正确命中', async () => {
    saveSmartAlbum('旅行', { tags: ['旅行'] })
    const album = loadSmartAlbums().albums[0]
    expect(smartHits(entries, album.filter)).toBe(2)
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_SMART_ALBUMS_KEY].albums[0].filter).toEqual({ tags: ['旅行'] })
  })
})

describe('脏存储韧性', () => {
  it('albums 被写脏成非数组 / 整个 KV 是垃圾值：默认空相册不抛', () => {
    setKV(PHOTO_SMART_ALBUMS_KEY, { version: 1, enabled: true, albums: 'not-array' })
    expect(loadSmartAlbums()).toEqual({ version: 1, enabled: true, albums: [] })
    setKV(PHOTO_SMART_ALBUMS_KEY, 'garbage')
    expect(loadSmartAlbums()).toEqual(DEFAULT_SMART_ALBUMS)
    setKV(PHOTO_SMART_ALBUMS_KEY, [1, 2, 3])
    expect(loadSmartAlbums()).toEqual(DEFAULT_SMART_ALBUMS)
    expect(() => saveSmartAlbum('新相册', {})).not.toThrow()
    expect(loadSmartAlbums().albums).toHaveLength(1)
  })

  it('filter 缺省字段归一为空对象，读取幂等且保存时整体洗白', async () => {
    setKV(PHOTO_SMART_ALBUMS_KEY, {
      version: 1,
      enabled: true,
      albums: [{ id: 'a1', name: '缺省', filter: { keyword: undefined, tags: null, favoriteOnly: 1 } }],
    })
    // 读取即时 fail-soft：非法字段被丢弃，不给 undefined 空壳
    const album = loadSmartAlbums().albums[0]
    expect(album.filter).toEqual({})
    expect(Object.keys(album.filter)).toEqual([])
    expect(smartHits(entries, album.filter)).toBe(3)
    expect(loadSmartAlbums().albums[0].filter).toEqual({}) // 幂等
    // 读操作不回写（避免读放大）；下一次 save 时整体归一化写回
    renameSmartAlbum('a1', '洗白后')
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_SMART_ALBUMS_KEY].albums[0].filter).toEqual({})
  })

  it('复杂 filter 全字段往返：tags/dateFrom/dateTo/favoriteOnly/albumId 逐字段保真', () => {
    const complex: IPhotoFilter = {
      keyword: '海边',
      tags: ['旅行', '海'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-19',
      favoriteOnly: true,
      albumId: 'alb_x',
    }
    saveSmartAlbum('复合', complex)
    const stored = loadSmartAlbums().albums[0].filter
    expect(stored).toEqual(complex)
    // 外部改动原对象不污染已存相册（深拷贝实证）
    complex.keyword = '改坏'
    complex.tags?.push('脏')
    expect(loadSmartAlbums().albums[0].filter.keyword).toBe('海边')
    expect(loadSmartAlbums().albums[0].filter.tags).toEqual(['旅行', '海'])
    expect(smartHits(entries, stored)).toBe(0) // favoriteOnly + albumId 组合下夹具无命中
  })
})
