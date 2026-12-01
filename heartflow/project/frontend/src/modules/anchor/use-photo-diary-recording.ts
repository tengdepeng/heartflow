import { computed, ref } from 'vue'
import type { usePhotoDiary } from './photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface IRecordingDeps {
  diary: TDiaryApi
  /** 当前选中日期（视图状态，以 getter 注入） */
  getDate: () => string
  /** 错误提示收敛到视图的 localError */
  setError: (msg: string) => void
}

/**
 * 照片日记「按日录音」逻辑（本地 MediaRecorder，dataURL 存本地，不上云；对标 Day One 语音日记）。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * 组件卸载兜底 onUnmounted(stopRecTimer) 仍留在视图，本 composable 只管状态与动作。
 */
export function usePhotoDiaryRecording(deps: IRecordingDeps) {
  const recording = ref(false)
  const recSeconds = ref(0)
  const recTimer = ref<number | null>(null)
  const mediaRecorder = ref<any>(null)
  const audioChunks = ref<BlobPart[]>([])

  const audioSupported = computed(
    () => typeof window !== 'undefined' && typeof (window as any).MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  )
  const recLabel = computed(() => {
    const s = recSeconds.value
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  })

  function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.onerror = () => reject(new Error('读取录音失败'))
      r.readAsDataURL(blob)
    })
  }
  function startRecTimer(): void {
    stopRecTimer()
    recTimer.value = window.setInterval(() => { recSeconds.value += 1 }, 1000)
  }
  function stopRecTimer(): void {
    if (recTimer.value !== null) {
      clearInterval(recTimer.value)
      recTimer.value = null
    }
  }
  async function startRecording(): Promise<void> {
    if (!audioSupported.value) {
      deps.setError('当前环境不支持录音（需在 HTTPS 或桌面端）。')
      return
    }
    try {
      const stream = await navigator.mediaDevices!.getUserMedia({ audio: true })
      const MR = (window as any).MediaRecorder
      const mime = MR.isTypeSupported?.('audio/webm') ? 'audio/webm' : (MR.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : '')
      const rec: any = new MR(mime ? { mimeType: mime } : undefined)
      audioChunks.value = []
      rec.ondataavailable = (e: any) => { if (e.data && e.data.size > 0) audioChunks.value.push(e.data) }
      rec.onstop = async () => {
        const blob = new Blob(audioChunks.value as BlobPart[], { type: mime || 'audio/webm' })
        try {
          const url = await blobToDataUrl(blob)
          deps.diary.addAudio(deps.getDate(), url)
        } catch {
          deps.setError('录音保存失败')
        }
        stopRecTimer()
        recording.value = false
        mediaRecorder.value = null
        stream.getTracks().forEach(t => t.stop())
      }
      rec.start()
      mediaRecorder.value = rec
      recording.value = true
      recSeconds.value = 0
      startRecTimer()
    } catch (err: any) {
      recording.value = false
      deps.setError(err?.name === 'NotAllowedError' ? '麦克风权限被拒绝，无法录音。' : '无法启动录音。')
    }
  }
  function stopRecording(): void {
    mediaRecorder.value?.stop()
  }
  function removeAudioDay(d: string): void {
    deps.diary.removeAudio(d)
  }

  return {
    recording,
    recSeconds,
    recTimer,
    mediaRecorder,
    audioChunks,
    audioSupported,
    recLabel,
    blobToDataUrl,
    startRecTimer,
    stopRecTimer,
    startRecording,
    stopRecording,
    removeAudioDay,
  }
}
