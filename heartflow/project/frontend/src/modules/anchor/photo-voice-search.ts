// ============================================================
// C5 · 语音搜索（默认关，出口闸 fail-closed）
// ------------------------------------------------------------
// 本模块不碰 DOM、不启动麦克风、不直接调 Web Speech。
// Web Speech 在 Chrome/Edge 属出网路径：未获出口闸同意时绝不启动识别。
// 转写文本只经 transcriptToQuery 归一为 C2 检索 query，不自动提交。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_VOICE_SEARCH_KEY = 'hf:anchor:photo_voice_search'

export interface PhotoVoiceSearchData {
  version: 1
  enabled: boolean
}

export const DEFAULT_PHOTO_VOICE_SEARCH: PhotoVoiceSearchData = { version: 1, enabled: false }

export function normalizePhotoVoiceSearch(raw: unknown): PhotoVoiceSearchData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_VOICE_SEARCH }
  const d = raw as Partial<PhotoVoiceSearchData>
  return { version: 1, enabled: d.enabled === true }
}

export function loadPhotoVoiceSearch(): PhotoVoiceSearchData {
  return normalizePhotoVoiceSearch(getKV<PhotoVoiceSearchData | null>(PHOTO_VOICE_SEARCH_KEY, null))
}

export function setPhotoVoiceSearchEnabled(enabled: boolean): PhotoVoiceSearchData {
  const next = normalizePhotoVoiceSearch({ version: 1, enabled: enabled === true })
  setKV(PHOTO_VOICE_SEARCH_KEY, next)
  return next
}

/** 本地口头词表：只做文本归一，不联网、不调用任何识别服务 */
const FILLER_WORDS = [
  '帮我搜索一下', '帮我找一下', '搜索一下', '帮我搜索', '帮我找', '照片里', '照片中的',
  '就是说', '那个', '这个', '搜索', '找一下', '请帮我', '请', '嗯', '啊', '哦',
]

/**
 * 转写文本 → C2 检索 query：去首尾空白、合并连续空白、去本地口头词。
 * 结果可为空串；同输入必得同输出。
 */
export function transcriptToQuery(text: string): string {
  if (typeof text !== 'string' || !text.trim()) return ''
  let out = text.trim().replace(/\s+/g, ' ')
  for (const word of FILLER_WORDS) out = out.split(word).join(' ')
  return out.replace(/\s+/g, ' ').trim()
}

export type TVoiceSearchGateReason = 'off' | 'no-consent' | 'unsupported' | 'ok'

export interface VoiceSearchGateParams {
  enabled: boolean
  consented: boolean
  supported: boolean
}

/**
 * 宪法核心四态门控（确定性、fail-closed）：
 * 关闭 → off；未同意出口闸 → no-consent；浏览器不支持 → unsupported；全满足 → ok。
 * 注意：未同意一律先于 unsupported 判定，避免任何出网可能。
 */
export function voiceSearchGate(params: VoiceSearchGateParams): {
  allowed: boolean
  reason: TVoiceSearchGateReason
} {
  if (params?.enabled !== true) return { allowed: false, reason: 'off' }
  if (params?.consented !== true) return { allowed: false, reason: 'no-consent' }
  if (params?.supported !== true) return { allowed: false, reason: 'unsupported' }
  return { allowed: true, reason: 'ok' }
}
