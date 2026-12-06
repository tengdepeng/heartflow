import { describe, expect, it } from 'vitest'
import { SUTRA_TEXTS, getSutraContent } from '../sutra-texts'

describe('藏象阁 · 经文正文映射', () => {
  it('四篇经书各有对应正文且互不相同', () => {
    const names = ['心经', '清静经', '大学·首章', '黄帝内经·上古天真论']
    const texts = names.map((name) => getSutraContent(name))
    texts.forEach((text) => expect(text.length).toBeGreaterThan(20))
    expect(new Set(texts).size).toBe(names.length)
  })

  it('心经保留原有正文', () => {
    expect(getSutraContent('心经')).toContain('色即是空，空即是色')
  })

  it('未知篇目返回空串，不伪造正文', () => {
    expect(getSutraContent('不存在的经')).toBe('')
    expect(Object.keys(SUTRA_TEXTS)).toHaveLength(4)
  })
})
