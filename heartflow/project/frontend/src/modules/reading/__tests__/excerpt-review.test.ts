import { describe, expect, it } from 'vitest'
import type { Excerpt } from '../reading-content'
import {
  excerptSourceName,
  excerptSourceStats,
  filterExcerpts,
  localDayKey,
  pickDailyExcerpt,
} from '../excerpt-review'

function ex(id: string, overrides: Partial<Excerpt> = {}): Excerpt {
  return {
    id,
    source: '书甲',
    text: '摘录正文',
    note: '',
    createdAt: '2026-12-20T08:00:00.000Z',
    color: '#e8c07a',
    ...overrides,
  }
}

describe('摘录每日回看与检索 excerpt-review', () => {
  const list = [
    ex('1', { source: '书甲', text: '知行合一', note: '行动', color: '#e8c07a' }),
    ex('2', { source: '书乙', text: '静能生慧', note: '安定', color: '#9bb08a' }),
    ex('3', { source: '书甲', text: '山高水长', note: '', color: '#8aa9c9' }),
    ex('4', { source: '', text: '未标来源', note: '随手记', color: '#e8c07a' }),
  ]

  it('来源统计按条数降序，空来源归为未命名文本', () => {
    expect(excerptSourceName(ex('x', { source: '  ' }))).toBe('未命名文本')
    const stats = excerptSourceStats(list)
    expect(stats[0]).toEqual({ name: '书甲', count: 2 })
    expect(stats.map(s => s.name)).toContain('未命名文本')
  })

  it('标记色 / 来源 / 关键词可组合筛选，关键词覆盖正文、想法、来源', () => {
    expect(filterExcerpts(list, { mark: '#e8c07a' }).map(e => e.id)).toEqual(['1', '4'])
    expect(filterExcerpts(list, { source: '书甲' }).map(e => e.id)).toEqual(['1', '3'])
    expect(filterExcerpts(list, { query: '安定' }).map(e => e.id)).toEqual(['2'])
    expect(filterExcerpts(list, { query: '书乙' }).map(e => e.id)).toEqual(['2'])
    expect(filterExcerpts(list, { mark: '#e8c07a', source: '书甲', query: '行动' }).map(e => e.id)).toEqual(['1'])
    expect(filterExcerpts(list, { query: '不存在' })).toEqual([])
  })

  it('同一天稳定选中同一条，换一条可在结果内轮换遍历', () => {
    const day = '2026-12-20'
    const first = pickDailyExcerpt(list, day)
    expect(first).toBeTruthy()
    expect(pickDailyExcerpt(list, day, 0)?.id).toBe(first?.id)
    const ids = [0, 1, 2, 3].map(offset => pickDailyExcerpt(list, day, offset)?.id)
    expect(new Set(ids).size).toBe(list.length)
    expect(pickDailyExcerpt([], day)).toBeNull()
    expect(pickDailyExcerpt(list, day, -1)?.id).toBe(ids[3])
  })

  it('日期键使用本地年月日', () => {
    expect(localDayKey(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-20')
  })
})