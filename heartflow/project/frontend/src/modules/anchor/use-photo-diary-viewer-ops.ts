import type { usePhotoDiary, PhotoEntry } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface IViewerOpsDeps {
  diary: TDiaryApi
  viewer: { open: boolean; date: string; index: number }
  getViewerEntry: () => PhotoEntry | undefined
  viewerDetailOpen: { value: boolean }
  linkPickerOpen: { value: boolean }
  getResetViewerZoom: () => () => void
  emit: (payload: { date: string; index: number }) => void
}

/**
 * 照片日记面板「查看器开合 / 切图 / 单图操作」簇。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryViewerOps({
  diary, viewer, getViewerEntry, viewerDetailOpen, linkPickerOpen, getResetViewerZoom, emit,
}: IViewerOpsDeps) {
  function openViewer(d: string, i: number) {
    viewer.date = d
    viewer.index = i
    viewer.open = true
    getResetViewerZoom()()
  }
  function closeViewer() {
    viewer.open = false
    viewerDetailOpen.value = false
    linkPickerOpen.value = false
    getResetViewerZoom()()
  }

  /** 把当前查看的照片收入手札（不直接写锚点，交由宿主按时写入） */
  function sendToJournal(d: string, i: number) {
    emit({ date: d, index: i })
  }
  function step(delta: number) {
    const total = getViewerEntry()?.images.length ?? 0
    if (total < 2) return
    viewer.index = (viewer.index + delta + total) % total
    getResetViewerZoom()()
  }
  function shift(delta: number) {
    const to = viewer.index + delta
    if (diary.moveImage(viewer.date, viewer.index, to)) viewer.index = to
  }
  function removeCurrent() {
    const total = getViewerEntry()?.images.length ?? 0
    diary.trashImage(viewer.date, viewer.index)
    const left = total - 1
    if (left <= 0) closeViewer()
    else viewer.index = Math.min(viewer.index, left - 1)
  }
  function toggleViewerFavorite() {
    diary.toggleFavorite(viewer.date, viewer.index)
  }
  function onViewerCaption(e: Event) {
    const input = e.target as HTMLInputElement
    diary.setImageCaption(viewer.date, viewer.index, input.value)
  }
  function removeImage(d: string, index: number) {
    diary.trashImage(d, index)
  }

  return {
    openViewer, closeViewer, sendToJournal, step, shift,
    removeCurrent, toggleViewerFavorite, onViewerCaption, removeImage,
  }
}
