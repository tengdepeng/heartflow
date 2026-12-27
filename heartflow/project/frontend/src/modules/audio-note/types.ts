// ============================================================
// 录音笔记 · 类型
//
// 宪法第 1 条（本地私有）：音频只在本机采集与落盘，永不经任何网络端点。
// 与之相对，modules/mirror/voice-input 走 Web Speech API（云端识别），
// 属出网路径，必须经出口闸显式同意才可用。
// ============================================================

/** 录音过程中的打点（相对起点的时间戳 + 可选标签） */
export interface AudioMark {
  /** 相对录音起点的毫秒偏移 */
  tMs: number
  label: string
}

/** 录音笔记元数据（存 storage KV；音频本体存 IndexedDB，不进主 schema 防膨胀） */
export interface AudioNoteMeta {
  id: string
  title: string
  createdAt: number
  durationMs: number
  mime: string
  sizeBytes: number
  marks: AudioMark[]
}

/** 一次录音的原始产物 */
export interface LocalRecording {
  blob: Blob
  mime: string
  durationMs: number
  marks: AudioMark[]
}

export type RecorderStatus = 'idle' | 'recording' | 'paused'

/** 毫秒 → m:ss（与打点时间轴共用，避免 mark-sync 反向依赖 index） */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00'
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
