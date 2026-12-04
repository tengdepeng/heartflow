// E3：年度回顾配置 KV——默认关零写入、fail-soft 归一、CRUD、深拷贝
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_YEAR_REVIEW_CONFIG,
  PHOTO_YEAR_REVIEW_KEY,
  loadYearReviewConfig,
  normalizeYearReviewConfig,
  setYearReviewEnabled,
  setYearReviewTopN,
  setYearReviewWeight,
  setYearReviewYear,
} from '../photo-year-review-store'

beforeEach(() => clearAll())

describe('默认关零写入', () => {
  it('load 返回默认配置且不落任何 KV', () => {
    expect(loadYearReviewConfig()).toEqual(DEFAULT_YEAR_REVIEW_CONFIG)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })
})

describe('fail-soft 归一化', () => {
  it('非对象 / 缺字段 → 默认', () => {
    expect(normalizeYearReviewConfig(null)).toEqual(DEFAULT_YEAR_REVIEW_CONFIG)
    expect(normalizeYearReviewConfig('bad')).toEqual(DEFAULT_YEAR_REVIEW_CONFIG)
  })

  it('enabled 严格 true、year 0 或合法年、topN/权重限幅', () => {
    const d = normalizeYearReviewConfig({
      enabled: 1, year: 2026.5, topN: 999,
      weights: { favorite: 99, streak: -1, density: null },
    })
    expect(d).toEqual({
      version: 1, enabled: false, year: 0, topN: 50,
      weights: { favorite: 10, streak: 0, density: 1 },
    })
    const ok = normalizeYearReviewConfig({ enabled: true, year: 2026, topN: 0 })
    expect(ok.enabled).toBe(true)
    expect(ok.year).toBe(2026)
    expect(ok.topN).toBe(1)
  })
})

describe('CRUD 与持久化', () => {
  it('开关 / 年份 / TopN / 权重各自写入并持久化', async () => {
    setYearReviewEnabled(true)
    setYearReviewYear(2026)
    setYearReviewTopN(12)
    setYearReviewWeight('favorite', 5)
    const s = loadYearReviewConfig()
    expect(s.enabled).toBe(true)
    expect(s.year).toBe(2026)
    expect(s.topN).toBe(12)
    expect(s.weights).toEqual({ favorite: 5, streak: 2, density: 1 })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') ?? '{}')
    expect(raw.kvStore?.[PHOTO_YEAR_REVIEW_KEY]).toMatchObject({ enabled: true, year: 2026, topN: 12 })
  })

  it('深拷贝：调用方改权重对象不会污染存储', () => {
    setYearReviewEnabled(true)
    const snapshot = loadYearReviewConfig()
    snapshot.weights.favorite = 999
    expect(loadYearReviewConfig().weights.favorite).toBe(3)
  })
})
