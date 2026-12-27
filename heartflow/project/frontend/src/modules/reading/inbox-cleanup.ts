// ============================================================
// 待读箱 · 积压清理提醒（借鉴 Pocket 的待读清理）
// 纯函数：计算放置天数、识别超过 7 天未读的积压条目、筛选视图。
// ============================================================
import type { InboxItem } from './inbox'

export const INBOX_STALE_DAYS = 7
export type InboxFilterMode = 'all' | 'pending' | 'stale' | 'read'

const DAY_MS = 24 * 60 * 60 * 1000

/** 放置天数（向下取整，不出现负数） */
export function inboxAgeDays(createdAt: string | number | Date, now: Date = new Date()): number {
  const t = new Date(createdAt).getTime()
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.floor((now.getTime() - t) / DAY_MS))
}

export function isInboxStale(
  item: Pick<InboxItem, 'status' | 'createdAt'>,
  now: Date = new Date(),
  staleDays: number = INBOX_STALE_DAYS,
): boolean {
  return item.status === 'pending' && inboxAgeDays(item.createdAt, now) >= staleDays
}

export interface InboxCleanupSummary {
  total: number
  pending: number
  read: number
  stale: number
  staleIds: string[]
}

export function inboxCleanupSummary(
  list: InboxItem[],
  now: Date = new Date(),
  staleDays: number = INBOX_STALE_DAYS,
): InboxCleanupSummary {
  const staleIds = list.filter(it => isInboxStale(it, now, staleDays)).map(it => it.id)
  return {
    total: list.length,
    pending: list.filter(it => it.status === 'pending').length,
    read: list.filter(it => it.status === 'read').length,
    stale: staleIds.length,
    staleIds,
  }
}

export function filterInboxItems(
  list: InboxItem[],
  mode: InboxFilterMode,
  now: Date = new Date(),
  staleDays: number = INBOX_STALE_DAYS,
): InboxItem[] {
  if (mode === 'pending') return list.filter(it => it.status === 'pending')
  if (mode === 'read') return list.filter(it => it.status === 'read')
  if (mode === 'stale') return list.filter(it => isInboxStale(it, now, staleDays))
  return list
}