// 落点边界提示：只在用户明确选了某条路后出现，可关闭，改选后重新出现
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import IntentBoundaryHint from '../IntentBoundaryHint.vue'

describe('IntentBoundaryHint · 落点边界', () => {
  it('无意图不渲染，非法/null 不兜底', () => {
    const wrapper = mount(IntentBoundaryHint, { props: { intent: null } })
    expect(wrapper.find('[data-test="intent-boundary-hint"]').exists()).toBe(false)
  })

  it('复述所选路线的会得到 / 不会得到，可关闭', async () => {
    const wrapper = mount(IntentBoundaryHint, { props: { intent: 'record' } })
    expect(wrapper.get('[data-test="intent-boundary-hint"]').text()).toContain('A / RECORD')
    expect(wrapper.text()).toContain('会得到')
    expect(wrapper.text()).toContain('不会得到')
    expect(wrapper.text()).toContain('原文留存')
    await wrapper.get('[data-test="intent-hint-close"]').trigger('click')
    expect(wrapper.find('[data-test="intent-boundary-hint"]').exists()).toBe(false)
  })

  it('改选另一条路会重置关闭态', async () => {
    const wrapper = mount(IntentBoundaryHint, { props: { intent: 'release' } })
    await wrapper.get('[data-test="intent-hint-close"]').trigger('click')
    expect(wrapper.find('[data-test="intent-boundary-hint"]').exists()).toBe(false)
    await wrapper.setProps({ intent: 'inquire' })
    expect(wrapper.get('[data-test="intent-boundary-hint"]').text()).toContain('C / INQUIRE')
  })
})
