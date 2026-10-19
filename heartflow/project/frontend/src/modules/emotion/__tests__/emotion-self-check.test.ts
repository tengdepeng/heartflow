import { describe, it, expect } from 'vitest'
import {
  SELF_CHECK_ITEMS,
  scoreSelfCheck,
  topConcernItem,
  BANDS,
  DISCLAIMER,
} from '../emotion-self-check'

describe('emotion-self-check（INCR-557 温和状态自评 · 非诊断）', () => {
  it('5 题齐备，每题 4 档', () => {
    expect(SELF_CHECK_ITEMS.length).toBe(5)
    for (const item of SELF_CHECK_ITEMS) {
      expect(item.options.length).toBe(4)
    }
  })

  it('所有措辞零临床词（合规闸门）', () => {
    const banned = ['抑郁', '焦虑', '异常', '危险', '症状', '疾病', '临床', '治疗', 'PHQ', 'GAD', '诊断']
    const hay = JSON.stringify(SELF_CHECK_ITEMS) + BANDS.map(b => b.advice).join('') + DISCLAIMER
    for (const w of banned) {
      expect(hay.includes(w)).toBe(false)
    }
  })

  it('完全没问题 → 总分 0 → band=steady', () => {
    const r = scoreSelfCheck({ energy: 0, interest: 0, sleep: 0, uneasy: 0, appetite: 0 })
    expect(r.total).toBe(0)
    expect(r.band).toBe('steady')
    expect(r.sanctuaryEntry).toBe(true)
    expect(r.disclaimer).toContain('仅供参考')
  })

  it('轻波动 → band=fluctuating（≤7）', () => {
    const r = scoreSelfCheck({ energy: 1, interest: 1, sleep: 1, uneasy: 1, appetite: 1 })
    expect(r.total).toBe(5)
    expect(r.band).toBe('fluctuating')
  })

  it('中等 → band=unsteady（8-11）', () => {
    const r = scoreSelfCheck({ energy: 2, interest: 2, sleep: 2, uneasy: 1, appetite: 1 })
    expect(r.total).toBe(8)
    expect(r.band).toBe('unsteady')
    expect(r.bandLabel).toContain('不易')
  })

  it('满负荷 → 15 → band=challenging', () => {
    const r = scoreSelfCheck({ energy: 3, interest: 3, sleep: 3, uneasy: 3, appetite: 3 })
    expect(r.total).toBe(15)
    expect(r.band).toBe('challenging')
    expect(r.bandLabel).toContain('不容易')
  })

  it('越界分数自动夹取到 0-3', () => {
    const r = scoreSelfCheck({ energy: 5, interest: -1, sleep: 3, uneasy: 3, appetite: 3 })
    expect(r.scores.energy).toBe(3)
    expect(r.scores.interest).toBe(0)
    expect(r.total).toBeLessThanOrEqual(15)
  })

  it('缺失项按 0 算', () => {
    const r = scoreSelfCheck({})
    expect(r.total).toBe(0)
    expect(r.band).toBe('steady')
  })

  it('必挂安全岛入口 + 免责声明', () => {
    const r = scoreSelfCheck({ energy: 0, interest: 0, sleep: 0, uneasy: 0, appetite: 0 })
    expect(r.sanctuaryEntry).toBe(true)
    expect(r.disclaimer.length).toBeGreaterThan(10)
    expect(r.evaluatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('topConcernItem 找最高分题', () => {
    const r = scoreSelfCheck({ energy: 0, interest: 2, sleep: 0, uneasy: 3, appetite: 1 })
    const top = topConcernItem(r)
    expect(top?.id).toBe('uneasy')
  })

  it('全 0 → topConcernItem 返回 null（无「最在意」题）', () => {
    const r = scoreSelfCheck({ energy: 0, interest: 0, sleep: 0, uneasy: 0, appetite: 0 })
    expect(topConcernItem(r)).toBeNull()
  })
})
