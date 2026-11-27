// ============================================================
// T5-4 · 收藏册置顶 / 排序 / 隐藏（开关 ui:album-custom-order 默认关）
// - sortAlbums 纯函数：关 ⇒ 原顺序逐字节不变；开 ⇒ pinned 优先 / order / hidden 过滤
// - loadAlbums fail-soft：旧相册无新字段照常工作
// - 写操作只动 album 元数据，PhotoEntry 六数组不变量不受影响
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import { flushStorage } from '../../../engine/storage/core'
import type { PhotoAlbum } from '../photo-diary'

function setup(kvStore: Record<string, any> = {}) {
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  return mock
}

const A = (id: string, patch: Partial<PhotoAlbum> = {}): PhotoAlbum => ({
  id,
  name: `相册${id}`,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...patch,
})

describe('T5-4 · sortAlbums 纯函数', () => {
  it('开关关 ⇒ 原顺序逐字节不变（含 hidden / pinned 项，不过滤不排序）', async () => {
    setup()
    const { sortAlbums } = await import('../photo-diary-analytics')
    const list = [A('a', { order: 5 }), A('b', { pinned: true, order: 9 }), A('c', { hidden: true, order: 0 })]
    const out = sortAlbums(list, false)
    expect(out.map(x => x.id)).toEqual(['a', 'b', 'c'])
    expect(out).not.toBe(list) // 非破坏性：返回新数组
    expect(list.map(x => x.id)).toEqual(['a', 'b', 'c']) // 入参未被改动
  })

  it('开关开 ⇒ hidden 过滤、pinned 优先、order 升序、createdAt 兜底', async () => {
    setup()
    const { sortAlbums } = await import('../photo-diary-analytics')
    const list = [
      A('plain-b', { order: 1 }),
      A('hidden', { order: 0, hidden: true }),
      A('pinned-z', { pinned: true, order: 9 }),
      A('plain-a', { order: 0 }),
      A('pinned-a', { pinned: true, order: 2 }),
      A('legacy', { createdAt: '2025-01-01T00:00:00.000Z' }), // order 缺省 ⇒ 排末尾
    ]
    expect(sortAlbums(list, true).map(x => x.id)).toEqual([
      'pinned-a', 'pinned-z', 'plain-a', 'plain-b', 'legacy',
    ])
    expect(list).toHaveLength(6) // 入参未被过滤改动
  })

  it('旧数据无 pinned/order/hidden ⇒ 开时仍全部可见、顺序按 createdAt 兜底', async () => {
    setup()
    const { sortAlbums } = await import('../photo-diary-analytics')
    const list = [
      A('older', { createdAt: '2025-01-01T00:00:00.000Z' }),
      A('newer', { createdAt: '2026-01-01T00:00:00.000Z' }),
    ]
    const out = sortAlbums(list, true)
    expect(out.map(x => x.id)).toEqual(['older', 'newer'])
    expect(out.every(x => x.hidden !== true)).toBe(true)
  })
})

describe('T5-4 · 数据层归一与写操作', () => {
  it('loadAlbums fail-soft：非法 pinned/hidden/order 归默认，旧相册无字段照常工作', async () => {
    setup({
      'hf:anchor:photo_albums': [
        { id: 'bad', name: '非法', pinned: 'yes', hidden: 1, order: 'oops' },
        { id: 'legacy', name: '旧相册', createdAt: '2025-01-01T00:00:00.000Z' },
        { id: 'ok', name: '正常', pinned: true, hidden: false, order: 3 },
        { name: '无 id' },
        null,
      ],
    })
    const { usePhotoDiary, PHOTO_ALBUMS_KEY } = await import('../photo-diary')
    const d = usePhotoDiary()
    d.load()
    const albums = d.albums.value
    expect(albums.map(a => a.id)).toEqual(['bad', 'legacy', 'ok'])
    expect(albums[0].pinned).toBe(false)
    expect(albums[0].hidden).toBe(false)
    expect(albums[0].order).toBe(Number.MAX_SAFE_INTEGER)
    expect(albums[1].order).toBe(Number.MAX_SAFE_INTEGER)
    expect(albums[2].pinned).toBe(true)
    expect(albums[2].order).toBe(3)
    // 未写回存储（零迁移）
    await flushStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_ALBUMS_KEY][0].pinned).toBe('yes')
  })

  it('setAlbumPinned / setAlbumHidden / moveAlbum 生效且越界返回 false', async () => {
    setup()
    const { usePhotoDiary } = await import('../photo-diary')
    const d = usePhotoDiary()
    d.load()
    const a1 = d.addAlbum('一')!
    const a2 = d.addAlbum('二')!
    const a3 = d.addAlbum('三')!
    expect(d.setAlbumPinned(a1.id, true)).toBe(true)
    expect(d.setAlbumHidden(a3.id, true)).toBe(true)
    expect(d.setAlbumPinned('不存在', true)).toBe(false)
    expect(d.setAlbumHidden('不存在', true)).toBe(false)
    expect(d.albums.value.find(a => a.id === a1.id)!.pinned).toBe(true)
    expect(d.albums.value.find(a => a.id === a3.id)!.hidden).toBe(true)

    // 初始数组（addAlbum 前插）：三 / 二 / 一；显式写入 order 0/1/2 固定序列
    d.albums.value.forEach((a, i) => { a.order = i })
    expect(d.moveAlbum(a2.id, 'up')).toBe(true)
    expect(d.albums.value.slice().sort((x, y) => x.order! - y.order!).map(a => a.id)).toEqual([a2.id, a3.id, a1.id])
    expect(d.moveAlbum('不存在', 'up')).toBe(false)
    await flushStorage()
  })

  it('相册元数据操作不触碰 PhotoEntry 六数组（不变量守恒）', async () => {
    const entry = {
      id: 'e1', date: '2026-06-01',
      images: ['IMG1', 'IMG2'], thumbs: ['TH1', 'TH2'], captions: ['c1', 'c2'],
      tags: [['t1'], []], edits: [null, null], favorites: [true, false],
    }
    setup({
      'hf:anchor:photo_diary': [entry],
      'hf:anchor:photo_albums': [{ id: 'al', name: '册', createdAt: '2026-01-01T00:00:00.000Z' }],
    })
    const { usePhotoDiary } = await import('../photo-diary')
    const d = usePhotoDiary()
    d.load()
    const before = JSON.stringify(d.getByDate('2026-06-01'))
    d.setAlbumPinned('al', true)
    d.setAlbumHidden('al', true)
    d.moveAlbum('al', 'up')
    expect(JSON.stringify(d.getByDate('2026-06-01'))).toBe(before)
    const e = d.getByDate('2026-06-01')!
    expect(e.images).toEqual(['IMG1', 'IMG2'])
    expect(e.thumbs).toEqual(['TH1', 'TH2'])
    expect(e.captions).toEqual(['c1', 'c2'])
    expect(e.tags).toEqual([['t1'], []])
    expect(e.edits).toEqual([null, null])
    expect(e.favorites).toEqual([true, false])
  })
})
