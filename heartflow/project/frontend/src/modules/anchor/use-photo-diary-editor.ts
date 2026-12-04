import { computed, reactive } from 'vue'
import type { usePhotoDiary, PhotoEntry, IPhotoImageEdit, TPhotoEditOp } from './photo-diary'
import { normalizeEdit } from './photo-edit'
import { rebakeThumb } from './photo-diary-edit'
import { presetsToCssMap } from './photo-filter-presets'
import { resolveStickerSources } from './photo-sticker-resolve'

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
  /**
   * 重烘单张缩略图（fire-and-forget，A9：只烘这一张）。
   * D6：仅当确有 custom idb: 贴纸时才异步解析引用；无自定义贴纸时走原有直连路径，
   * 既省掉无谓的 IDB 读取，也保持既有重烘时序不变。
   */
  function rebakeWithStickers(date: string, index: number, img: string, edit: IPhotoImageEdit): void {
    const finish = (t: string): void => {
      if (t && t !== img) diary.refreshThumb(date, index, t)
    }
    const hasCustom = (edit.stickers ?? []).some(s => s.kind === 'custom' && !!s.ref)
    if (!hasCustom) {
      void rebakeThumb(img, edit, presetsToCssMap(), edit.annotations).then(finish)
      return
    }
    void resolveStickerSources(edit.stickers)
      .then(stickers => rebakeThumb(img, edit, presetsToCssMap(), edit.annotations, stickers))
      .then(finish)
  }

  function onEdit(payload: { date: string; index: number; op: TPhotoEditOp; filter?: string }) {
    const ok = diary.applyImageEdit(payload.date, payload.index, payload.op, payload.filter)
    if (!ok) return
    const e: PhotoEntry | undefined = diary.getByDate(payload.date)
    if (!e) return
    // 参数已落库（可逆）；缩略图重烘用 void 满足 no-floating-promises。
    const edit = normalizeEdit(e.edits[payload.index])
    rebakeWithStickers(payload.date, payload.index, e.images[payload.index], edit)
  }

  /** D2/D3：写入 crop / adjust 参数，同样只重烘这一张缩略图 */
  function onEditPatch(payload: { date: string; index: number; patch: Partial<IPhotoImageEdit> }) {
    const ok = diary.applyImageEditPatch(payload.date, payload.index, payload.patch)
    if (!ok) return
    const e: PhotoEntry | undefined = diary.getByDate(payload.date)
    if (!e) return
    const edit = normalizeEdit(e.edits[payload.index])
    rebakeWithStickers(payload.date, payload.index, e.images[payload.index], edit)
  }

  return { editor, editorEdit, editorImage, openEditor, onEdit, onEditPatch }
}
