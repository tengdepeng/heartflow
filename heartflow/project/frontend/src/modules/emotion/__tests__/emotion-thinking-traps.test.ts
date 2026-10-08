import { describe, it, expect } from 'vitest'
import { THINKING_TRAPS, detectThinkingTraps, reframePrompts } from '../emotion-thinking-traps'

describe('emotion-thinking-traps（INCR-554）', () => {
  it('THINKING_TRAPS 含 8 类', () => {
    expect(THINKING_TRAPS.length).toBe(8)
  })

  it('detectThinkingTraps 命中灾难化与情绪化推理', () => {
    const traps = detectThinkingTraps('我感觉这次彻底完蛋了')
    const ids = traps.map(t => t.id)
    expect(ids).toContain('catastrophe')
    expect(ids).toContain('emotionreason')
  })

  it('空文本返回空', () => {
    expect(detectThinkingTraps('')).toEqual([])
    expect(detectThinkingTraps(undefined as unknown as string)).toEqual([])
  })

  it('最多返回 3 个', () => {
    const traps = detectThinkingTraps('总是 完蛋 应该 我觉得')
    expect(traps.length).toBeLessThanOrEqual(3)
  })

  it('reframePrompts 与命中数一致', () => {
    const traps = detectThinkingTraps('完蛋了 我真是没用')
    expect(reframePrompts(traps).length).toBe(traps.length)
  })
})
