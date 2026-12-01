import { computed, ref } from 'vue'
import {
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
  PHOTO_THUMB_DIM,
  clearPhotoDiaryMessages,
  type usePhotoDiary,
} from './photo-diary'
import { fileToDownscaledDataUrl } from '../../utils/image'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface IUploadDeps {
  diary: TDiaryApi
  /** 录入日期由视图持有（录音簇共用），以 getter 注入 */
  getDate: () => string
  /** 整条说明由视图 v-model 持有，上传完成后需清空 */
  getCaption: () => string
  clearCaption: () => void
  setError: (msg: string | null) => void
}

/**
 * 照片日记面板「选文件 → 本地压缩 → 落盘」上传簇。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryUpload({ diary, getDate, getCaption, clearCaption, setError }: IUploadDeps) {
  const fileInput = ref<HTMLInputElement | null>(null)
  const pendingFiles = ref<File[]>([])
  const uploading = ref(false)

  const remaining = computed(() => PHOTO_MAX_PER_ENTRY - (diary.getByDate(getDate())?.images.length ?? 0))

  function onFiles(e: Event) {
    const input = e.target as HTMLInputElement
    if (input.files) pendingFiles.value = Array.from(input.files)
    setError(null)
    clearPhotoDiaryMessages()
  }

  async function confirmUpload() {
    if (pendingFiles.value.length === 0) return
    uploading.value = true
    setError(null)
    clearPhotoDiaryMessages()

    // 先按剩余额度裁掉多余的，避免白做 canvas 压缩
    const room = Math.max(0, remaining.value)
    const picked = pendingFiles.value.slice(0, room)
    if (picked.length < pendingFiles.value.length) {
      setError(`单日上限 ${PHOTO_MAX_PER_ENTRY} 张，本日还可放 ${room} 张，多余已忽略`)
    }

    const fulls: string[] = []
    const thumbs: string[] = []
    let skipped = 0
    for (const f of picked) {
      try {
        // 展示图 + 缩略图，均本地 canvas 完成
        fulls.push(await fileToDownscaledDataUrl(f, PHOTO_FULL_DIM, 0.82))
        thumbs.push(await fileToDownscaledDataUrl(f, PHOTO_THUMB_DIM, 0.72))
      } catch {
        skipped++
      }
    }
    if (fulls.length > 0) {
      diary.addImages(getDate(), fulls, getCaption().trim() || undefined, thumbs)
    }
    if (skipped > 0) setError(`${skipped} 张图片无法读取，已跳过`)
    pendingFiles.value = []
    clearCaption()
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }

  return { fileInput, pendingFiles, uploading, remaining, onFiles, confirmUpload }
}
