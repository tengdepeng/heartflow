// ============================================================
// 录音笔记 · 本地录音器（MediaRecorder 封装 + 打点）
//
// 宪法第 1 条（本地私有）：getUserMedia 只在本机采集，Blob 只在本机落盘，
// 全程零网络端点。本模块是 photo-diary 内联录音逻辑的可复用抽层——
// 原先那段写在 PhotoDiaryPanel.vue 里，绑定「按日」条目，无法被复用，
// 也没有打点能力。
// ============================================================

import { ref, computed } from 'vue'
import type { AudioMark, LocalRecording, RecorderStatus } from './types'

/** 当前环境是否具备本地录音能力 */
export function isRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as Record<string, unknown>).MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  )
}

/** 优选受支持的音频容器（opus 优先，体积最小） */
function pickMime(): string {
  const MR = (window as unknown as Record<string, any>).MediaRecorder
  if (typeof MR?.isTypeSupported !== 'function') return ''
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) {
    try {
      if (MR.isTypeSupported(m)) return m
    } catch {
      /* 某些实现对非法 mime 直接抛错，跳过即可 */
    }
  }
  return ''
}

export function useLocalRecorder() {
  const supported = computed(() => isRecordingSupported())
  const status = ref<RecorderStatus>('idle')
  const elapsedMs = ref(0)
  const marks = ref<AudioMark[]>([])
  const error = ref<string | null>(null)

  let recorder: any = null
  let stream: MediaStream | null = null
  let chunks: BlobPart[] = []
  let startedAt = 0
  let accumulated = 0
  let tickTimer: ReturnType<typeof setInterval> | null = null

  function clearTick(): void {
    if (tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  function tick(): void {
    elapsedMs.value = accumulated + (Date.now() - startedAt)
  }

  function elapsedNow(): number {
    if (status.value === 'recording') return accumulated + (Date.now() - startedAt)
    return accumulated
  }

  /** 释放麦克风，避免录音结束后系统仍显示占用 */
  function releaseStream(): void {
    try {
      stream?.getTracks().forEach((t) => t.stop())
    } catch {
      /* 忽略 */
    }
    stream = null
  }

  async function start(): Promise<boolean> {
    if (!supported.value) {
      error.value = '当前环境不支持录音'
      return false
    }
    if (status.value === 'recording' || status.value === 'paused') return true

    error.value = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const MR = (window as unknown as Record<string, any>).MediaRecorder
      const mime = pickMime()
      recorder = mime ? new MR(stream, { mimeType: mime }) : new MR(stream)

      chunks = []
      marks.value = []
      accumulated = 0
      elapsedMs.value = 0

      recorder.ondataavailable = (e: any) => {
        if (e.data && e.data.size > 0) chunks.push(e.data)
      }
      recorder.start()
      startedAt = Date.now()
      status.value = 'recording'
      clearTick()
      tickTimer = setInterval(tick, 200)
      return true
    } catch (e) {
      error.value = e instanceof Error ? e.message : '无法访问麦克风'
      releaseStream()
      status.value = 'idle'
      return false
    }
  }

  function pause(): void {
    if (status.value !== 'recording' || !recorder) return
    accumulated += Date.now() - startedAt
    try {
      recorder.pause()
    } catch {
      /* 忽略 */
    }
    status.value = 'paused'
    clearTick()
    elapsedMs.value = accumulated
  }

  function resume(): void {
    if (status.value !== 'paused' || !recorder) return
    try {
      recorder.resume()
    } catch {
      /* 忽略 */
    }
    startedAt = Date.now()
    status.value = 'recording'
    clearTick()
    tickTimer = setInterval(tick, 200)
  }

  /** 打点：在录音当前时刻记一个标记 */
  function mark(label = ''): void {
    if (status.value === 'idle') return
    marks.value = [...marks.value, { tMs: elapsedNow(), label: label.trim() }]
  }

  /** 停止并返回录音产物；失败返回 null */
  function stop(): Promise<LocalRecording | null> {
    return new Promise((resolve) => {
      if (!recorder || status.value === 'idle') {
        resolve(null)
        return
      }
      const finalMs = elapsedNow()
      recorder.onstop = () => {
        const mime: string = recorder?.mimeType || pickMime() || 'audio/webm'
        const blob = new Blob(chunks as BlobPart[], { type: mime })
        clearTick()
        releaseStream()
        recorder = null
        status.value = 'idle'
        if (blob.size === 0) {
          resolve(null)
          return
        }
        resolve({
          blob,
          mime,
          durationMs: finalMs,
          marks: marks.value.map((m) => ({ ...m })),
        })
      }
      try {
        recorder.stop()
      } catch {
        clearTick()
        releaseStream()
        status.value = 'idle'
        resolve(null)
      }
    })
  }

  /** 放弃本次录音，不产出 */
  function cancel(): void {
    if (!recorder) return
    recorder.onstop = null
    try {
      recorder.stop()
    } catch {
      /* 忽略 */
    }
    clearTick()
    releaseStream()
    recorder = null
    chunks = []
    marks.value = []
    accumulated = 0
    elapsedMs.value = 0
    status.value = 'idle'
  }

  return {
    supported,
    status,
    elapsedMs,
    marks,
    error,
    start,
    pause,
    resume,
    mark,
    stop,
    cancel,
  }
}
