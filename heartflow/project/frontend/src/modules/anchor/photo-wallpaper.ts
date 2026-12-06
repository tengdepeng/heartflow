// ============================================================
// I1 · 照片设为壁纸（数据层，零 DOM / 零组件依赖）
// ------------------------------------------------------------
// 宪法红线：
//   1. 本地私有：只接受本地 data:image/...;base64 图片，拒绝外链与任意 URL。
//   2. 默认关闭：未显式点过「设为壁纸」时读路径恒返回默认对象，零 KV 写入。
//   3. 超级自定义：用户可随时取消；取消后恢复 launcher 背景为 none。
//
// 本模块不 import photo-diary.ts（沿用 photo-diary-export.ts 的解耦纪律），
// 入参只传结构化 image/date，避免与数据层成环。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

/** 独立命名空间：与壁纸轮换目录配置 hf:wallpaper_rotator 解耦 */
export const PHOTO_WALLPAPER_KEY = 'hf:anchor:photo_wallpaper'

const DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp);base64,[A-Za-z0-9+/]+={0,2}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/** 单张壁纸上限 8MB，防止 KV 膨胀（与相册单图预算独立） */
const MAX_IMAGE_LEN = 8 * 1024 * 1024

export interface PhotoWallpaperData {
  version: 1
  enabled: boolean
  image: string
  date: string
  setAt: string
}

export const DEFAULT_PHOTO_WALLPAPER: PhotoWallpaperData = {
  version: 1,
  enabled: false,
  image: '',
  date: '',
  setAt: '',
}

export function isAllowedWallpaperImage(image: unknown): image is string {
  return typeof image === 'string' && image.length <= MAX_IMAGE_LEN && DATA_URL_RE.test(image)
}

function cleanDate(value: unknown): string {
  return typeof value === 'string' && DATE_RE.test(value) ? value : ''
}

/** fail-soft 归一化：任何脏字段都回落默认关；读路径绝不回写 KV */
export function normalizePhotoWallpaper(raw: unknown): PhotoWallpaperData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_PHOTO_WALLPAPER }
  const data = raw as Partial<PhotoWallpaperData>
  if (data.enabled !== true || !isAllowedWallpaperImage(data.image)) {
    return { ...DEFAULT_PHOTO_WALLPAPER }
  }
  const setAt = typeof data.setAt === 'string' && data.setAt ? data.setAt : ''
  return {
    version: 1,
    enabled: true,
    image: data.image,
    date: cleanDate(data.date),
    setAt,
  }
}

export function loadPhotoWallpaper(): PhotoWallpaperData {
  return normalizePhotoWallpaper(getKV<unknown>(PHOTO_WALLPAPER_KEY, null))
}

/**
 * 显式设为壁纸：非法图片直接拒绝（零写入），合法图片先归一化再深拷贝落盘。
 * 返回落盘后的数据，供 UI 立即应用背景。
 */
export function setPhotoWallpaper(image: string, date: string): PhotoWallpaperData | null {
  if (!isAllowedWallpaperImage(image)) return null
  const next: PhotoWallpaperData = {
    version: 1,
    enabled: true,
    image,
    date: cleanDate(date),
    setAt: new Date().toISOString(),
  }
  setKV(PHOTO_WALLPAPER_KEY, { ...next })
  return next
}

/** 取消壁纸：写回默认关对象（不删除键，避免读路径反复写盘） */
export function clearPhotoWallpaper(): PhotoWallpaperData {
  const next = { ...DEFAULT_PHOTO_WALLPAPER }
  setKV(PHOTO_WALLPAPER_KEY, next)
  return next
}
