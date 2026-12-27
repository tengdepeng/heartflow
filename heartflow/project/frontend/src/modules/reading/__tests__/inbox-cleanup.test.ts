import { describe, expect, it } from 'vitest'
import type { InboxItem } from '../inbox'
import {
  INBOX_STALE_DAYS, filterInboxItems, inboxAgeDays, inboxCleanupSummary, isInboxStale,
} from '../inbox-cleanup'

const NOW = new Date('2026-12-20T12:00:00.000Z')

function item(id: string, daysAgo: number, status: InboxItem['status'] = 'pending'): InboxItem {
  return {
    id,
    title: `条目 ${id}`,
    contentHash: `h${id}`,
    tags: [],
    createdAt: new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
    status,
  }
}

describe('待读箱积压清理 inbox-cleanup', () => {
  const list = [
    item('fresh', 1),
    item('week', 7),
    item('month', 30),
    item('read-old', 20, 'read'),
  ]

  it('按整天计算放置天数，异常时间回退 0', () => {
    expect(inboxAgeDays(NOW.toISOString(), NOW)).toBe(0)
    expect(inboxAgeDays(item('a', 3).createdAt, NOW)).toBe(3)
    expect(inboxAgeDays('not-a-date', NOW)).toBe(0)
  })

  it('仅待读且满 7 天算积压；已读旧条目不算', () => {
    expect(INBOX_STALE_DAYS).toBe(7)
    expect(isInboxStale(list[0], NOW)).toBe(false)
    expect(isInboxStale(list[1], NOW)).toBe(true)
    expect(isInboxStale(list[2], NOW)).toBe(true)
    expect(isInboxStale(list[3], NOW)).toBe(false)
  })

  it('汇总总数 / 待读 / 已读 / 积压 ID', () => {
    expect(inboxCleanupSummary(list, NOW)).toEqual({
      total: 4,
      pending: 3,
      read: 1,
      stale: 2,
      staleIds: ['week', 'month'],
    })
  })

  it('筛选模式：全部 / 待读 / 积压 / 已读', () => {
    expect(filterInboxItems(list, 'all', NOW).map(i => i.id)).toEqual(['fresh', 'week', 'month', 'read-old'])
    expect(filterInboxItems(list, 'pending', NOW).map(i => i.id)).toEqual(['fresh', 'week', 'month'])
    expect(filterInboxItems(list, 'stale', NOW).map(i => i.id)).toEqual(['week', 'month'])
    expect(filterInboxItems(list, 'read', NOW).map(i => i.id)).toEqual(['read-old'])
  })
})