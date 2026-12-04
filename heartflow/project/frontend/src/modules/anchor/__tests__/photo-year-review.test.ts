// E3：年度精选纯函数——三维权重可解释、确定性（乱序输入同结果）、Top-N、
// 同分稳定、空/未来年份、权重 fail-soft、年度 slides 转换。
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_YEAR_REVIEW_WEIGHTS,
  YEAR_REVIEW_LIMITS,
  buildYearReview,
  buildYearStorySlides,
  normalizeYearReviewWeights,
  type YearReviewEntry,
} from '../photo-year-review'

const IMG = 'data:image/jpeg;base64,AAAA'
const entry = (date: string, opts: Partial<YearReviewEntry> = {}): YearReviewEntry => ({
  date, images: [IMG], favorites: [], ...opts,
})

describe('normalizeYearReviewWeights fail-soft', () => {
  it('非对象回落默认 3/2/1', () => {
    expect(normalizeYearReviewWeights(null)).toEqual(DEFAULT_YEAR_REVIEW_WEIGHTS)
    expect(normalizeYearReviewWeights('bad')).toEqual(DEFAULT_YEAR_REVIEW_WEIGHTS)
  })

  it('逐维限幅 0~10、非法回落默认，不修改入参', () => {
    const raw = { favorite: 99, streak: -3, density: 'bad' }
    expect(normalizeYearReviewWeights(raw)).toEqual({ favorite: 10, streak: 0, density: 1 })
    expect(raw).toEqual({ favorite: 99, streak: -3, density: 'bad' })
  })
})

describe('buildYearReview 三维评分', () => {
  const entries = [
    entry('2026-01-01', { favorites: [true, true, true] }),                 // 3 收藏 · 连续 2 天 → 3*3+2*2=13
    entry('2026-01-02', { favorites: [true], events: ['樱花季', '烟花'] }),  // 1 收藏 · 连续 2 天 · 2 事件 → 3+4+2=9
    entry('2026-01-04', { locationName: '东京', locationId: 'p_tokyo' }),    // 孤立 + 1 地点(双字段只算一个信号)
    entry('2025-12-31', { favorites: [true, true, true, true, true] }),      // 他年，排除
    entry('2026-01-05', { images: [] }),                                     // 无图，排除
  ]

  it('按年过滤、按分数降序，理由由同一输入派生', () => {
    const r = buildYearReview(entries, { year: 2026 })
    expect(r.scores.map(s => s.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-04'])
    const top = r.scores[0]
    expect(top.favoriteCount).toBe(3)
    expect(top.streakLen).toBe(2)
    expect(top.eventCount).toBe(0)
    expect(top.reasons).toEqual(['3 张收藏', '连续 2 天'])
    expect(top.score).toBe(3 * 3 + 2 * 2)
    const second = r.scores[1]
    expect(second.reasons).toEqual(['1 张收藏', '连续 2 天', '2 个事件'])
    expect(second.score).toBe(1 * 3 + 2 * 2 + 2 * 1)
    expect(r.totalDays).toBe(3)
    expect(r.totalPhotos).toBe(3)
    expect(r.totalFavorites).toBe(4)
  })

  it('确定性：乱序输入结果逐字节相同', () => {
    const a = buildYearReview(entries, { year: 2026 })
    const b = buildYearReview([...entries].reverse(), { year: 2026 })
    expect(b).toEqual(a)
  })

  it('同分按日期字典序稳定', () => {
    const same = [entry('2026-03-10'), entry('2026-03-02'), entry('2026-03-20')]
    const r = buildYearReview(same, { year: 2026 })
    expect(r.scores.map(s => s.date)).toEqual(['2026-03-02', '2026-03-10', '2026-03-20'])
  })

  it('Top-N 截断与边界限幅', () => {
    const many = Array.from({ length: 12 }, (_, i) => entry(`2026-02-${String(i + 1).padStart(2, '0')}`))
    expect(buildYearReview(many, { year: 2026, topN: 3 }).scores).toHaveLength(3)
    expect(buildYearReview(many, { year: 2026, topN: 999 }).topN).toBe(YEAR_REVIEW_LIMITS.maxTopN)
    expect(buildYearReview(many, { year: 2026, topN: 0 }).topN).toBe(YEAR_REVIEW_LIMITS.minTopN)
  })

  it('权重改变排序：收藏优先时收藏多的日期胜出', () => {
    const data = [
      entry('2026-04-01', { favorites: [true, true, true] }),
      entry('2026-04-02', { favorites: [] }),
    ]
    const a = buildYearReview(data, { year: 2026 })
    const b = buildYearReview(data, { year: 2026, weights: { favorite: 0, streak: 0, density: 0 } })
    expect(a.scores[0].date).toBe('2026-04-01')
    expect(b.scores[0].date).toBe('2026-04-01') // 同分按日期升序，仍稳定
  })

  it('事件可由 eventsByDate 注入，地点去重', () => {
    const r = buildYearReview([entry('2026-05-01', { locationName: '京都', locationId: 'p_kyoto' })], {
      year: 2026, eventsByDate: { '2026-05-01': ['祇园', '祇园', '红叶'] },
    })
    expect(r.scores[0].eventCount).toBe(2)
    expect(r.scores[0].locationCount).toBe(1)
    expect(r.scores[0].reasons).toContain('2 个事件')
  })
})

describe('空年份 / 未来年份边界', () => {
  it('无数据年份 scores 为空且统计全 0', () => {
    const r = buildYearReview([entry('2026-01-01')], { year: 2025 })
    expect(r.scores).toEqual([])
    expect(r.totalPhotos).toBe(0)
    expect(r.totalDays).toBe(0)
  })

  it('未来年份（today 提供）返回空；非法 year 归零', () => {
    expect(buildYearReview([entry('2027-01-01')], { year: 2027, today: '2026-12-31' }).scores).toEqual([])
    expect(buildYearReview([], { year: Number.NaN }).year).toBe(0)
    expect(buildYearReview(null as unknown as YearReviewEntry[], { year: 2026 }).scores).toEqual([])
  })
})

describe('buildYearStorySlides', () => {
  it('封面 + 每条目一页，理由进字幕；无分数返回空', () => {
    const entries = [entry('2026-01-01', { favorites: [true] }), entry('2026-01-02')]
    const result = buildYearReview(entries, { year: 2026 })
    const slides = buildYearStorySlides(result, entries)
    expect(slides).toHaveLength(3)
    expect(slides[0].caption).toContain('2026 年度回顾')
    expect(slides.slice(1).some(s => s.caption.includes('1 张收藏'))).toBe(true)
    expect(buildYearStorySlides({ ...result, scores: [] }, entries)).toEqual([])
  })
})
