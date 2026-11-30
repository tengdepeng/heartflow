import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  groupAnchorsByDate,
  parseDateText,
  startOfDay,
  diffDays,
  isSameWeek,
  formatGroupTitle,
} from '../daily-anchor-date'
import type { Anchor } from '../types'

function makeAnchor(id: string, targetDate: string): Anchor {
  return { id, text: id, targetDate, createdAt: '2026-11-30T08:00:00.000Z' } as Anchor
}

describe('daily-anchor-date', () => {
  describe('groupAnchorsByDate', () => {
    it('按 targetDate 分组并保持首次出现顺序', () => {
      const groups = groupAnchorsByDate([
        makeAnchor('a1', '2026-12-01'),
        makeAnchor('a2', '2026-11-30'),
        makeAnchor('a3', '2026-12-01'),
      ])
      expect(groups).toEqual([
        { date: '2026-12-01', items: [expect.objectContaining({ id: 'a1' }), expect.objectContaining({ id: 'a3' })] },
        { date: '2026-11-30', items: [expect.objectContaining({ id: 'a2' })] },
      ])
    })

    it('空列表返回空数组', () => {
      expect(groupAnchorsByDate([])).toEqual([])
    })
  })

  describe('parseDateText', () => {
    it('解析 YYYY-MM-DD 为本地日期', () => {
      expect(parseDateText('2026-11-30')?.getFullYear()).toBe(2026)
      expect(parseDateText('2026-11-30')?.getMonth()).toBe(10)
      expect(parseDateText('2026-11-30')?.getDate()).toBe(30)
    })

    it('非法输入返回 null', () => {
      expect(parseDateText('bad')).toBeNull()
      expect(parseDateText('2026-00-10')).toBeNull()
      expect(parseDateText('2026-11')).toBeNull()
      expect(parseDateText('')).toBeNull()
    })
  })

  describe('startOfDay / diffDays', () => {
    it('startOfDay 清零时分秒毫秒', () => {
      const d = startOfDay(new Date(2026, 10, 30, 15, 42, 17, 321))
      expect(d.getHours()).toBe(0)
      expect(d.getMinutes()).toBe(0)
      expect(d.getSeconds()).toBe(0)
      expect(d.getMilliseconds()).toBe(0)
    })

    it('diffDays 跨月跨年按整日计数', () => {
      expect(diffDays(new Date(2026, 10, 30), new Date(2026, 11, 1))).toBe(1)
      expect(diffDays(new Date(2026, 11, 31), new Date(2027, 0, 1))).toBe(1)
      expect(diffDays(new Date(2026, 10, 30), new Date(2026, 10, 30))).toBe(0)
    })
  })

  describe('isSameWeek', () => {
    it('以周日为周首，含起止边界', () => {
      const base = new Date(2026, 10, 30) // 周一
      expect(isSameWeek(new Date(2026, 10, 29), base)).toBe(true) // 周日（周首）
      expect(isSameWeek(new Date(2026, 11, 5), base)).toBe(true) // 周六（周末）
      expect(isSameWeek(new Date(2026, 11, 6), base)).toBe(false) // 下周日
      expect(isSameWeek(new Date(2026, 10, 28), base)).toBe(false) // 上周六
    })
  })

  describe('formatGroupTitle', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 30, 12, 0, 0)) })
    afterEach(() => { vi.useRealTimers() })

    it('今天与明天', () => {
      expect(formatGroupTitle('2026-11-30')).toBe('今天')
      expect(formatGroupTitle('2026-12-01')).toBe('明天')
    })

    it('本周内显示「本周X」', () => {
      expect(formatGroupTitle('2026-12-03')).toBe('本周四')
      expect(formatGroupTitle('2026-11-29')).toBe('本周日')
    })

    it('本周外同年显示月日周X，跨年带年份', () => {
      expect(formatGroupTitle('2026-12-06')).toBe('12月6日·周日')
      expect(formatGroupTitle('2027-01-01')).toBe('2027年1月1日·周五')
    })

    it('非法日期原样返回', () => {
      expect(formatGroupTitle('bad')).toBe('bad')
    })
  })
})
