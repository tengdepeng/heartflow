import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseBadge from '../BaseBadge.vue'

describe('BaseBadge', () => {
  it('pill 变体默认 neutral，显示 slot 文本', () => {
    const w = mount(BaseBadge, {
      slots: { default: '测试标签' },
    })
    expect(w.classes()).toContain('hf-badge--pill')
    expect(w.classes()).toContain('hf-badge--neutral')
    expect(w.text()).toContain('测试标签')
    expect(w.element.tagName.toLowerCase()).toBe('span')
  })

  it('active 态追加 is-active class，aria-pressed=true', () => {
    const w = mount(BaseBadge, {
      props: { active: true, tone: 'accent' },
      slots: { default: '已选中' },
    })
    expect(w.classes()).toContain('is-active')
    expect(w.attributes('aria-pressed')).toBe('true')
    expect(w.classes()).toContain('hf-badge--accent')
  })

  it('closable 显示关闭按钮，点击触发 close emit 不冒泡 click', async () => {
    const w = mount(BaseBadge, {
      props: { closable: true },
      slots: { default: '可关闭' },
    })
    const closeBtn = w.find('.hf-badge__close')
    expect(closeBtn.exists()).toBe(true)
    await closeBtn.trigger('click')
    expect(w.emitted('close')).toBeDefined()
    expect(w.emitted('click')).toBeUndefined()
  })

  it('dot 变体渲染 ::before 伪元素用 CSS（vitest jsdom 不生成伪元素），class 正确', () => {
    const w = mount(BaseBadge, {
      props: { variant: 'dot', tone: 'success' },
      slots: { default: '绿色点' },
    })
    expect(w.classes()).toContain('hf-badge--dot')
    expect(w.classes()).toContain('hf-badge--success')
  })
})
