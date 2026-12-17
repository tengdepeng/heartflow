import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed } from 'vue'
import { usePhotoDiaryBatch } from '../use-photo-diary-batch'
import type { usePhotoDiary } from '../photo-diary'
import type { PhotoEntry } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function makeEntry(date: string, images: string[]): PhotoEntry {
  return { date, images, tags: images.map(() => []), favorites: images.map(() => false), captions: images.map(() => ''), audio: '', createdAt: date } as unknown as PhotoEntry
}

function setup(corridor: { date: string; image: string; index: number }[] = []) {
  const getByDate = vi.fn((d: string) => entries.find(e => e.date === d))
  const trashImage = vi.fn()
  const setEntryAlbum = vi.fn()
  const setImageCaption = vi.fn()
  const entries = [makeEntry('2026-12-01', ['img1', 'img2']), makeEntry('2026-11-30', ['img3'])]
  const diary = { getByDate, trashImage, setEntryAlbum, setImageCaption } as unknown as TDiaryApi
  const corridorPhotos = computed(() => corridor)
  const api = usePhotoDiaryBatch(diary, () => corridorPhotos.value)
  return { api, diary, getByDate, trashImage, setEntryAlbum, setImageCaption, entries }
}

describe('usePhotoDiaryBatch', () => {
  beforeEach(() => {
    // jsdom 无 confirm；默认确认
    Object.defineProperty(window, 'confirm', { value: vi.fn(() => true), configurable: true })
  })

  describe('多选状态', () => {
    it('toggleMultiSelect 退出时清空选择', () => {
      const ctx = setup([{ date: '2026-12-01', image: 'img1', index: 0 }])
      ctx.api.toggleMultiSelect()
      expect(ctx.api.multiSelect.value).toBe(true)
      ctx.api.toggleSelect('2026-12-01', 'img1')
      expect(ctx.api.selectedCount.value).toBe(1)
      expect(ctx.api.isSelected('2026-12-01', 'img1')).toBe(true)
      ctx.api.toggleMultiSelect()
      expect(ctx.api.multiSelect.value).toBe(false)
      expect(ctx.api.selectedCount.value).toBe(0)
    })

    it('toggleSelect 同一张再点取消', () => {
      const ctx = setup()
      ctx.api.toggleSelect('2026-12-01', 'img1')
      ctx.api.toggleSelect('2026-12-01', 'img1')
      expect(ctx.api.selectedCount.value).toBe(0)
    })

    it('selectAllCorridor 选中全部长廊照片', () => {
      const ctx = setup([
        { date: '2026-12-01', image: 'img1', index: 0 },
        { date: '2026-11-30', image: 'img3', index: 0 },
      ])
      ctx.api.selectAllCorridor()
      expect(ctx.api.selectedCount.value).toBe(2)
      ctx.api.clearSelection()
      expect(ctx.api.selectedCount.value).toBe(0)
    })
  })

  describe('批量删除', () => {
    it('按日期归组后倒序删除，结束清空选择', async () => {
      const ctx = setup()
      ctx.api.toggleSelect('2026-12-01', 'img1')
      ctx.api.toggleSelect('2026-12-01', 'img2')
      await ctx.api.batchDelete()
      // e.images = ['img1','img2'] ⇒ 倒序索引 1 先删
      expect(ctx.trashImage.mock.calls.map(c => c[1])).toEqual([1, 0])
      expect(ctx.api.selectedCount.value).toBe(0)
    })

    it('用户取消确认时不删除', async () => {
      const ctx = setup()
      vi.mocked(window.confirm).mockReturnValueOnce(false)
      ctx.api.toggleSelect('2026-12-01', 'img1')
      await ctx.api.batchDelete()
      expect(ctx.trashImage).not.toHaveBeenCalled()
      expect(ctx.api.selectedCount.value).toBe(1)
    })

    it('空选择直接返回', async () => {
      const ctx = setup()
      await ctx.api.batchDelete()
      expect(window.confirm).not.toHaveBeenCalled()
    })
  })

  describe('批量归入相册与加说明', () => {
    it('归入相册按天去重', () => {
      const ctx = setup()
      ctx.api.toggleSelect('2026-12-01', 'img1')
      ctx.api.toggleSelect('2026-12-01', 'img2')
      ctx.api.selAlbumId.value = 'album-1'
      ctx.api.batchAssignAlbum()
      expect(ctx.setEntryAlbum).toHaveBeenCalledTimes(1)
      expect(ctx.setEntryAlbum).toHaveBeenCalledWith('2026-12-01', 'album-1')
      expect(ctx.api.selectedCount.value).toBe(0)
    })

    it('加说明按图写入并清空草稿', () => {
      const ctx = setup()
      ctx.api.toggleSelect('2026-12-01', 'img1')
      ctx.api.selCaptionText.value = '  好照片  '
      ctx.api.batchCaption()
      expect(ctx.setImageCaption).toHaveBeenCalledWith('2026-12-01', 0, '好照片')
      expect(ctx.api.selCaptionText.value).toBe('')
      expect(ctx.api.selectedCount.value).toBe(0)
    })

    it('空白说明不写入', () => {
      const ctx = setup()
      ctx.api.toggleSelect('2026-12-01', 'img1')
      ctx.api.selCaptionText.value = '   '
      ctx.api.batchCaption()
      expect(ctx.setImageCaption).not.toHaveBeenCalled()
    })
  })
})
