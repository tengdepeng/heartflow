// L1 · 信息性文案：只陈述事实，黑名单命中即回落
import { describe, expect, it } from 'vitest'
import { buildCompletionCopy, isFactOnlyCopy } from '../positive-feedback-copy'

describe('positive-feedback-copy · L1', () => {
  it('正常完成文案只含真实次数与自定动作，不再生成兑现承诺（R3）', () => {
    const copy = buildCompletionCopy({ action: '晨间整理桌面', completions: 2, reward: '泡一杯茶' })
    expect(copy).toBe('已完成第 2 次「晨间整理桌面」')
    expect(copy).not.toContain('记得兑现')
    expect(isFactOnlyCopy(copy)).toBe(true)
  })

  it('黑名单命中时整段回落为不含自定义内容的事实句', () => {
    expect(buildCompletionCopy({ action: '又落后了', completions: 3, reward: '超过 80% 的人' }))
      .toBe('已完成第 3 次')
    expect(isFactOnlyCopy('你又失败了')).toBe(false)
    expect(isFactOnlyCopy('连胜冻结')).toBe(false)
    expect(isFactOnlyCopy('')).toBe(false)
  })

  it('空动作/空奖励只输出次数；非法次数归一为 1', () => {
    expect(buildCompletionCopy({ action: '', completions: 5, reward: '' })).toBe('已完成第 5 次')
    expect(buildCompletionCopy({ action: '读书', completions: 0 })).toBe('已完成第 1 次「读书」')
  })
})
