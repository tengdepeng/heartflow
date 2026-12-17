import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, reactive } from 'vue'
import { usePhotoDiaryAlbums } from '../use-photo-diary-albums'
import type { usePhotoDiary, PhotoEntry, PhotoAlbum } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

// vi.hoisted 在 import 之前执行，不能引用导入的 ref；普通 { value } 对象即可满足 composable 的读写
const hoisted = vi.hoisted(() => ({ orderEnabled: { value: false } as { value: boolean } }))

vi.mock('../anchor-feature-flags', () => ({
  useAlbumCustomOrder: () => ({ enabled: hoisted.orderEnabled }),
}))

function album(id: string, extra: Partial<PhotoAlbum> = {}): PhotoAlbum {
  return { id, name: id, createdAt: `2026-12-0${id.slice(-1)}`, ...extra }
}

function entry(date: string, albumId?: string): PhotoEntry {
  return {
    id: `e-${date}`, date, albumId, images: [`img-${date}`], thumbs: [`thumb-${date}`],
    captions: [''], tags: [[]], edits: [null], favorites: [false], caption: '',
    audio: '', createdAt: date,
  } as unknown as PhotoEntry
}

function setup() {
  hoisted.orderEnabled.value = false
  const albums = ref<PhotoAlbum[]>([album('a1'), album('a2')])
  const entries = ref<PhotoEntry[]>([entry('2026-12-01', 'a1'), entry('2026-11-05', 'a2'), entry('2026-10-02')])
  const diary = {
    albums,
    entries,
    getByDate: vi.fn((d: string) => entries.value.find(e => e.date === d)),
    addAlbum: vi.fn((name: string) => {
      const t = name.trim()
      if (!t) return null
      const a = album(`new-${t}`, { name: t })
      albums.value = [a, ...albums.value]
      return a
    }),
    renameAlbum: vi.fn(() => true),
    removeAlbum: vi.fn(() => true),
    setAlbumCover: vi.fn(() => true),
    setAlbumPinned: vi.fn(() => true),
    setEntryAlbum: vi.fn(() => true),
  } as unknown as TDiaryApi
  const viewMode = ref<'month' | 'album'>('month')
  const viewer = reactive({ open: false, date: '', index: 0 })
  const sortedEntries = ref<PhotoEntry[]>([...entries.value].sort((a, b) => b.date.localeCompare(a.date)))
  const filteredEntries = ref<PhotoEntry[]>(entries.value)
  const api = usePhotoDiaryAlbums({
    diary,
    getViewMode: () => viewMode.value,
    viewer,
    getSortedEntries: () => sortedEntries.value,
    getFilteredEntries: () => filteredEntries.value,
  })
  const e = { target: { value: 'a1' } } as unknown as Event
  return { api, diary, albums, viewMode, viewer, sortedEntries, filteredEntries, e }
}

