// ============================================================
// 复习负载预测 · 纯函数单测
// ============================================================
import { describe, it, expect } from 'vitest'
import type { Flashcard } from '../spaced-repetition'
import { buildReviewForecast } from '../review-forecast'

function card(id: string, nextReviewAt: string | null): Flashcard {
  return {
    id,
    front: 'Q' + id,
    back: 'A' + id,
    deck: '默认',
    tags: [],
    createdAt: '2026-08-20T00:00:00.000Z',
    sm2: {
      repetitions: 0,
      easiness: 2.5,
      interval: 0,
      lastReviewedAt: null,
      nextReviewAt,
    },
  }
}

describe('buildReviewForecast', () => {
  const now = new Date(2026, 11, 27, 10, 0, 0)

  it('返回 7 天桶与中文标签', () => {
    const f = buildReviewForecast([], 7, now)
    expect(f.length).toBe(7)
    expect(f[0].label).toBe('今天')
    expect(f[1].label).toBe('明天')
    expect(f[0].dateKey).toBe('2026-12-27')
    expect(f[6].dateKey).toBe('2027-01-02')
  })

  it('逾期与无下次时间归今天，未来归对应天，超出窗口忽略', () => {
    const cards = [
      card('1', new Date(2026, 11, 20).toISOString()),
      card('2', null),
      card('3', new Date(2026, 11, 29, 9).toISOString()),
      card('4', new Date(2027, 0, 20).toISOString()),
    ]
    const f = buildReviewForecast(cards, 7, now)
    expect(f[0].due).toBe(2)
    expect(f[2].due).toBe(1)
    expect(f.reduce((s, d) => s + d.due, 0)).toBe(3)
  })

  it('days 小于 1 时至少返回 1 天', () => {
    expect(buildReviewForecast([], 0, now).length).toBe(1)
  })
})
