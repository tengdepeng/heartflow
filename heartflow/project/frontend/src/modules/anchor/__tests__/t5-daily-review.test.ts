// ============================================================
// T5-6 · buildDailyReview 纯函数（确定性抽样，零 Math.random / 零新存储）
// ============================================================
import { describe, it, expect } from 'vitest'
import { buildDailyReview, reviewHash } from '../daily-review'
import type { PhotoOnThisDayItem } from '../photo-diary-analytics'
import type { Snippet } from '../../output/clipboard'
import type { AnchorJournal } from '../anchor-journal'

const snippet = (id: string, content: string): Snippet => ({
  id, title: id, content, createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z', usageCount: 0,
})
const journal = (id: string, content: string): AnchorJournal => ({
  id, anchorId: 'a', title: id, content, type: 'diary',
  linkedAnchorIds: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
})
const photo = (date: string, thumb: string, caption: string): PhotoOnThisDayItem => ({
  date, yearsAgo: 2,
  entry: {
    id: `e_${date}`, date, images: ['IMG'], thumbs: [thumb], captions: [caption],
    tags: [[]], edits: [null], favorites: [false], createdAt: '2026-01-01T00:00:00.000Z',
  },
})

describe('T5-6 · reviewHash 确定性', () => {
  it('同键恒定、不同键可不同、返回非负整数', () => {
    expect(reviewHash('2026-11-27')).toBe(reviewHash('2026-11-27'))
    expect(reviewHash('2026-11-27')).not.toBe(reviewHash('2026-11-27#s'))
    expect(Number.isInteger(reviewHash('2026-11-27'))).toBe(true)
    expect(reviewHash('2026-11-27')).toBeGreaterThanOrEqual(0)
  })
})

describe('T5-6 · buildDailyReview', () => {
  const photos = [photo('2023-11-27', 'TH1', '三年前'), photo('2024-11-27', 'TH2', '两年前')]
  const snippets = [snippet('s1', '片段一'), snippet('s2', '片段二'), snippet('s3', '片段三')]
  const journals = [journal('j1', '手札一'), journal('j2', '手札二')]

  it('同日两次调用结果逐字节一致（确定性抽样）', () => {
    const a = buildDailyReview({ photos, snippets, journals, today: '2026-11-27' })
    const b = buildDailyReview({ photos, snippets, journals, today: '2026-11-27' })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(a.dateKey).toBe('2026-11-27')
    expect(photos.some(p => p.date === a.photo?.date)).toBe(true)
    expect(snippets.some(s => s.content === a.snippet)).toBe(true)
    expect(journals.some(j => j.content === a.journal)).toBe(true)
  })

  it('跨日可不同（抽样随日期键轮换）', () => {
    const a = buildDailyReview({ photos, snippets, journals, today: '2026-11-27' })
    const b = buildDailyReview({ photos, snippets, journals, today: '2026-11-28' })
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b))
  })

  it('三类全空 ⇒ 只有 dateKey，无任何造假内容', () => {
    const card = buildDailyReview({ photos: [], snippets: [], journals: [], today: '2026-11-27' })
    expect(card).toEqual({ dateKey: '2026-11-27' })
    expect(card.photo).toBeUndefined()
    expect(card.snippet).toBeUndefined()
    expect(card.journal).toBeUndefined()
  })

  it('某类无数据时仅该字段缺省，其它字段照常给出', () => {
    const card = buildDailyReview({ photos: [], snippets, journals: [], today: '2026-11-27' })
    expect(card.photo).toBeUndefined()
    expect(card.journal).toBeUndefined()
    expect(snippets.some(s => s.content === card.snippet)).toBe(true)
  })
})
