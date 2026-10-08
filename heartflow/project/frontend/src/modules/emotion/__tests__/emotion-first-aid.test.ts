import { describe, it, expect } from 'vitest'
import { buildFirstAid, pickRandom, isLowMood } from '../emotion-first-aid'

describe('emotion-first-aid（INCR-556）', () => {
  const deps = {
    happyBoxItems: ['a', 'b', 'c', 'd'],
    soundscapes: [{ id: 's1', name: '雨声' }, { id: 's2', name: '海浪' }],
    sanctuaryRoute: '/sanctuary',
    sanctuaryLabel: '安全岛',
  }

  it('buildFirstAid 合成应对策略+快乐盒子+音景+安全岛', () => {
    const fa = buildFirstAid('sad', deps)
    expect(fa.coping.length).toBe(3)
    expect(fa.happyBox.length).toBe(2)
    expect(fa.soundscape).not.toBeNull()
    expect(fa.sanctuary.route).toBe('/sanctuary')
  })

  it('快乐盒子不足时不全取', () => {
    const fa = buildFirstAid('sad', { ...deps, happyBoxItems: ['only'] })
    expect(fa.happyBox.length).toBe(1)
  })

  it('pickRandom 不超过 n 且不重复', () => {
    const r = pickRandom([1, 2, 3], 2)
    expect(r.length).toBe(2)
    expect(new Set(r).size).toBe(2)
    expect(pickRandom([], 3)).toEqual([])
  })

  it('isLowMood 仅负面类型算', () => {
    expect(isLowMood('happy')).toBe(false)
    expect(isLowMood('sad')).toBe(true)
    expect(isLowMood('angry', 2)).toBe(false)
    expect(isLowMood('anxious', 4)).toBe(true)
  })
})
