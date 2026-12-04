// ============================================================
// E1 · 回忆配置 KV（默认关 / fail-soft / 独立存储）
// ------------------------------------------------------------
// 只存频率 / 排除文本 / 提醒日键，绝不 import photo-diary.ts（避免运行时环）。
// 默认关零写入：load* / shouldRemind* 均只读；仅 set* / add* / mark* 写 KV。
// 提醒只在页面内渲染卡片：无 Notification.requestPermission、无 setInterval、
// 无系统通知，本模块也不提供任何出网能力。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import {
  isValidDateKey,
  normalizeExcludes,
  normalizeMemoryFrequency,
  shouldRemind,
  type MemoryFrequency,
} from './photo-memory'

export const PHOTO_MEMORY_KEY = 'hf:anchor:photo_memory'

export interface PhotoMemoryData {
  version: 1
  enabled: boolean
  frequency: MemoryFrequency
  excludes: string[]
  /** 上次提醒日键 YYYY-MM-DD；空串=从未提醒 */
  lastReminderKey: string
}

export const DEFAULT_PHOTO_MEMORY: PhotoMemoryData = {
  version: 1,
  enabled: false,
  frequency: 'daily',
  excludes: [],
  lastReminderKey: '',
}

/** fail-soft：enabled 严格 true；频率白名单；排除项归一；提醒键定长合法，否则清空 */
export function normalizePhotoMemory(raw: unknown): PhotoMemoryData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_MEMORY, excludes: [] }
  const d = raw as Partial<PhotoMemoryData>
  return {
    version: 1,
    enabled: d.enabled === true,
    frequency: normalizeMemoryFrequency(d.frequency),
    excludes: normalizeExcludes(d.excludes),
    lastReminderKey: isValidDateKey(d.lastReminderKey) ? d.lastReminderKey : '',
  }
}

export function loadPhotoMemory(): PhotoMemoryData {
  return normalizePhotoMemory(getKV<PhotoMemoryData | null>(PHOTO_MEMORY_KEY, null))
}

/** 深拷贝写入：调用方持有的对象/数组不会被缓存污染 */
function save(data: PhotoMemoryData): PhotoMemoryData {
  const next = normalizePhotoMemory(data)
  setKV(PHOTO_MEMORY_KEY, {
    version: 1,
    enabled: next.enabled,
    frequency: next.frequency,
    excludes: [...next.excludes],
    lastReminderKey: next.lastReminderKey,
  })
  return next
}

export function setMemoryEnabled(enabled: boolean): PhotoMemoryData {
  return save({ ...loadPhotoMemory(), enabled: enabled === true })
}

export function setMemoryFrequency(frequency: MemoryFrequency): PhotoMemoryData {
  return save({ ...loadPhotoMemory(), frequency: normalizeMemoryFrequency(frequency) })
}

/** 新增排除词：非法/重复/超上限时零变化（返回当前配置） */
export function addMemoryExclude(raw: unknown): PhotoMemoryData {
  const cur = loadPhotoMemory()
  if (typeof raw !== 'string' || !raw.trim()) return cur
  const merged = normalizeExcludes([...cur.excludes, raw])
  if (merged.length === cur.excludes.length) return cur
  return save({ ...cur, excludes: merged })
}

/** 删除排除词：下标越界时零变化 */
export function removeMemoryExclude(index: number): PhotoMemoryData {
  const cur = loadPhotoMemory()
  if (!Number.isInteger(index) || index < 0 || index >= cur.excludes.length) return cur
  const next = cur.excludes.filter((_, i) => i !== index)
  return save({ ...cur, excludes: next })
}

/** 清空排除词（保留开关 / 频率 / 提醒状态） */
export function clearMemoryExcludes(): PhotoMemoryData {
  return save({ ...loadPhotoMemory(), excludes: [] })
}

/** 只读判定：当前配置下是否该展示页面内提醒（不写 KV） */
export function memoryShouldRemind(todayKey: string): boolean {
  const s = loadPhotoMemory()
  if (!s.enabled) return false
  return shouldRemind(s.frequency, s.lastReminderKey, todayKey)
}

/** 记录已提醒：仅写 lastReminderKey；调用方传当天日期键 */
export function markMemoryReminded(todayKey: string): PhotoMemoryData {
  const cur = loadPhotoMemory()
  if (!isValidDateKey(todayKey)) return cur
  if (cur.lastReminderKey === todayKey) return cur
  return save({ ...cur, lastReminderKey: todayKey })
}
