// ============================================================
// A1 · 照片导入参数（原图/压缩双轨、压缩质量、单日上限）
// 独立 KV；默认全部与旧版一致，零行为变化。零网络。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_UPLOAD_SETTINGS_KEY = 'hf:anchor:photo_upload_settings'

export type PhotoImportMode = 'compressed' | 'original'

export interface PhotoUploadSettings {
  version: 1
  mode: PhotoImportMode
  /** 展示图最长边（px）；原图模式下仍用于缩略图之外的展示图生成 */
  fullDim: number
  /** 展示图 JPEG/WebP 质量 0.3~1 */
  fullQuality: number
  /** 缩略图最长边（px） */
  thumbDim: number
  /** 缩略图质量 0.3~1 */
  thumbQuality: number
  /** 单日上限；旧版硬编码 9，现可配置 1~30 */
  maxPerEntry: number
}

export const DEFAULT_PHOTO_UPLOAD_SETTINGS: PhotoUploadSettings = {
  version: 1,
  mode: 'compressed',
  fullDim: 1280,
  fullQuality: 0.82,
  thumbDim: 320,
  thumbQuality: 0.72,
  maxPerEntry: 9,
}

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(hi, Math.max(lo, Math.round(n * 1000) / 1000))
}

/** fail-soft：任何脏数据都归到默认值，绝不放大到危险区间 */
export function normalizePhotoUploadSettings(raw: unknown): PhotoUploadSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_UPLOAD_SETTINGS }
  const s = raw as Partial<PhotoUploadSettings>
  return {
    version: 1,
    mode: s.mode === 'original' ? 'original' : 'compressed',
    fullDim: clamp(s.fullDim, 320, 4096, DEFAULT_PHOTO_UPLOAD_SETTINGS.fullDim),
    fullQuality: clamp(s.fullQuality, 0.3, 1, DEFAULT_PHOTO_UPLOAD_SETTINGS.fullQuality),
    thumbDim: clamp(s.thumbDim, 96, 800, DEFAULT_PHOTO_UPLOAD_SETTINGS.thumbDim),
    thumbQuality: clamp(s.thumbQuality, 0.3, 1, DEFAULT_PHOTO_UPLOAD_SETTINGS.thumbQuality),
    maxPerEntry: clamp(s.maxPerEntry, 1, 30, DEFAULT_PHOTO_UPLOAD_SETTINGS.maxPerEntry),
  }
}

export function loadPhotoUploadSettings(): PhotoUploadSettings {
  const raw = getKV<PhotoUploadSettings | null>(PHOTO_UPLOAD_SETTINGS_KEY, null)
  return normalizePhotoUploadSettings(raw)
}

/** 局部 patch 写入；UI 传什么就校验什么，缺省项保留当前值 */
export function savePhotoUploadSettings(patch: Partial<PhotoUploadSettings>): PhotoUploadSettings {
  const next = normalizePhotoUploadSettings({ ...loadPhotoUploadSettings(), ...patch })
  setKV(PHOTO_UPLOAD_SETTINGS_KEY, next)
  return next
}
