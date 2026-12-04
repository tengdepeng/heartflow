// ============================================================
// E4 · 轨迹回放配置 KV（默认关 / fail-soft / 深拷贝）
// ------------------------------------------------------------
// 只存 enabled 与 selectedDate（定长 YYYY-MM-DD 或空），
// 不 import photo-diary.ts；默认关零写入，load* 只读。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_ROUTE_REPLAY_KEY = 'hf:anchor:photo_route_replay'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export interface RouteReplayConfig {
  version: 1
  enabled: boolean
  selectedDate: string
}

export const DEFAULT_ROUTE_REPLAY_CONFIG: RouteReplayConfig = {
  version: 1, enabled: false, selectedDate: '',
}

function isValidDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !DATE_RE.test(raw)) return false
  const y = Number(raw.slice(0, 4))
  const m = Number(raw.slice(5, 7))
  const d = Number(raw.slice(8, 10))
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

export function normalizeRouteReplayConfig(raw: unknown): RouteReplayConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ROUTE_REPLAY_CONFIG }
  const d = raw as Partial<RouteReplayConfig>
  return {
    version: 1,
    enabled: d.enabled === true,
    selectedDate: isValidDateKey(d.selectedDate) ? d.selectedDate : '',
  }
}

export function loadRouteReplayConfig(): RouteReplayConfig {
  return normalizeRouteReplayConfig(getKV<RouteReplayConfig | null>(PHOTO_ROUTE_REPLAY_KEY, null))
}

function save(config: RouteReplayConfig): RouteReplayConfig {
  const next = normalizeRouteReplayConfig(config)
  setKV(PHOTO_ROUTE_REPLAY_KEY, { version: 1, enabled: next.enabled, selectedDate: next.selectedDate })
  return next
}

export function setRouteReplayEnabled(enabled: boolean): RouteReplayConfig {
  return save({ ...loadRouteReplayConfig(), enabled: enabled === true })
}
export function setRouteReplaySelectedDate(date: string): RouteReplayConfig {
  return save({ ...loadRouteReplayConfig(), selectedDate: date })
}
