import { computed, ref } from 'vue'
import {
  clearPhotoDiaryMessages,
  type usePhotoDiary,
} from './photo-diary'
import {
  loadPhotoUploadSettings,
  savePhotoUploadSettings,
  type PhotoUploadSettings,
} from './photo-upload-settings'
import { fileToDataUrl, fileToDownscaledDataUrl } from '../../utils/image'
import { previewImport, recordPhotoImportKeys } from './photo-import-index'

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
  const folderInput = ref<HTMLInputElement | null>(null)
  const pendingFiles = ref<File[]>([])
  const uploading = ref(false)
  /** A2：区分目录导入与单批文件；只有目录导入参与指纹去重 */
  const folderImport = ref(false)
  /** A1：导入参数从独立 KV 读取，默认与旧版完全一致 */
  const settings = ref<PhotoUploadSettings>(loadPhotoUploadSettings())

  const remaining = computed(() => settings.value.maxPerEntry - (diary.getByDate(getDate())?.images.length ?? 0))

  function updateSettings(patch: Partial<PhotoUploadSettings>): void {
    settings.value = savePhotoUploadSettings(patch)
  }

  /** dry-run 预览：目录导入时统计总/重复/新增，用户确认前不写任何 KV */
  const preview = computed(() => {
    if (!folderImport.value) return null
    return previewImport(pendingFiles.value)
  })

  function onFiles(e: Event) {
    const input = e.target as HTMLInputElement
    folderImport.value = false
    if (input.files) pendingFiles.value = Array.from(input.files)
    setError(null)
    clearPhotoDiaryMessages()
  }

  /** webkitdirectory：子目录递归进入 FileList，相对路径写在 webkitRelativePath 上 */
  function onFolderFiles(e: Event) {
    const input = e.target as HTMLInputElement
    folderImport.value = true
    if (input.files) pendingFiles.value = Array.from(input.files)
    setError(null)
    clearPhotoDiaryMessages()
  }

  async function confirmUpload() {
    if (pendingFiles.value.length === 0) return
    uploading.value = true
    setError(null)
    clearPhotoDiaryMessages()

    // A2：目录导入先按指纹去重（dry-run 已算好），再按剩余额度裁掉多余的
    const plan = preview.value
    const baseFiles = plan ? plan.picked : pendingFiles.value
    const baseKeys = plan ? plan.keys : []
    const room = Math.max(0, remaining.value)
    const picked = baseFiles.slice(0, room)
    const pickedKeys = baseKeys.slice(0, picked.length)
    const messages: string[] = []
    if (plan && plan.duplicate > 0) messages.push(`目录中 ${plan.duplicate} 张与已导入重复，已跳过`)
    if (picked.length < baseFiles.length) {
      messages.push(`单日上限 ${settings.value.maxPerEntry} 张，本日还可放 ${room} 张，多余已忽略`)
    }
    if (messages.length) setError(messages.join('；'))

    const fulls: string[] = []
    const thumbs: string[] = []
    let skipped = 0
    for (const f of picked) {
      try {
        // 展示图 + 缩略图，均本地完成；原图模式保留原始字节，不做有损压缩
        const s = settings.value
        fulls.push(s.mode === 'original'
          ? await fileToDataUrl(f)
          : await fileToDownscaledDataUrl(f, s.fullDim, s.fullQuality))
        thumbs.push(await fileToDownscaledDataUrl(f, s.thumbDim, s.thumbQuality))
      } catch {
        skipped++
      }
    }
    if (fulls.length > 0) {
      const before = diary.getByDate(getDate())?.images.length ?? 0
      diary.addImages(getDate(), fulls, getCaption().trim() || undefined, thumbs)
      const after = diary.getByDate(getDate())?.images.length ?? before
      // 只把真正落库的指纹写进索引；容量不足被截断的绝不误标为已导入
      if (plan) recordPhotoImportKeys(pickedKeys.slice(0, Math.max(0, after - before)), getDate())
    }
    if (skipped > 0) setError(`${skipped} 张图片无法读取，已跳过`)
    pendingFiles.value = []
    clearCaption()
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
    if (folderInput.value) folderInput.value.value = ''
    folderImport.value = false
  }

  return {
    fileInput, folderInput, pendingFiles, uploading, folderImport, preview,
    settings, updateSettings, remaining, onFiles, onFolderFiles, confirmUpload,
  }
}
