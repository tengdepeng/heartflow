import { describe, it, expect, vi } from 'vitest'
import { reactive, ref } from 'vue'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryViewerOps } from '../use-photo-diary-viewer-ops'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup(count = 3) {
  const viewer = reactive({ open: false, date: '2026-12-01', index: 0 })
  const viewerDetailOpen = ref(false)
  const linkPickerOpen = ref(false)
  const resetViewerZoom = vi.fn()
  const entry = { images: Array.from({ length: count }, (_, i) => `img${i}`) }
  const getByDate = vi.fn(() => entry)
  const moveImage = vi.fn(() => true)
  const trashImage = vi.fn()
  const toggleFavorite = vi.fn()
  const setImageCaption = vi.fn()
  const diary = { getByDate, moveImage, trashImage, toggleFavorite, setImageCaption } as unknown as TDiaryApi
  const send = vi.fn()
  const api = usePhotoDiaryViewerOps({
    diary, viewer, getViewerEntry: () => entry as any,
    viewerDetailOpen, linkPickerOpen,
    getResetViewerZoom: () => resetViewerZoom,
    emit: send,
  })
  return { api, viewer, viewerDetailOpen, linkPickerOpen, resetViewerZoom, getByDate, moveImage, trashImage, toggleFavorite, setImageCaption, send }
}

describe('usePhotoDiaryViewerOps', () => {
  it('openViewer 打开并复位缩放；closeViewer 一并关详情与关联', () => {
    const { api, viewer, viewerDetailOpen, linkPickerOpen, resetViewerZoom } = setup()
    viewerDetailOpen.value = true
    linkPickerOpen.value = true
    api.openViewer('2026-12-05', 2)
    expect(viewer).toMatchObject({ open: true, date: '2026-12-05', index: 2 })
    expect(resetViewerZoom).toHaveBeenCalled()
    api.closeViewer()
    expect(viewer.open).toBe(false)
    expect(viewerDetailOpen.value).toBe(false)
    expect(linkPickerOpen.value).toBe(false)
  })

  it('step 循环切图并复位；总数不足 2 不动', () => {
    const { api, viewer, resetViewerZoom } = setup(3)
    api.step(1)
    expect(viewer.index).toBe(1)
    api.step(-1)
    expect(viewer.index).toBe(0)
    api.step(-1)
    expect(viewer.index).toBe(2)
    expect(resetViewerZoom).toHaveBeenCalledTimes(3)
    const one = setup(1)
    one.api.step(1)
    expect(one.viewer.index).toBe(0)
  })

  it('shift 移动图片并跟随下标', () => {
    const { api, viewer, moveImage } = setup()
    api.shift(1)
    expect(moveImage).toHaveBeenCalledWith('2026-12-01', 0, 1)
    expect(viewer.index).toBe(1)
  })

  it('removeCurrent 删空后关闭查看器，否则修正下标', () => {
    const { api, viewer, trashImage } = setup(3)
    viewer.index = 2
    api.removeCurrent()
    expect(trashImage).toHaveBeenCalledWith('2026-12-01', 2)
    expect(viewer.index).toBe(1)
    const one = setup(1)
    one.api.removeCurrent()
    expect(one.viewer.open).toBe(false)
  })

  it('toggleViewerFavorite / onViewerCaption / removeImage / sendToJournal 透传', () => {
    const { api, toggleFavorite, setImageCaption, trashImage, send } = setup()
    api.toggleViewerFavorite()
    expect(toggleFavorite).toHaveBeenCalledWith('2026-12-01', 0)
    api.onViewerCaption({ target: { value: '新说明' } } as unknown as Event)
    expect(setImageCaption).toHaveBeenCalledWith('2026-12-01', 0, '新说明')
    api.removeImage('2026-12-02', 1)
    expect(trashImage).toHaveBeenCalledWith('2026-12-02', 1)
    api.sendToJournal('2026-12-01', 0)
    expect(send).toHaveBeenCalledWith({ date: '2026-12-01', index: 0 })
  })
})
