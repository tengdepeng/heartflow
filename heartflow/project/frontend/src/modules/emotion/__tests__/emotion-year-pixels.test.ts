import { describe, it, expect } from 'vitest'
import type { EmotionRecord } from '../types'
import { dominantType, buildYearPixels, pixelMonthLabels } from '../emotion-year-pixels'

function rec(type: EmotionRecord['type'], day: string): EmotionRecord {
  return { id: Math.random().toString(36).slice(2), type, note: '', createdAt: `${day}T10:00:00.000Z` }
}

describe('emotion-year-pixels（INCR-559）', () => {
  it('dominantType 取出现最多者', () => {
    expect(dominantType([rec('happy', '2026-01-01'), rec('happy', '2026-01-01'), rec('sad', '2026-01-01')])).toBe('happy')
    expect(dominantType([])).toBeNull()
  })

  it('buildYearPixels 仅纳入指定年份 + 全 53 周', () => {
    const records = [rec('happy', '2026-03-15'), rec('sad', '2026-12-31'), rec('happy', '2025-12-31')]
    const { weeks, stats } = buildYearPixels(records, 2026)
    // 2026 闰年 365 天 → 53 周（最后一周可能不足 7 天）
    expect(weeks.length).toBe(53)
    // 仅 2 条落在 2026
    expect(stats.totalDays).toBe(2)
  })

  it('streak 从年末向后连续计数', () => {
    const records = [rec('happy', '2026-12-31'), rec('happy', '2026-12-30'), rec('sad', '2026-12-29')]
    const { stats } = buildYearPixels(records, 2026)
    expect(stats.streak).toBe(3)
  })

  it('byType 按主导情绪统计天数', () => {
    const { stats } = buildYearPixels([rec('happy', '2026-06-01'), rec('happy', '2026-06-02')], 2026)
    expect(stats.byType.happy).toBe(2)
  })

  it('pixelMonthLabels 输出月份标签', () => {
    const { weeks } = buildYearPixels([], 2026)
    const labels = pixelMonthLabels(weeks)
    expect(labels.some(l => l.label === '1月')).toBe(true)
    expect(labels.some(l => l.label === '12月')).toBe(true)
  })
})
