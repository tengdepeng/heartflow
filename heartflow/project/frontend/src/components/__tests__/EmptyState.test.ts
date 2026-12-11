// ============================================================
// 共用空态 EmptyState 单测（180 处调用，须向后兼容）
// 覆盖：默认 icon 字符串回落 / icon 插槽覆盖 / 纯说明型 glow=false /
//       title+hint 层级渲染 / CTA 事件与 disabled 拦截。
// ============================================================

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import EmptyState from '../EmptyState.vue'

describe('EmptyState · 共用空态', () => {
  it('默认 icon 字符串回落到图标 span（向后兼容既有调用）', () => {
    const w = mount(EmptyState, { props: { icon: '🧪', title: '暂无实验', hint: '从模板创建一个吧。' } })
    expect(w.find('.hf-empty__icon').text()).toBe('🧪')
    expect(w.find('.hf-empty__title').text()).toBe('暂无实验')
    expect(w.find('.hf-empty__hint').text()).toBe('从模板创建一个吧。')
    expect(w.find('.hf-empty__orbit').exists()).toBe(true)
  })

  it('icon 插槽覆盖字符串图标（允许插画替换）', () => {
    const w = mount(EmptyState, {
      props: { icon: '🧪', title: 'T' },
      slots: { icon: '<svg class="custom-art" data-test="art"></svg>' },
    })
    expect(w.find('[data-test="art"]').exists()).toBe(true)
    expect(w.find('.hf-empty__icon').exists()).toBe(false)
  })

  it('compact 变体默认关；开启后加 compact class（零行为变更）', () => {
    const normal = mount(EmptyState, { props: { title: '空' } })
    expect(normal.find('.hf-empty--compact').exists()).toBe(false)
    const compact = mount(EmptyState, { props: { title: '空', compact: true, ctaLabel: '' } })
    expect(compact.find('.hf-empty--compact').exists()).toBe(true)
    expect(compact.find('.hf-empty__title').text()).toBe('空')
  })

  it('纯说明型 glow=false：加 flat class 去轨道微光，无 CTA', () => {
    const w = mount(EmptyState, { props: { glow: false, ctaLabel: '', title: '说明' } })
    expect(w.find('.hf-empty--flat').exists()).toBe(true)
    expect(w.find('.hf-empty__glow').exists()).toBe(false)
    expect(w.find('.hf-empty__cta').exists()).toBe(false)
  })

  it('CTA 触发 cta 事件；disabled 时拦截', async () => {
    const w = mount(EmptyState, { props: { ctaLabel: '新建', title: '空' } })
    await w.find('.hf-empty__cta').trigger('click')
    expect(w.emitted('cta')).toHaveLength(1)

    const w2 = mount(EmptyState, { props: { ctaLabel: '新建', ctaDisabled: true } })
    await w2.find('.hf-empty__cta').trigger('click')
    expect(w2.emitted('cta')).toBeUndefined()
  })

  it('无 icon 且不传插槽时不渲染视觉锚点容器', () => {
    const w = mount(EmptyState, { props: { icon: '', title: '空' } })
    expect(w.find('.hf-empty__visual').exists()).toBe(false)
  })
})
