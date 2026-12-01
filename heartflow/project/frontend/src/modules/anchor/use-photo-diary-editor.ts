import { computed, reactive } from 'vue'
import type { usePhotoDiary, PhotoEntry, IPhotoImageEdit, TPhotoEditOp } from './photo-diary'
import { normalizeEdit } from './photo-edit'
import { rebakeThumb } from './photo-diary-edit'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

/** 照片日记面板「编辑工具条（T03）」簇。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。 */
export function usePhotoDiaryEditor(diary: TDiaryApi) {
  const editor = reactive({ open: false, date: '', index: 0 })
  const editorEdit = computed<IPhotoImageEdit>(() => {
    const e = diary.getByDate(editor.date)
    return normalizeEdit(e?.edits[editor.index])
  })
  const editorImage = computed(() => diary.getByDate(editor.date)?.images[editor.index] ?? '')

  function openEditor(d: string, i: number) {
    editor.date = d
    editor.index = i
    editor.open = true
  }
  function onEdit(payload: { date: string; index: number; op: TPhotoEditOp; filter?: string }) {
    const ok = diary.applyImageEdit(payload.date, payload.index, payload.op, payload.filter)
    if (!ok) return
    const e: PhotoEntry | undefined = diary.getByDate(payload.date)
    if (!e) return
    // 参数已落库（可逆）；缩略图重烘是 fire-and-forget（A9：只烘这一张），
    // 用 void 满足 no-floating-promises。
    const edit = normalizeEdit(e.edits[payload.index])
    const img = e.images[payload.index]
    void rebakeThumb(img, edit).then(t => {
      if (t && t !== img) diary.refreshThumb(payload.date, payload.index, t)
    })
  }

  return { editor, editorEdit, editorImage, openEditor, onEdit }
}
