// 幕僚形象头像组件单测：锁定表情/形态两态裁格、尺寸、无障碍标签、深浅底。
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import CompanionFace from '../CompanionFace.vue'

describe('CompanionFace', () => {
  it('表情态：按性格裁表情图并有中文标签', () => {
    const w = mount(CompanionFace, { props: { mood: 'snarky', size: 30 } })
    const style = w.attributes('style') ?? ''
    expect(style).toContain('expressions.png')
    expect(style).toContain('width: 30px')
    expect(w.attributes('aria-label')).toBe('毒舌表情')
  })

  it('形态态：按序号裁形态图，标签取六形态名', () => {
    const w = mount(CompanionFace, { props: { kind: 'form', index: 2 } })
    expect(w.attributes('style')).toContain('forms.png')
    expect(w.attributes('aria-label')).toBe('形态：植物')
  })

  it('自定义 label 覆盖自动生成；浅底类名生效', () => {
    const w = mount(CompanionFace, { props: { label: '我的形象', tone: 'light' } })
    expect(w.attributes('aria-label')).toBe('我的形象')
    expect(w.classes()).toContain('cf-face--light')
  })

  it('表情态带遮罩盖住底部英文标签；形态态无遮罩；遮罩不拦交互', () => {
    const expr = mount(CompanionFace, { props: { mood: 'clingy' } })
    expect(expr.find('.cf-face__veil').exists()).toBe(true)
    expect(expr.find('.cf-face__veil').attributes('aria-hidden')).toBe('true')

    const form = mount(CompanionFace, { props: { kind: 'form', index: 0 } })
    expect(form.find('.cf-face__veil').exists()).toBe(false)
  })
})
