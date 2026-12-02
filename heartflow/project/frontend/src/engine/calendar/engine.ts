// ============================================================
// 日历同步 · 去重引擎（对标差距 #2）
//
// 核心教训（经验 2273388）：多源重复的根因是"身份字段不一致"
// 解法：
//   1) UID 映射缓存（primary）：每源 UID 都记到同一事件组
//   2) 备用三要素哈希（secondary）：start_ms + title + location 归一化 hash
//   3) 时间窗口：只拉 [today-W, today+W]，避免历史爆炸
//   4) 冲突策略：默认 last_write_wins，可配置
//
// 所有持久化 → KV（hf:calendar:*），不碰 storage/core.ts
// ============================================================

import { getKV, setKV } from '../storage/kv'
import type { CalendarEvent, ConflictStrategy, SyncResult } from './types'

const KV_UID_MAP = 'hf:calendar:uid_map'        // 规范化 key → canonicalId
const KV_EVENT_POOL = 'hf:calendar:events'       // canonicalId → Event
const KV_META = 'hf:calendar:meta'               // 全局元信息（版本号 / 统计）

/** 三要素哈希：归一化后 sha256 截断（纯前端用简单 hash） */
function hash3(event: Pick<CalendarEvent, 'start' | 'title' | 'location'>): string {
  const titleNorm = normalizeForMatch(event.title)
  const locNorm = normalizeForMatch(event.location ?? '')
  const payload = `${event.start}|${titleNorm}|${locNorm}`
  return simpleHash(payload)
}

/** 归一化：去全角空格 + trim + 小写 + 标点剔除 */
function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/\u3000/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
}

/** 简单哈希（纯 JS，0-9a-f 8 位，碰撞概率 < 1/4B） */
function simpleHash(s: string): string {
  let h1 = 0xdeadbeef ^ 0
  let h2 = 0x41c6ce57 ^ s.length
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const n = (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16)
  return n.slice(0, 16)
}

/** 事件规范化（落池前） */
function normalize(e: CalendarEvent): CalendarEvent {
  return {
    ...e,
    title: e.title.trim(),
    description: (e.description ?? '').trim(),
    location: e.location?.trim(),
    attendees: [...(e.attendees ?? [])],
    status: e.status ?? 'confirmed',
    isAllDay: !!e.isAllDay,
  }
}

// ============================================================
// 持久化读写（KV 封装）
// ============================================================

interface UIDMapEntry {
  /** 该 UID 所属的 canonicalId */
  canonicalId: string
  /** 记录写入时间 */
  since: number
}

function readUIDMap(): Record<string, UIDMapEntry> {
  return getKV<Record<string, UIDMapEntry>>(KV_UID_MAP, {})
}

function writeUIDMap(m: Record<string, UIDMapEntry>): void {
  setKV(KV_UID_MAP, m)
}

function readEventPool(): Record<string, CalendarEvent> {
  return getKV<Record<string, CalendarEvent>>(KV_EVENT_POOL, {})
}

function writeEventPool(pool: Record<string, CalendarEvent>): void {
  setKV(KV_EVENT_POOL, pool)
}

// ============================================================
// 去重 + 合并核心
// ============================================================

/**
 * 把一批源事件合并进全局池。
 * 内部逻辑（经验 2273388 的三点）：
 *   1) 查 UID 映射表 → 命中则走同组更新
 *   2) 查三要素哈希 → 命中则把新 UID 归并进同组
 *   3) 两个都没命中 → 新建 canonicalId + 登记
 *
 * 返回本次同步的完整统计：added/updated/skipped/removed
 */
