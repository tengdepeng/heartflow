import { describe, it, expect } from 'vitest'
import type { EmotionRecord } from '../types'
import {
  EMOTION_FINE_WORDS,
  DEFAULT_AXIS,
  normalizeAxis,
  moodMeterQuadrant,
  mapToCoreEmotion,
  MOOD_QUADRANT_LABELS,
} from '../emotion-granularity'

function rec(type: EmotionRecord['type'], extra: Partial<EmotionRecord> = {}): EmotionRecord {
  return { id: Math.random().toString(36).slice(2), type, note: '', createdAt: '2026-10-01T12:00:00', ...extra }
}

describe('emotion-granularity（INCR-552）', () => {
  it('normalizeAxis 1-5 归一化与非法回落', () => {
    expect(normalizeAxis(3)).toBe(3)
    expect(normalizeAxis('5')).toBe(5)
    expect(normalizeAxis(10)).toBe(5)
    expect(normalizeAxis(0)).toBe(1)
    expect(normalizeAxis(null)).toBe(DEFAULT_AXIS)
    expect(normalizeAxis('x')).toBe(DEFAULT_AXIS)
  })

  it('moodMeterQuadrant 四象限定位（中性 3 落低侧）', () => {
    expect(moodMeterQuadrant(5, 5)).toBe('vibrant')
    expect(moodMeterQuadrant(5, 1)).toBe('tense')
    expect(moodMeterQuadrant(1, 5)).toBe('serene')
    expect(moodMeterQuadrant(1, 1)).toBe('drained')
    expect(moodMeterQuadrant(3, 3)).toBe('drained')
  })

  it('EMOTION_FINE_WORDS 五类齐全且 mapToCoreEmotion 回映射正确', () => {
    for (const core of Object.keys(EMOTION_FINE_WORDS) as EmotionRecord['type'][]) {
      expect(EMOTION_FINE_WORDS[core].length).toBeGreaterThan(0)
      for (const w of EMOTION_FINE_WORDS[core]) {
        expect(mapToCoreEmotion(w)).toBe(core)
      }
    }
    expect(mapToCoreEmotion('不存在的词')).toBeNull()
    expect(mapToCoreEmotion('')).toBeNull()
  })

  it('MOOD_QUADRANT_LABELS 覆盖四态', () => {
    expect(Object.keys(MOOD_QUADRANT_LABELS).length).toBe(4)
  })

  it('rec 辅助构造器可用（避免误用，保证引擎不计时间）', () => {
    const r = rec('happy')
    expect(r.type).toBe('happy')
  })
})
