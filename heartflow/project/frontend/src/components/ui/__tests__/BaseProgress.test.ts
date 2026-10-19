import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseProgress from '../BaseProgress.vue'

describe('BaseProgress', () => {
  it('linear 渲染 track + fill，percent 正确映射到 width', () => {
    const w = mount(BaseProgress, {
      props: { variant: 'linear', percent: 65, tone: 'accent' },
    })
    const root = w.find('.hf-progress')
    expect(root.exists()).toBe(true)
    expect(root.classes()).toContain('hf-progress--linear')
    expect(root.classes()).toContain('hf-progress--accent')
    const fill = w.find('.hf-progress__fill')
    expect(fill.exists()).toBe(true)
    expect(fill.attributes('style')).toContain('width: 65%')
    expect(w.text()).toContain('65%')
    // aria-valuenow 正确（在 linear 根 div 上）
    expect(root.attributes('aria-valuenow')).toBe('65')
  })

  it('ring 渲染 svg + 中心值，stroke-dashoffset 随 percent 变化', () => {
    const w = mount(BaseProgress, {
      props: { variant: 'ring', percent: 50, size: 60, stroke: 5 },
    })
    const root = w.find('.hf-progress')
    expect(root.classes()).toContain('hf-progress--ring')
    const fill = w.find('.hf-ring__fill')
    expect(fill.exists()).toBe(true)
    // stroke-dashoffset 应该是非零值（因为 50% ≠ 0%）
    const strokeOffset = fill.attributes('stroke-dashoffset')
    expect(Number(strokeOffset)).toBeGreaterThan(0)
    // 中心文字 50%
    expect(w.text()).toContain('50%')
  })

  it('percent 自动 clamp 到 0-100', () => {
    const w = mount(BaseProgress, { props: { variant: 'linear', percent: 150 } })
    const fill = w.find('.hf-progress__fill')
    expect(fill.attributes('style')).toContain('width: 100%')
    const root = w.find('.hf-progress')
    expect(root.attributes('aria-valuenow')).toBe('100')

    const w2 = mount(BaseProgress, { props: { variant: 'linear', percent: -20 } })
    const fill2 = w2.find('.hf-progress__fill')
    expect(fill2.attributes('style')).toContain('width: 0%')
    const root2 = w2.find('.hf-progress')
    expect(root2.attributes('aria-valuenow')).toBe('0')
  })
})