describe('usePhotoDiaryAlbums', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // jsdom 不带 window.confirm；用普通函数占位（composable 只判返回值）
    Object.defineProperty(window, 'confirm', { value: vi.fn(() => true), configurable: true, writable: true })
  })

  it('初始状态：未选中相册、输入为空、开关关时可见集合保持原顺序', () => {
    const { api } = setup()
    expect(api.selectedAlbumId.value).toBeNull()
    expect(api.newAlbumName.value).toBe('')
    expect(api.renameAlbumName.value).toBe('')
    expect(api.visibleAlbums.value.map(a => a.id)).toEqual(['a1', 'a2'])
    expect(api.hiddenAlbums.value).toEqual([])
  })

  it('开关开：visibleAlbums 置顶优先且过滤隐藏，hiddenAlbums 给出隐藏项', () => {
    const { albums, api } = setup()
    albums.value = [
      album('a1'),
      album('a2', { pinned: true }),
      album('a3', { hidden: true }),
    ]
    hoisted.orderEnabled.value = true
    expect(api.visibleAlbums.value.map(a => a.id)).toEqual(['a2', 'a1'])
    expect(api.hiddenAlbums.value.map(a => a.id)).toEqual(['a3'])
  })

  it('albumList：自定义封面优先、否则回退首图，数量按照片计数', () => {
    const { albums, api } = setup()
    albums.value = [
      album('a1', { coverDate: '2026-12-01', coverIndex: 0 }),
      album('a2'),
    ]
    expect(api.albumList.value[0].cover).toBe('thumb-2026-12-01')
    expect(api.albumList.value[0].count).toBe(1)
    expect(api.albumList.value[1].cover).toBe('thumb-2026-11-05')
    // 自定义封面指向不存在的照片时回退首图
    albums.value = [album('a1', { coverDate: '2026-01-01', coverIndex: 0 })]
    expect(api.albumList.value[0].cover).toBe('thumb-2026-12-01')
  })

  it('visibleGroups：选中相册只显示该相册条目，否则按月全量', () => {
    const { api, viewMode } = setup()
    const all = api.visibleGroups.value
    expect(all.map(g => g.key)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(all[0].label).toBe('2026 年 12 月')
    api.selectedAlbumId.value = 'a2'
    viewMode.value = 'album'
    expect(api.visibleGroups.value.map(g => g.key)).toEqual(['2026-11'])
    viewMode.value = 'month'
    expect(api.visibleGroups.value.map(g => g.key)).toEqual(['2026-12', '2026-11', '2026-10'])
  })

  it('封面判定与设置：仅 album 模式且选中相册、当前图匹配时为 true', () => {
    const { api, diary, viewMode, viewer } = setup()
    api.selectedAlbumId.value = 'a1'
    viewMode.value = 'album'
    expect(api.isCurrentCover.value).toBe(false)
    viewer.date = '2026-12-01'
    viewer.index = 0
    expect(api.isCurrentCover.value).toBe(false)
    api.setCurrentAsCover()
    expect(diary.setAlbumCover).toHaveBeenCalledWith('a1', '2026-12-01', 0)
    api.clearAlbumCover()
    expect(diary.setAlbumCover).toHaveBeenCalledWith('a1', null, null)
  })

  it('openAlbum 同步选中与改名草稿', () => {
    const { api } = setup()
    api.openAlbum('a2')
    expect(api.selectedAlbumId.value).toBe('a2')
    expect(api.renameAlbumName.value).toBe('a2')
  })

  it('createAlbum：空名忽略、非空则清空输入并选中新相册', () => {
    const { api, diary } = setup()
    api.newAlbumName.value = '   '
    api.createAlbum()
    // 原行为：空名照样调用 store，由 store 内部 trim 后返回 null ⇒ 视图状态不变
    expect(diary.addAlbum).toHaveBeenCalledWith('   ')
    expect(api.selectedAlbumId.value).toBeNull()
    expect(api.newAlbumName.value).toBe('   ')
    api.newAlbumName.value = '旅行'
    api.createAlbum()
    expect(diary.addAlbum).toHaveBeenCalledWith('旅行')
    expect(api.newAlbumName.value).toBe('')
    expect(api.selectedAlbumId.value).toBe('new-旅行')
    expect(api.renameAlbumName.value).toBe('旅行')
  })

  it('重命名 / 删除 / 归入相册：删除取消不动数据，确认后清空选中', async () => {
    const { api, diary, e } = setup()
    api.selectedAlbumId.value = 'a1'
    api.renameAlbumName.value = '新名字'
    api.renameCurrentAlbum()
    expect(diary.renameAlbum).toHaveBeenCalledWith('a1', '新名字')
    api.onAssignAlbum(entry('2026-12-01'), e)
    expect(diary.setEntryAlbum).toHaveBeenCalledWith('2026-12-01', 'a1')
    ;(window.confirm as ReturnType<typeof vi.fn>).mockReturnValue(false)
    await api.deleteCurrentAlbum()
    expect(diary.removeAlbum).not.toHaveBeenCalled()
    ;(window.confirm as ReturnType<typeof vi.fn>).mockReturnValue(true)
    await api.deleteCurrentAlbum()
    expect(diary.removeAlbum).toHaveBeenCalledWith('a1')
    expect(api.selectedAlbumId.value).toBeNull()
    expect(api.renameAlbumName.value).toBe('')
  })

  it('toggleAlbumPin 取反传入的当前状态', () => {
    const { api, diary } = setup()
    api.toggleAlbumPin('a1', true)
    expect(diary.setAlbumPinned).toHaveBeenCalledWith('a1', false)
  })
})
