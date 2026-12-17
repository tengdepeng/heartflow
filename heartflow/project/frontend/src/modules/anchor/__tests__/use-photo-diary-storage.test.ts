import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { usePhotoDiaryStorage } from '../use-photo-diary-storage'
import type { usePhotoDiary, PhotoEntry } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function entry(date: string): PhotoEntry {
  return {
    id: `e-${date}`, date, images: ['img'], thumbs: ['thumb'], captions: [''],
    tags: [[]], edits: [null], favorites: [false], caption: '', audio: '', createdAt: date,
  } as unknown as PhotoEntry
}

function setup() {
  const entries = ref<PhotoEntry[]>([entry('2026-12-01')])
  const trash = ref([{ id: 't1', date: '2026-11-01' }, { id: 't2', date: '2026-11-02' }])
  let detailCall = 0
  const diary = {
    entries,
    trash,
    restoreTrashItem: vi.fn(() => true),
    purgeTrashItem: vi.fn(() => true),
    emptyTrash: vi.fn(),
    purgeDuplicates: vi.fn(() => 2),
    photoStorageDetail: vi.fn(() => ({ call: ++detailCall })),
  } as unknown as TDiaryApi
  const viewMode = ref<'month' | 'storage'>('month')
  const api = usePhotoDiaryStorage({ diary, getViewMode: () => viewMode.value })
  return { api, diary, entries, trash, viewMode }
}

describe('usePhotoDiaryStorage', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'confirm', { value: vi.fn(() => true), configurable: true, writable: true })
  })

  it('回收站派生：列表/计数直接取 diary.trash', () => {
    const { api, trash } = setup()
    expect(api.trashList.value).toBe(trash.value)
    expect(api.trashCount.value).toBe(2)
    expect(api.retentionDays.value).toBeGreaterThan(0)
  })

  it('恢复/永久删除/清空均透传 diary', async () => {
    const { api, diary } = setup()
    api.restoreTrash('t1')
    expect(diary.restoreTrashItem).toHaveBeenCalledWith('t1')
    api.purgeTrash('t2')
    expect(diary.purgeTrashItem).toHaveBeenCalledWith('t2')
    await api.emptyTrashAll()
    expect(diary.emptyTrash).toHaveBeenCalled()
  })

  it('清空前 confirm 取消则不调用 diary', async () => {
    const { api, diary } = setup()
    ;(window.confirm as ReturnType<typeof vi.fn>).mockReturnValue(false)
    await api.emptyTrashAll()
    expect(diary.emptyTrash).not.toHaveBeenCalled()
  })

  it('查重清理透传分组', () => {
    const { api, diary } = setup()
    const groups = [{ keep: 'a', items: ['b'] }] as never
    api.onPurgeDuplicates(groups)
    expect(diary.purgeDuplicates).toHaveBeenCalledWith(groups)
  })

  it('storageDetail 初始快照 + 进入 storage / entries/trash 变化时刷新', async () => {
    const { api, diary, entries, trash, viewMode } = setup()
    expect(api.storageDetail.value).toEqual({ call: 1 })
    expect(api.photoUsage.value).toBeDefined()
    // 非 storage 模式下数据变化不刷新
    entries.value = [...entries.value]
    trash.value = [...trash.value]
    await nextTick()
    expect(diary.photoStorageDetail).toHaveBeenCalledTimes(1)
    // 进入 storage 模式刷新
    viewMode.value = 'storage'
    await nextTick()
    expect(diary.photoStorageDetail).toHaveBeenCalledTimes(2)
    // storage 模式下 entries / trash 变化各刷一次
    entries.value = [...entries.value]
    await nextTick()
    expect(diary.photoStorageDetail).toHaveBeenCalledTimes(3)
    trash.value = [...trash.value]
    await nextTick()
    expect(diary.photoStorageDetail).toHaveBeenCalledTimes(4)
    // 手动刷新
    api.refreshStorageDetail()
    expect(diary.photoStorageDetail).toHaveBeenCalledTimes(5)
  })
})
