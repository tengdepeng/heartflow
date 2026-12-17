import { computed, ref } from 'vue'
import { askConfirm } from '../../composables/useConfirm'
import type { usePhotoDiary } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

interface ICorridorPhoto {
  date: string
  image: string
  index: number
}

/**
 * 照片日记面板「批量操作（多选；长廊视图）」逻辑。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * corridorPhotos 为后置声明，以 getter 注入避免 TDZ。
 */
export function usePhotoDiaryBatch(
  diary: TDiaryApi,
  getCorridorPhotos: () => ICorridorPhoto[],
) {
  const multiSelect = ref(false)
  const selectedKeys = ref<Set<string>>(new Set())
  const selCaptionText = ref('')
  const selAlbumId = ref('')

  function selKey(date: string, image: string): string {
    return `${date}::${image}`
  }
  function isSelected(date: string, image: string): boolean {
    return selectedKeys.value.has(selKey(date, image))
  }
  function toggleSelect(date: string, image: string) {
    const next = new Set(selectedKeys.value)
    const k = selKey(date, image)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    selectedKeys.value = next
  }
  function clearSelection() {
    selectedKeys.value = new Set()
  }
  function toggleMultiSelect() {
    multiSelect.value = !multiSelect.value
    if (!multiSelect.value) clearSelection()
  }
  function selectAllCorridor() {
    selectedKeys.value = new Set(getCorridorPhotos().map(p => selKey(p.date, p.image)))
  }
  const selectedCount = computed(() => selectedKeys.value.size)

  /** 选中的照片引用（date + 稳定身份 image） */
  function selectedRefs(): { date: string; image: string }[] {
    return [...selectedKeys.value].map(k => {
      const i = k.indexOf('::')
      return { date: k.slice(0, i), image: k.slice(i + 2) }
    })
  }
  /** 按日期把选中的 image 归组 */
  function selectedByDate(): Map<string, Set<string>> {
    const m = new Map<string, Set<string>>()
    for (const r of selectedRefs()) {
      if (!m.has(r.date)) m.set(r.date, new Set())
      m.get(r.date)!.add(r.image)
    }
    return m
  }
  async function batchDelete() {
    const refs = selectedRefs()
    if (!refs.length) return
    if (!(await askConfirm(`将 ${refs.length} 张照片移入回收站，确定？`, { danger: true }))) return
    for (const [date, imgSet] of selectedByDate()) {
      const e = diary.getByDate(date)
      if (!e) continue
      // 索引从大到小删除，避免前面删图导致后面索引漂移
      const idxs = e.images
        .map((im, i) => (imgSet.has(im) ? i : -1))
        .filter(i => i >= 0)
        .sort((a, b) => b - a)
      for (const i of idxs) diary.trashImage(date, i)
    }
    clearSelection()
  }
  function batchAssignAlbum() {
    const refs = selectedRefs()
    if (!refs.length) return
    // 相册归属按天（PhotoEntry 级），选中任一即把当天整组归入
    for (const date of new Set(refs.map(r => r.date))) {
      diary.setEntryAlbum(date, selAlbumId.value || null)
    }
    clearSelection()
  }
  function batchCaption() {
    const text = selCaptionText.value.trim()
    if (!text) return
    for (const [date, imgSet] of selectedByDate()) {
      const e = diary.getByDate(date)
      if (!e) continue
      e.images.forEach((im, i) => {
        if (imgSet.has(im)) diary.setImageCaption(date, i, text)
      })
    }
    clearSelection()
    selCaptionText.value = ''
  }

  return {
    multiSelect,
    selectedKeys,
    selCaptionText,
    selAlbumId,
    selKey,
    isSelected,
    toggleSelect,
    clearSelection,
    toggleMultiSelect,
    selectAllCorridor,
    selectedCount,
    batchDelete,
    batchAssignAlbum,
    batchCaption,
  }
}
