import { watch } from 'vue'
import { photoCaptureIntent, consumePhotoCaptureIntent } from './photo-diary-bridge'

export interface ICaptureIntentDeps {
  setViewMode: (m: 'month') => void
  setDate: (date: string) => void
}

/**
 * 跨房间「完成并留影」意图响应。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * ⚠️ 必须 `immediate: true`：Dock 的流程是「先 requestPhotoCapture() 再 router.push 跳 /anchor」，
 *    面板是在跳转**之后**才挂载的 ⇒ 若不加 immediate，watch 建立时意图已存在，回调永不触发。
 * ⚠️ 必须**取出即清除**：否则同一次请求会在面板重复挂载（切房再回）时被反复响应。
 */
export function usePhotoDiaryCaptureIntent({ setViewMode, setDate }: ICaptureIntentDeps) {
  watch(
    () => photoCaptureIntent.value,
    (v) => {
      if (!v) return
      consumePhotoCaptureIntent()
      setViewMode('month')
      setDate(v.date)
    },
    { immediate: true },
  )
}
