// ============================================================
// 多日历同步 · API 层（对标差距 #2）
//
// 架构对齐 feeds 模块：
//   - Tauri 环境 → safeInvoke 调用 Rust cmd_calendar_* 命令
//   - 非 Tauri 环境 → 本地 KV fallback（用 calendar engine 模拟）
//
// Rust 侧命令（待实现）：
//   cmd_calendar_list_sources  → 列出已配置源
//   cmd_calendar_add_source    → 添加源
//   cmd_calendar_update_source → 改源
//   cmd_calendar_delete_source → 删源
//   cmd_calendar_fetch         → 拉取单源（返回事件 JSON）
//   cmd_calendar_fetch_all     → 批量拉取
//   cmd_calendar_upsert_event  → 写入单事件
//
// 本层严格只做"类型映射 + 错误收敛 + 降级兜底"
// ============================================================

import { safeInvoke } from '../tauri-bridge'
import { hasCapability } from '../../utils/platform'
import {
  getCalendarWriteTransport,
  tauriCalendarWriteTransport,
} from './write-transport'
import type {
  CalendarEvent,
  CalendarSource,
  CalendarSourceKind,
  CalendarCapabilities,
  SyncResult,
  ICalendarWriteResult,
} from './types'
import {
  mergeEvents,
  queryEvents as queryEventsFromPool,
  queryBySource as queryBySourceFromPool,
  poolStats,
} from './engine'
import { getKV, setKV } from '../storage/kv'

const KV_SOURCES = 'hf:calendar:sources'

const OAUTH_KINDS: CalendarSourceKind[] = ['google', 'outlook']

// ---- 类型映射（Rust 侧返回 snake_case 时转 camelCase）----

function toStr(raw: unknown): string {
  return typeof raw === 'string' ? raw : ''
}
function toNum(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
}
function toNumOrNull(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
}
function toBool(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw !== 0
  return false
}

export function mapSource(raw: Record<string, unknown>): CalendarSource {
  return {
    id: toStr(raw.id),
    kind: (raw.kind as CalendarSourceKind) ?? 'local',
    name: toStr(raw.name),
    enabled: toBool(raw.enabled),
    pollIntervalMin: toNum(raw.poll_interval_min),
    syncWindowDays: toNum(raw.sync_window_days) || 30,
    config: (raw.config as Record<string, unknown>) ?? {},
    status: (raw.status as CalendarSource['status']) ?? 'pending',
    lastFetchedAt: toNumOrNull(raw.last_fetched_at),
    nextFetchAt: toNumOrNull(raw.next_fetch_at),
    lastSuccessAt: toNumOrNull(raw.last_success_at),
    syncToken: toStr(raw.sync_token),
    failCount: toNum(raw.fail_count),
    lastError: toStr(raw.last_error),
    createdAt: toNum(raw.created_at),
    updatedAt: toNum(raw.updated_at),
  }
}

export function mapEvent(raw: Record<string, unknown>): CalendarEvent {
  return {
    uid: toStr(raw.uid),
    sourceId: toStr(raw.source_id),
    calendar: raw.calendar as string | undefined,
    title: toStr(raw.title),
    description: toStr(raw.description),
    location: raw.location as string | undefined,
    start: toNum(raw.start),
    end: toNum(raw.end),
    tz: raw.tz as string | undefined,
    isAllDay: toBool(raw.is_all_day),
    attendees: Array.isArray(raw.attendees) ? (raw.attendees as string[]) : [],
    isMine: toBool(raw.is_mine),
    status: (raw.status as CalendarEvent['status']) ?? 'confirmed',
    lastSyncedAt: toNum(raw.last_synced_at) || Date.now(),
    raw: raw.raw as Record<string, unknown> | undefined,
  }
}

// ============================================================
// 能力探测
// ============================================================

/** 前端启动时查一次能力（走 Tauri capability 系统） */
export function getCalendarCapabilities(): CalendarCapabilities {
  const tauriAvailable = hasCapability('tauriApi')
  const kinds: CalendarSourceKind[] = ['local', 'ical', 'mock']
  if (tauriAvailable) {
    // Tauri 后端支持 CalDAV / Apple / OAuth
    kinds.push('caldav', 'google', 'outlook', 'apple')
  }
  return {
    tauriBackend: tauriAvailable,
    availableKinds: kinds,
    defaultSyncWindow: 30,
    oauthKinds: tauriAvailable ? OAUTH_KINDS : [],
  }
}

// ============================================================
// 同步源 CRUD（先本地 KV fallback，Rust 侧实现后自动切换）
// ============================================================

