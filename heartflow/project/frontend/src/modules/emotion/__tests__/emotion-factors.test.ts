import { describe, it, expect } from 'vitest'
import type { EmotionRecord } from '../types'
import {
  FACTOR_KEYS,
  FACTOR_META,
  avgValence,
  factorImpact,
  rankFactors,
  collectDayFactors,
  factorImpactFor,
} from '../emotion-factors'

function rec(type: EmotionRecord['type'], day: string): EmotionRecord {
  // 用本地时间串（无 Z），保证 getLocalDateKey 与本地日历日一致，规避时区漂移
  return { id: Math.random().toString(36).slice(2), type, note: '', createdAt: `${day}T12:00:00` }
}

describe('emotion-factors（INCR-558）', () => {
  it('FACTOR_META 覆盖四种因素', () => {
    for (const k of FACTOR_KEYS) expect(FACTOR_META[k]).toBeTruthy()
  })

  it('avgValence 平均价态', () => {
    expect(avgValence([rec('happy', '2026-10-01'), rec('sad', '2026-10-01')])).toBeCloseTo(0)
  })

  it('factorImpact 有/无因素日对比', () => {
    const dayFactors = [
      { dateKey: '2026-10-01', sleepMinutes: 480 },
      { dateKey: '2026-10-02' },
    ]
    const r = factorImpact('sleepMinutes', dayFactors, new Map([['2026-10-01', [rec('happy', '2026-10-01')]], ['2026-10-02', [rec('sad', '2026-10-02')]]]))
    expect(r.presentDays).toBe(1)
    expect(r.withFactor).toBeCloseTo(1)
    expect(r.withoutFactor).toBeCloseTo(-1)
  })

  it('rankFactors 按影响力绝对值排序', () => {
    const impacts = [
      { factor: 'sleepMinutes' as const, label: '睡眠', withFactor: 0, withoutFactor: 0, delta: 0.1, presentDays: 1 },
      { factor: 'exerciseMinutes' as const, label: '运动', withFactor: 0, withoutFactor: 0, delta: 0.9, presentDays: 1 },
    ]
    const ranked = rankFactors(impacts)
    expect(ranked[0].factor).toBe('exerciseMinutes')
  })

  it('collectDayFactors 聚合出 4 项影响力', () => {
    const dayFactors = [
      { dateKey: '2026-10-01', sleepMinutes: 480, exerciseMinutes: 30, focusMinutes: 60, mindfulnessMinutes: 10 },
      { dateKey: '2026-10-02' },
    ]
    const records = [rec('happy', '2026-10-01'), rec('sad', '2026-10-02')]
    const { impacts, days } = collectDayFactors(dayFactors, records)
    expect(impacts.length).toBe(4)
    expect(days).toBe(2)
  })

  it('factorImpactFor 便捷单因素', () => {
    const dayFactors = [{ dateKey: '2026-10-01', sleepMinutes: 480 }, { dateKey: '2026-10-02' }]
    const records = [rec('happy', '2026-10-01'), rec('sad', '2026-10-02')]
    const r = factorImpactFor('sleepMinutes', dayFactors, records)
    expect(r.label).toBe('睡眠')
  })
})
