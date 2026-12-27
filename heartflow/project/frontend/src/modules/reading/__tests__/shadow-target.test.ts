import { describe, it, expect } from 'vitest'
import { pickShadowTargets, pickIdleShadowTarget, isShadowTargetUsable } from '../shadow-target'

describe('shadow-target · 跟读目标句挑选', () => {
  it('优先带标点的自然句', () => {
    expect(pickIdleShadowTarget('春眠不觉晓。处处闻啼鸟。')).toBe('春眠不觉晓。')
  })

  it('跳过书名/标题这类无标点短行', () => {
    expect(pickIdleShadowTarget('书名\n第一章 前言 我一直在想，这本书到底要写成什么样。')).toBe(
      '第一章 前言 我一直在想，这本书到底要写成什么样。',
    )
  })

  it('版权/声明页句块不进候选', () => {
    const raw = 'com 本书纯属虚构，如果雷同实属巧合 cz 不设版权，请随意转发分享 ii\n真正的第一句正文，写在这里。'
    const targets = pickShadowTargets(raw)
    expect(targets).not.toContain('com 本书纯属虚构，如果雷同实属巧合 cz 不设版权，请随意转发分享 ii')
    expect(targets[0]).toBe('真正的第一句正文，写在这里。')
  })

  it('全是版权声明时返回空（调用方据此不挂面板）', () => {
    expect(pickShadowTargets('本书纯属虚构，如有雷同实属巧合，版权所有，请勿转载。')).toEqual([])
    expect(pickIdleShadowTarget('')).toBe('')
  })

  it('候选去重且受 limit 限制', () => {
    const raw = Array.from({ length: 12 }, (_, i) => `第${i + 1}句正文，各不相同。`).join('')
    const targets = pickShadowTargets(raw, 5)
    expect(targets.length).toBe(5)
    expect(new Set(targets).size).toBe(5)
  })

  it('过短 / 过长 / 纯符号句块不可用', () => {
    expect(isShadowTargetUsable('短')).toBe(false)
    expect(isShadowTargetUsable('……')).toBe(false)
    expect(isShadowTargetUsable('一'.repeat(61))).toBe(false)
    expect(isShadowTargetUsable('这是一句正常的话。')).toBe(true)
  })
})
