import { describe, it, expect } from 'vitest'
import { COPING_STRATEGIES, suggestCoping } from '../emotion-coping'

describe('emotion-coping（INCR-555）', () => {
  it('每种情绪都有应对策略', () => {
    for (const k of Object.keys(COPING_STRATEGIES) as (keyof typeof COPING_STRATEGIES)[]) {
      expect(COPING_STRATEGIES[k].length).toBeGreaterThanOrEqual(3)
    }
  })

  it('suggestCoping 返回该情绪的策略', () => {
    const r = suggestCoping('sad')
    expect(r.length).toBeGreaterThanOrEqual(1)
  })

  it('高强度时把「回到身体/呼吸」类落到最前', () => {
    const r = suggestCoping('anxious', 5)
    expect(/呼吸|身体|冷水|握拳/.test(r[0])).toBe(true)
  })

  it('低强度不强制重排', () => {
    const base = COPING_STRATEGIES.anxious
    const r = suggestCoping('anxious', 2)
    expect(r[0]).toBe(base[0])
  })
})
