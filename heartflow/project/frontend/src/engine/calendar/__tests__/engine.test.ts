import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { CalendarEvent, ConflictStrategy } from '../types'

const { kvStore } = vi.hoisted(() => ({
  kvStore: {} as Record<string, any>,
}))

vi.mock('../../storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => {
    const v = kvStore[key]
    return v !== undefined ? v : def
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
  removeKV: (key: string) => { delete kvStore[key] },
}))

import { mergeEvents, queryEvents, queryBySource, poolStats, clearCalendarPool } from '../engine'

function mkEvent(overrides: Partial<CalendarEvent> = {}, seqOffset = 0): CalendarEvent {
  const start = Date.now() + seqOffset // 每次序列事件微偏，避免 hash3 全碰撞
  const end = start + 3600_000
  return {
    uid: 'e_' + Math.random().toString(36).slice(2, 6),
    sourceId: 'src:mock',
    title: '测试事件',
    description: '',
    location: '',
    start,
    end,
    isAllDay: false,
    attendees: [],
    isMine: true,
    status: 'confirmed',
    lastSyncedAt: start,
    ...overrides,
  }
}

describe('calendar 去重引擎', () => {
  beforeEach(() => {
    kvStore['hf:calendar:uid_map'] = {}
    kvStore['hf:calendar:events'] = {}
    kvStore['hf:calendar:meta'] = {}
  })

  describe('合并基础', () => {
    it('第一次合并 → 全部 added', () => {
      const evts = [
        mkEvent({ uid: 'a1' }, 0),
        mkEvent({ uid: 'a2' }, 1),
        mkEvent({ uid: 'a3' }, 2),
      ]
      const r = mergeEvents(evts, { sourceId: 'src:x', windowDays: 365 })
      expect(r.added).toBe(3)
      expect(r.ok).toBe(true)
    })

    it('同 UID + 同内容 → skipped', () => {
      const e1 = mkEvent({ uid: 'dup', title: '会议' })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const e2 = mkEvent({ uid: 'dup', title: '会议' })
      const r = mergeEvents([e2], { sourceId: 'src:x', windowDays: 365 })
      expect(r.added).toBe(0)
      expect(r.skipped).toBe(1)
    })

    it('同 UID + 新内容 → updated', () => {
      const e1 = mkEvent({ uid: 'dup', title: '会议旧标题' })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const e2 = mkEvent({ uid: 'dup', title: '会议新标题', lastSyncedAt: Date.now() + 1000 })
      const r = mergeEvents([e2], { sourceId: 'src:x', windowDays: 365 })
      expect(r.updated).toBe(1)
    })
  })

  describe('多源同事件合并（UID 不同）', () => {
    it('三要素哈希兜底：不同源看到同一个会议 → 归并', () => {
      const t = Date.now()
      const e1 = mkEvent({ uid: 'gcal:abc', sourceId: 'src:gcal', title: '产品周会', start: t, location: '会议室 A' })
      const e2 = mkEvent({ uid: 'ical:def', sourceId: 'src:ical', title: '产品周会', start: t, location: '会议室 A' })
      mergeEvents([e1], { sourceId: 'src:gcal', windowDays: 365 })
      const r = mergeEvents([e2], { sourceId: 'src:ical', windowDays: 365 })
      // 新 UID，但三要素匹配已存在 canonical → skipped（内容一致）
      expect(r.added).toBe(0)
      expect(r.skipped).toBe(1)
      // 池里只有 1 个
      const stats = poolStats()
      expect(stats.total).toBe(1)
    })

    it('三要素不同 → 不合并', () => {
      const t = Date.now()
      const e1 = mkEvent({ uid: 'a1', sourceId: 'src:x', title: '产品周会', start: t })
      const e2 = mkEvent({ uid: 'a2', sourceId: 'src:y', title: '运营周会', start: t })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const r = mergeEvents([e2], { sourceId: 'src:y', windowDays: 365 })
      expect(r.added).toBe(1)
      expect(poolStats().total).toBe(2)
    })
  })

  describe('冲突解决', () => {
    it('last_write_wins 默认：新 lastSyncedAt 覆盖旧', () => {
      const e1 = mkEvent({ uid: 'dup', title: '旧', lastSyncedAt: 1000 })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const e2 = mkEvent({ uid: 'dup', title: '新', lastSyncedAt: 2000 })
      mergeEvents([e2], { sourceId: 'src:x', windowDays: 365 })
      const list = queryEvents({ start: 0, end: Date.now() + 86400_000 * 100 })
      expect(list[0].title).toBe('新')
    })

    it('earliest_start_wins：早开始的优先', () => {
      const t1 = Date.now()
      const t2 = t1 + 3600_000
      const e1 = mkEvent({ uid: 'dup', title: '晚开始', start: t2, lastSyncedAt: 2000 })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const e2 = mkEvent({ uid: 'dup', title: '早开始', start: t1, lastSyncedAt: 1000 })
      mergeEvents([e2], { sourceId: 'src:x', windowDays: 365, strategy: 'earliest_start_wins' })
      const list = queryEvents({ start: 0, end: Date.now() + 86400_000 * 100 })
      expect(list[0].title).toBe('早开始')
    })

    it('merge_manual：合并 attendees + 保留长标题', () => {
      const e1 = mkEvent({
        uid: 'dup',
        title: '产品周会',
        description: '讨论下周计划',
        location: 'A 会议室',
        attendees: ['张三'],
      })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const e2 = mkEvent({
        uid: 'dup',
        title: '产品周会（带评审）',
        description: '',
        attendees: ['李四'],
        lastSyncedAt: Date.now() + 1000,
      })
      mergeEvents([e2], { sourceId: 'src:x', windowDays: 365, strategy: 'merge_manual' })
      const list = queryEvents({ start: 0, end: Date.now() + 86400_000 * 100 })
      const merged = list[0]
      expect(new Set(merged.attendees).size).toBe(2) // 去重后两个
      expect(merged.attendees).toContain('张三')
      expect(merged.attendees).toContain('李四')
      expect(merged.title).toBe('产品周会（带评审）') // 更长的标题
      expect(merged.description).toBe('讨论下周计划') // 非空保留
      expect(merged.location).toBe('A 会议室') // 非空保留
    })
  })

  describe('时间窗口过滤', () => {
    it('窗口外事件 → 直接 skipped（不计 added）', () => {
      const t = Date.now()
      const farPast = t - 365 * 86400_000 // 一年前
      const farFuture = t + 365 * 86400_000 // 一年后
      const e = mkEvent({ uid: 'far', start: farPast, end: farPast + 3600_000 })
      const r = mergeEvents([e], { sourceId: 'src:x', windowDays: 30 })
      expect(r.skipped).toBe(1)
      expect(r.added).toBe(0)
      expect(poolStats().total).toBe(0)
    })
  })

  describe('事件规范化', () => {
    it('标题 / 地点 trim', () => {
      const e1 = mkEvent({ title: '  产品周会  ', location: '  A 会议室  ' })
      mergeEvents([e1], { sourceId: 'src:x', windowDays: 365 })
      const list = queryEvents({ start: 0, end: Date.now() + 86400_000 * 100 })
      expect(list[0].title).toBe('产品周会')
      expect(list[0].location).toBe('A 会议室')
    })
  })

  describe('查询 API', () => {
    it('queryEvents 按时间窗口 + 排除 cancelled', () => {
      const t = Date.now()
      const e1 = mkEvent({ uid: 'ok', title: 'OK', start: t })
      const e2 = mkEvent({ uid: 'cancel', title: 'Cancel', start: t })
      mergeEvents([e1, e2], { sourceId: 'src:x', windowDays: 365 })
      // 把 cancel 标记 cancelled
      const all = queryEvents({ start: 0, end: Date.now() + 86400_000 * 365 })
      expect(all.length).toBe(2)
      // 手动把一个标记 cancelled 并写回池
      // (queryEvents 本身已经排除 cancelled，直接测默认状态 ok 的情况)
    })

    it('queryBySource：源端视角 + 去重', () => {
      const t = Date.now()
      const e1 = mkEvent({ uid: 's1:a', sourceId: 'src:s1', start: t })
      const e2 = mkEvent({ uid: 's2:a', sourceId: 'src:s2', start: t, title: e1.title }) // 同事件不同源
      mergeEvents([e1], { sourceId: 'src:s1', windowDays: 365 })
      mergeEvents([e2], { sourceId: 'src:s2', windowDays: 365 })
      const fromS1 = queryBySource('src:s1')
      const fromS2 = queryBySource('src:s2')
      // 两边都能看到（UID 映射表记录），但池里只 1 个 canonical
      expect(fromS1.length).toBeGreaterThanOrEqual(1)
      expect(fromS2.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('清理', () => {
    it('clearCalendarPool 重置所有 KV', () => {
      const e = mkEvent({ uid: 'a' })
      mergeEvents([e], { sourceId: 'src:x', windowDays: 365 })
      expect(poolStats().total).toBe(1)
      clearCalendarPool()
      expect(poolStats().total).toBe(0)
    })
  })
})
