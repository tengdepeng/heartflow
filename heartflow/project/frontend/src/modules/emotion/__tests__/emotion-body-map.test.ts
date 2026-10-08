import { describe, it, expect } from 'vitest'
import type { EmotionRecord } from '../types'
import {
  BODY_SENSATION_PRESETS,
  normalizeBodySensations,
  bodySensationStats,
  emotionBodyMatrix,
  CORE_TYPES,
} from '../emotion-body-map'

function rec(type: EmotionRecord['type'], bodySensations?: string[], createdAt = '2026-10-01T12:00:00'): EmotionRecord {
  return { id: Math.random().toString(36).slice(2), type, note: '', createdAt, bodySensations }
}

describe('emotion-body-map（INCR-553）', () => {
  it('normalizeBodySensations 去空白去重丢空值', () => {
    expect(normalizeBodySensations(['shoulder', ' shoulder ', '', 'shoulder', 123])).toEqual(['shoulder'])
    expect(normalizeBodySensations(null)).toEqual([])
    expect(normalizeBodySensations('shoulder')).toEqual([])
  })

  it('bodySensationStats 按身体感受聚合均价态', () => {
    const records = [
      rec('happy', ['shoulder']),
      rec('sad', ['shoulder']),
      rec('calm', ['tired']),
      rec('angry', ['tired']),
    ]
    const stats = bodySensationStats(records)
    const sh = stats.find(s => s.sensation === 'shoulder')
    expect(sh?.count).toBe(2)
    // happy(1) + sad(-1) → 0
    expect(sh?.avgValence).toBeCloseTo(0)
    const ti = stats.find(s => s.sensation === 'tired')
    // calm(0.5) + angry(-0.8) → -0.15
    expect(ti?.avgValence).toBeCloseTo(-0.15)
  })

  it('emotionBodyMatrix 情绪×身体共现并按总次数降序', () => {
    const records = [
      rec('happy', ['shoulder']),
      rec('sad', ['shoulder']),
      rec('calm', ['tired']),
    ]
    const matrix = emotionBodyMatrix(records)
    expect(matrix.length).toBe(2)
    const sh = matrix.find(c => c.sensation === 'shoulder')
    expect(sh?.total).toBe(2)
    expect(sh?.byEmotion.happy).toBe(1)
    expect(sh?.byEmotion.sad).toBe(1)
    // tired 总次数 1 < shoulder 2，排后面
    expect(matrix[0].sensation).toBe('shoulder')
  })

  it('CORE_TYPES 含 5 类核心情绪且 BODY_SENSATION_PRESETS 有预设', () => {
    expect(CORE_TYPES.length).toBe(5)
    expect(BODY_SENSATION_PRESETS.some(p => p.id === 'shoulder')).toBe(true)
  })
})
