// ============================================================
// H2/H3 · 相册条目私密 + 限时解锁（数据层，默认关）
// 全程本地 KV；不上传、不接账号。私密项不进搜索/统计/幻灯片/回忆。
// ============================================================

import { computed, ref } from 'vue'
import { getKV, setKV } from '../../engine/storage/kv'
import type { PhotoEntry } from './photo-diary'

const PRIVACY_KEY = 'hf:anchor:photo_privacy'

export interface IPhotoPrivacyState {
  enabled: boolean
  /** 会话内限时解锁截止时刻；0 = 未解锁 */
  unlockedUntil: number
}

const DEFAULT_STATE: IPhotoPrivacyState = { enabled: false, unlockedUntil: 0 }

export function normalizePhotoPrivacy(raw: unknown): IPhotoPrivacyState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_STATE }
  const s = raw as Partial<IPhotoPrivacyState>
  return {
    enabled: s.enabled === true,
    unlockedUntil: typeof s.unlockedUntil === 'number' && Number.isFinite(s.unlockedUntil) && s.unlockedUntil > 0
      ? s.unlockedUntil
      : 0,
  }
}

const state = ref<IPhotoPrivacyState>(normalizePhotoPrivacy(getKV<unknown>(PRIVACY_KEY, null)))

/** 隐私总开关；默认关，关闭时所有可见性函数恒返回全量 */
export const photoPrivacyEnabled = computed(() => state.value.enabled)

export function isPhotoPrivate(entry: PhotoEntry): boolean {
  return entry.private === true
}

export function isPrivateUnlocked(now = Date.now()): boolean {
  return state.value.enabled && state.value.unlockedUntil > now
}

/** 开关隐私；关闭时同时清除解锁态 */
export function setPhotoPrivacyEnabled(enabled: boolean): IPhotoPrivacyState {
  const next: IPhotoPrivacyState = {
    enabled: enabled === true,
    unlockedUntil: enabled === true ? state.value.unlockedUntil : 0,
  }
  state.value = next
  setKV(PRIVACY_KEY, next)
  return { ...next }
}

/** 二次确认后的限时解锁（仅内存 + KV 时间戳；不做 PIN，不强制系统生物锁） */
export function unlockPrivateAlbum(durationMs = 5 * 60_000, now = Date.now()): void {
  if (!state.value.enabled) return
  state.value = { ...state.value, unlockedUntil: now + Math.max(0, durationMs) }
  setKV(PRIVACY_KEY, { ...state.value })
}

export function lockPrivateAlbum(): void {
  state.value = { ...state.value, unlockedUntil: 0 }
  setKV(PRIVACY_KEY, { ...state.value })
}

/** 普通展示面统一入口：关闭或未解锁时剔除私密项，解锁时全量 */
export function visiblePhotoEntries(entries: PhotoEntry[], now = Date.now()): PhotoEntry[] {
  if (!state.value.enabled || isPrivateUnlocked(now)) return entries
  return entries.filter(e => !isPhotoPrivate(e))
}
