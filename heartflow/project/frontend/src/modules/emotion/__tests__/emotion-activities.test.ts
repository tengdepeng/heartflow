import { describe, it, expect } from 'vitest'
import type { EmotionRecord } from '../types'
import {
  ACTIVITY_PRESETS,
  normalizeActivities,
  activityMoodStats,
  rankActivities,
  activityCorrelation,
} from '../emotion-activities'

function rec(type: EmotionRecord['type'], activities?: string[], createdAt = '2026-10-01T10:00:00.000Z'): EmotionRecord {
  return { id: Math.random().toString(36).slice(2), type, note: '', createdAt, activities }
}

describe('emotion-activities（INCR-551）', () => {
  it('normalizeActivities 去空白去重丢空值', () => {
    expect(normalizeActivities(['work', ' work ', '', 'work', 123])).toEqual(['work'])
    expect(normalizeActivities(null)).toEqual([])
    expect(normalizeActivities('work')).toEqual([])
  })

  it('activityMoodStats 按活动聚合均价态', () => {
    const records = [
      rec('happy', ['work']),
      rec('sad', ['work']),
      rec('calm', ['exercise']),
      rec('angry', ['exercise']),
    ]
    const stats = activityMoodStats(records)
    const work = stats.find(s => s.activity === 'work')
    expect(work?.count).toBe(2)
    // happy(1) + sad(-1) → 0
    expect(work?.avgValence).toBeCloseTo(0)
    const ex = stats.find(s => s.activity === 'exercise')
    expect(ex?.avgValence).toBeCloseTo(-0.15)
  })

  it('rankActivities up/down 排序方向正确', () => {
    const records = [rec('happy', ['a']), rec('sad', ['b'])]
    const stats = activityMoodStats(records)
    const up = rankActivities(stats, 'up')
    expect(up[0].activity).toBe('a')
    const down = rankActivities(stats, 'down')
    expect(down[0].activity).toBe('b')
  })

  it('activityCorrelation 有/无活动日对比', () => {
    const records = [rec('happy', ['work']), rec('sad', []), rec('sad', [])]
    const r = activityCorrelation('work', records)
    expect(r.withActivity).toBeCloseTo(1)
    expect(r.withoutActivity).toBeCloseTo(-1)
    expect(r.delta).toBeCloseTo(2)
  })

  it('ACTIVITY_PRESETS 至少有常用预设', () => {
    expect(ACTIVITY_PRESETS.some(p => p.id === 'work')).toBe(true)
  })
})
