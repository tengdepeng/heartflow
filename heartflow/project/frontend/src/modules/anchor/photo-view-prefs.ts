// ============================================================
// B1 · 视图顺序 / 默认视图记忆（默认关，纯 KV，fail-soft）
// ------------------------------------------------------------
// 关闭时 11 个模式按钮保持原有顺序与默认 'month'；开启后按用户顺序呈现，
// 并把用户主动切换的视图记成下次启动的默认视图。只存字符串，不碰照片。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_VIEW_PREFS_KEY = 'hf:anchor:photo_view_prefs'

/** 11 个模式按钮的原始顺序（与 PhotoDiaryPanel 原模板逐字一致） */
export const DEFAULT_VIEW_MODES = [
  'corridor', 'month', 'calendar', 'map', 'album',
  'favorites', 'daily', 'tags', 'stats', 'dupes', 'storage',
] as const

export type TViewModeKey = typeof DEFAULT_VIEW_MODES[number]

export interface PhotoViewPrefsData {
  version: 1
  enabled: boolean
  order: string[]
  defaultView: string
}

export const DEFAULT_PHOTO_VIEW_PREFS: PhotoViewPrefsData = {
  version: 1,
  enabled: false,
  order: [...DEFAULT_VIEW_MODES],
  defaultView: 'month',
}

const VALID = new Set<string>(DEFAULT_VIEW_MODES)

export function isKnownViewMode(value: unknown): value is TViewModeKey {
  return typeof value === 'string' && VALID.has(value)
}

/** fail-soft：非法 mode 丢弃、去重、缺失补齐到末尾；defaultView 非法回落 month */
export function normalizePhotoViewPrefs(raw: unknown): PhotoViewPrefsData {
  if (!raw || typeof raw !== 'object') {
    return { version: 1, enabled: false, order: [...DEFAULT_VIEW_MODES], defaultView: 'month' }
  }
  const d = raw as Partial<PhotoViewPrefsData>
  const seen = new Set<string>()
  const order: string[] = []
  if (Array.isArray(d.order)) {
    for (const mode of d.order) {
      if (!isKnownViewMode(mode) || seen.has(mode)) continue
      seen.add(mode)
      order.push(mode)
    }
  }
  for (const mode of DEFAULT_VIEW_MODES) {
    if (!seen.has(mode)) order.push(mode)
  }
  const defaultView = isKnownViewMode(d.defaultView) ? d.defaultView : 'month'
  return { version: 1, enabled: d.enabled === true, order, defaultView }
}

export function loadPhotoViewPrefs(): PhotoViewPrefsData {
  return normalizePhotoViewPrefs(getKV<PhotoViewPrefsData | null>(PHOTO_VIEW_PREFS_KEY, null))
}

function save(data: PhotoViewPrefsData): PhotoViewPrefsData {
  const next = normalizePhotoViewPrefs(data)
  // 深拷贝写入，调用方持有的数组不会被存进缓存后被外部继续改动
  setKV(PHOTO_VIEW_PREFS_KEY, {
    version: 1,
    enabled: next.enabled,
    order: [...next.order],
    defaultView: next.defaultView,
  })
  return next
}

export function setPhotoViewEnabled(enabled: boolean): PhotoViewPrefsData {
  return save({ ...loadPhotoViewPrefs(), enabled: enabled === true })
}

export function setPhotoViewOrder(order: string[]): PhotoViewPrefsData {
  return save({ ...loadPhotoViewPrefs(), order: Array.isArray(order) ? [...order] : [] })
}

export function setPhotoViewDefault(view: string): PhotoViewPrefsData {
  return save({ ...loadPhotoViewPrefs(), defaultView: isKnownViewMode(view) ? view : 'month' })
}

/** 纯函数移动：把 from 位置的元素移到 to，返回新数组，绝不改入参 */
export function reorderViewMode(order: readonly string[], from: number, to: number): string[] {
  const list = [...order]
  if (!Number.isInteger(from) || !Number.isInteger(to)) return list
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved)
  return list
}