export function listSources(): CalendarSource[] {
  return getKV<CalendarSource[]>(KV_SOURCES, [])
}

export function addSource(source: Omit<CalendarSource, 'id' | 'createdAt' | 'updatedAt' | 'lastFetchedAt' | 'lastSuccessAt' | 'nextFetchAt' | 'failCount' | 'lastError' | 'syncToken' | 'status'>): CalendarSource {
  const now = Date.now()
  const full: CalendarSource = {
    ...source,
    id: 's_' + Math.random().toString(36).slice(2, 10),
    status: 'pending',
    lastFetchedAt: null,
    lastSuccessAt: null,
    nextFetchAt: null,
    failCount: 0,
    lastError: '',
    syncToken: '',
    createdAt: now,
    updatedAt: now,
  }
  const list = listSources()
  list.push(full)
  setKV(KV_SOURCES, list)
  return full
}

export function updateSource(id: string, patch: Partial<CalendarSource>): boolean {
  const list = listSources()
  const idx = list.findIndex((s) => s.id === id)
  if (idx < 0) return false
  list[idx] = { ...list[idx], ...patch, updatedAt: Date.now() }
  setKV(KV_SOURCES, list)
  return true
}

export function deleteSource(id: string): boolean {
  const list = listSources()
  const filtered = list.filter((s) => s.id !== id)
  if (filtered.length === list.length) return false
  setKV(KV_SOURCES, filtered)
  return true
}

// ============================================================
// 拉取 + 合并（核心）
// ============================================================

/**
 * 从同步源拉取事件并合并进全局池。
 *
 * 依赖的命令：
 *   - cmd_calendar_fetch(sourceId) → 事件 JSON 数组（Rust 侧待实现）
 *   - 非 Tauri 环境 → 如果是 mock / local 源，用本地生成器模拟
 *     其他 kind 则返回 ok=false + error
 */
export async function fetchAndMerge(sourceId: string): Promise<SyncResult> {
  const source = listSources().find((s) => s.id === sourceId)
  if (!source) {
    return { sourceId, added: 0, updated: 0, skipped: 0, removed: 0, ok: false, error: '源不存在', durationMs: 0 }
  }

  const cap = getCalendarCapabilities()
  let rawEvents: CalendarEvent[] = []

  if (cap.tauriBackend) {
    // 走 Rust 命令（后端尚未实现时会返回 error）
    const res = await safeInvoke<string>('cmd_calendar_fetch', { sourceId })
    if (!res.success) {
      return { sourceId, added: 0, updated: 0, skipped: 0, removed: 0, ok: false, error: res.error ?? 'Rust 命令不可用', durationMs: 0 }
    }
    try {
      const arr = JSON.parse(res.data ?? '[]')
      rawEvents = arr.map((o: Record<string, unknown>) => mapEvent(o))
    } catch (err: any) {
      return { sourceId, added: 0, updated: 0, skipped: 0, removed: 0, ok: false, error: `事件解析失败: ${err.message}`, durationMs: 0 }
    }
  } else {
    // 本地 fallback：mock/local 源可用，其他返回错误
    if (source.kind === 'mock') {
      rawEvents = generateMockEvents(source, 30)
    } else if (source.kind === 'local') {
      // 本地手动事件暂存 → 直接从池里取
      rawEvents = queryBySourceFromPool(sourceId)
    } else {
      return { sourceId, added: 0, updated: 0, skipped: 0, removed: 0, ok: false, error: `源类型 ${source.kind} 需要 Tauri 后端支持`, durationMs: 0 }
    }
  }

  // 合并进池
  const result = mergeEvents(rawEvents, {
    sourceId: source.id,
    windowDays: source.syncWindowDays,
  })

  // 更新源状态
  updateSource(sourceId, {
    status: 'ok',
    lastFetchedAt: Date.now(),
    lastSuccessAt: Date.now(),
    failCount: 0,
    lastError: '',
  })

  return result
}

/** 拉取所有已启用的源（聚合批量同步） */
export async function fetchAll(opts?: { onSourceComplete?: (result: SyncResult) => void }): Promise<SyncResult[]> {
  const enabled = listSources().filter((s) => s.enabled)
  const results: SyncResult[] = []
  for (const s of enabled) {
    const r = await fetchAndMerge(s.id)
    results.push(r)
    opts?.onSourceComplete?.(r)
  }
  return results
}

// ============================================================
// 查询（从全局池读）
// ============================================================

export function listEvents(range: { start: number; end: number }): CalendarEvent[] {
  return queryEventsFromPool(range)
}

export function getPoolStats(): { total: number; byStatus: Record<string, number> } {
  return poolStats()
}