export function mergeEvents(
  incoming: CalendarEvent[],
  opts: {
    /** 源 id，incoming 里每个 event.sourceId 应该一致（默认参数下缺省，真实调用点均显式传入） */
    sourceId?: string
    /** 同步窗口（天）；超过窗口外的事件直接跳过 */
    windowDays?: number
    /** 冲突策略 */
    strategy?: ConflictStrategy
  } = {},
): SyncResult {
  const t0 = performance.now()
  const { sourceId } = opts
  const windowDays = opts.windowDays ?? 30
  const strategy = opts.strategy ?? 'last_write_wins'

  const uidMap = readUIDMap()
  const pool = readEventPool()
  const h3Index = new Map<string, string>() // h3 → canonicalId（构建）
  for (const [cid, ev] of Object.entries(pool)) {
    h3Index.set(hash3(ev), cid)
  }

  let added = 0, updated = 0, skipped = 0
  const newUIDs = new Set<string>()
  const now = Date.now()

  for (const raw of incoming) {
    const e = normalize(raw)
    // 窗口过滤
    const today = new Date()
    const t00 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    const winMs = windowDays * 86400_000
    if (e.end < t00 - winMs || e.start > t00 + winMs) {
      skipped++
      continue
    }

    // canonicalKey：{sourceId}:{uid}
    const uidKey = `${e.sourceId}:${e.uid}`
    let canonicalId: string | undefined

    // 路径 1：UID 直接命中
    const uMapEntry = uidMap[uidKey]
    if (uMapEntry) {
      canonicalId = uMapEntry.canonicalId
    } else {
      // 路径 2：三要素哈希命中（兜底）
      const h = hash3(e)
      canonicalId = h3Index.get(h)
      if (canonicalId) {
        // 命中 → 登记新 UID 到同组
        uidMap[uidKey] = { canonicalId, since: now }
      }
    }

    if (!canonicalId) {
      // 路径 3：全新 → 生成 canonicalId
      canonicalId = buildCanonicalId(e)
      uidMap[uidKey] = { canonicalId, since: now }
      h3Index.set(hash3(e), canonicalId)
      pool[canonicalId] = { ...e, uid: canonicalId, sourceId: '*' }
      added++
    } else {
      // 路径 4：同组更新
      const existing = pool[canonicalId]
      const merged = resolveConflict(existing, e, strategy)
      if (eventsEqual(existing, merged)) {
        skipped++
      } else {
        pool[canonicalId] = merged
        updated++
      }
    }

    newUIDs.add(uidKey)
  }

  // removed：source 在上次同步出现过但这次不出现 → 标记 removed
  const prevSourceKeys = Object.keys(uidMap).filter((k) => k.startsWith(`${sourceId}:`))
  let removed = 0
  for (const key of prevSourceKeys) {
    if (!newUIDs.has(key)) {
      // 源端消失（被取消 / 删除）——默认保留 30 天再物理移除（此处只标记）
      const cid = uidMap[key].canonicalId
      if (pool[cid]) {
        pool[cid] = { ...pool[cid], status: 'cancelled' }
        removed++
      }
    }
  }

  writeUIDMap(uidMap)
  writeEventPool(pool)

  return {
    sourceId: sourceId!,
    added,
    updated,
    skipped,
    removed,
    ok: true,
    error: '',
    durationMs: Math.round(performance.now() - t0),
  }
}

/** 生成 canonicalId：ca_ + 短 hash(title|start) */
function buildCanonicalId(e: CalendarEvent): string {
  const raw = `ca:${e.start}:${normalizeForMatch(e.title)}`
  return 'ca_' + simpleHash(raw)
}

/** 两个事件内容是否完全一致（用于 updated vs skipped 判定） */
function eventsEqual(a: CalendarEvent, b: CalendarEvent): boolean {
  return a.title === b.title
    && a.start === b.start
    && a.end === b.end
    && (a.location ?? '') === (b.location ?? '')
    && a.description === b.description
    && a.isAllDay === b.isAllDay
    && a.status === b.status
}

/**
 * 冲突解决：两个不同源看到同一个事件时怎么合并。
 * 默认 last_write_wins：lastSyncedAt 更晚的为准。
 */
function resolveConflict(existing: CalendarEvent, incoming: CalendarEvent, strategy: ConflictStrategy): CalendarEvent {
  switch (strategy) {
    case 'earliest_start_wins':
      return incoming.start < existing.start ? incoming : existing
    case 'prefer_priority_source':
      // 简单策略：incoming 总是覆盖，由调用方在必要时 reverse 顺序
      return incoming
    case 'merge_manual': {
      // 手动合并：取更长的标题 / 更完整的描述 / 合并 attendees
      const attendees = new Set([...(existing.attendees ?? []), ...(incoming.attendees ?? [])])
      return {
        ...existing,
        title: existing.title.length > incoming.title.length ? existing.title : incoming.title,
        description: existing.description.length > incoming.description.length ? existing.description : incoming.description,
        location: existing.location || incoming.location,
        attendees: [...attendees],
        status: existing.status === 'confirmed' ? existing.status : incoming.status,
        lastSyncedAt: Math.max(existing.lastSyncedAt, incoming.lastSyncedAt),
      }
    }
    case 'last_write_wins':
    default:
      return incoming.lastSyncedAt >= existing.lastSyncedAt ? incoming : existing
  }
}

// ============================================================
// 查询 API（从全局池）
// ============================================================

/** 按时间窗口查询事件（返回 canonical 形式） */
export function queryEvents(range: { start: number; end: number }): CalendarEvent[] {
  const pool = readEventPool()
  return Object.values(pool)
    .filter((e) => e.end >= range.start && e.start <= range.end && e.status !== 'cancelled')
    .sort((a, b) => a.start - b.start)
}

/** 按 sourceId 查询（源端视角） */
export function queryBySource(sourceId: string): CalendarEvent[] {
  const uidMap = readUIDMap()
  const pool = readEventPool()
  const result: CalendarEvent[] = []
  const seen = new Set<string>()
  for (const [uidKey, entry] of Object.entries(uidMap)) {
    if (!uidKey.startsWith(`${sourceId}:`)) continue
    if (seen.has(entry.canonicalId)) continue
    seen.add(entry.canonicalId)
    const e = pool[entry.canonicalId]
    if (e) result.push(e)
  }
  return result.sort((a, b) => a.start - b.start)
}

/** 池总量统计 */
export function poolStats(): { total: number; byStatus: Record<string, number> } {
  const pool = readEventPool()
  const byStatus: Record<string, number> = {}
  for (const e of Object.values(pool)) {
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
  }
  return { total: Object.keys(pool).length, byStatus }
}

/** 清空（重置 KV） */
export function clearCalendarPool(): void {
  setKV(KV_UID_MAP, {})
  setKV(KV_EVENT_POOL, {})
  setKV(KV_META, {})
}
