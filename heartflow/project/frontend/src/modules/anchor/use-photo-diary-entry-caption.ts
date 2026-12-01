import { ref } from 'vue'
import type { usePhotoDiary, PhotoEntry } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

/**
 * 照片日记面板「整条（按日）说明 / 整日删除」簇（编辑孤儿 API setEntryCaption / removeEntry）。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryEntryCaption(diary: TDiaryApi) {
  const editingCaptionId = ref<string | null>(null)
  const editCaptionText = ref('')
  function startEditCaption(entry: PhotoEntry) {
    editingCaptionId.value = entry.id
    editCaptionText.value = entry.caption ?? ''
  }
  function saveCaption(entry: PhotoEntry) {
    diary.setEntryCaption(entry.date, editCaptionText.value)
    editingCaptionId.value = null
    editCaptionText.value = ''
  }
  function cancelEditCaption() {
    editingCaptionId.value = null
    editCaptionText.value = ''
  }
  function removeDay(entry: PhotoEntry) {
    diary.trashEntry(entry.id)
  }
  return { editingCaptionId, editCaptionText, startEditCaption, saveCaption, cancelEditCaption, removeDay }
}