// ============================================================
// 写入（P0 软件层契约）
//   本地源 → 直接合并进 KV 事件池
//   外部源 → 只走 Rust 命令；后端未就绪时返回结构化 unsupported
//   失败路径一律不触碰本地事件池（写入失败不得改变本地状态）
// ============================================================

const WRITABLE_EXTERNAL_KINDS: CalendarSourceKind[] = ['caldav', 'google', 'outlook', 'apple']

function writeStatusOf(
  status: string | undefined,
  fallback: ICalendarWriteResult['status'],
): ICalendarWriteResult['status'] {
  return status === 'synced' || status === 'readonly' || status === 'unsupported' || status === 'error'
    ? status
    : fallback
}

export function createLocalCalendarEvent(input: {
  title: string
  start: number
  end: number
  description?: string
  location?: string
}): CalendarEvent {
  const now = Date.now()
  return {
    uid: `hf_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    sourceId: 'local',
    title: input.title.trim(),
    description: input.description?.trim() ?? '',
    location: input.location?.trim() || undefined,
    start: input.start,
    end: input.end,
    isAllDay: false,
    attendees: [],
    isMine: true,
    status: 'confirmed',
    lastSyncedAt: now,
  }
}

export async function writeEventToSource(sourceId: string, event: CalendarEvent): Promise<ICalendarWriteResult> {
  const source = listSources().find((s) => s.id === sourceId)
  if (!source) {
    return { ok: false, sourceId, status: 'error', error: '源不存在' }
  }
  if (event.end <= event.start || !event.title.trim()) {
    return { ok: false, sourceId, status: 'error', error: '事件标题或时间无效' }
  }

  if (source.kind === 'local' || source.kind === 'mock') {
    const payload: CalendarEvent = { ...event, sourceId, uid: event.uid || `hf_${Date.now().toString(36)}` }
    const result = mergeEvents([payload], { sourceId, windowDays: source.syncWindowDays || 365 })
    return {
      ok: result.ok,
      sourceId,
      status: result.ok ? 'synced' : 'error',
      error: result.error,
    }
  }
  if (source.kind === 'ical') {
    return { ok: false, sourceId, status: 'readonly', error: 'ical 源只读（无写入端点）' }
  }
  if (!WRITABLE_EXTERNAL_KINDS.includes(source.kind)) {
    return { ok: false, sourceId, status: 'unsupported', error: `源类型 ${source.kind} 不支持写入` }
  }
  const injectedTransport = getCalendarWriteTransport()
  if (!injectedTransport && !getCalendarCapabilities().tauriBackend) {
    return {
      ok: false,
      sourceId,
      status: 'unsupported',
      error: '当前环境无桌面写入后端；可在浏览器内查看与新增本地事件',
    }
  }

  // 注入传输优先（测试 / 未来桌面适配层）；未注入时仍走原 Tauri 命令，外部能力不被伪造。
  const transport = injectedTransport ?? tauriCalendarWriteTransport
  const ack = await transport({ sourceId, kind: source.kind, event, config: source.config })
  if (!ack.ok) {
    return {
      ok: false,
      sourceId,
      status: writeStatusOf(ack.status, 'error'),
      error: ack.error ?? '外部源未确认写入',
    }
  }
  return {
    ok: true,
    sourceId,
    status: writeStatusOf(ack.status, 'synced'),
    error: '',
  }
}

// ============================================================
// Mock 数据生成（无 Tauri 环境测试用）
// ============================================================

function generateMockEvents(source: CalendarSource, count: number): CalendarEvent[] {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const titles = ['周会', '健身', '学习 心流工坊', '冥想 15 分钟', '午餐约会', '写日报', '设计评审', '阅读']
  const events: CalendarEvent[] = []

  for (let i = 0; i < count; i++) {
    const offsetDays = Math.floor(Math.random() * (source.syncWindowDays || 30)) - 10
    const start = startOfToday + offsetDays * 86400_000 + 9 * 3600_000 + Math.floor(Math.random() * 4 * 3600_000)
    const end = start + (30 + Math.floor(Math.random() * 120)) * 60_000
    events.push({
      uid: `mock_${source.id}_${i}`,
      sourceId: source.id,
      calendar: source.name,
      title: titles[i % titles.length],
      description: '',
      location: Math.random() > 0.5 ? 'Home / Office' : undefined,
      start,
      end,
      isAllDay: Math.random() > 0.9,
      attendees: [],
      isMine: true,
      status: Math.random() > 0.95 ? 'tentative' : 'confirmed',
      lastSyncedAt: Date.now(),
    })
  }
  return events
}
