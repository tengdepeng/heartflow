import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseSelect from '../BaseSelect.vue'

describe('BaseSelect', () => {
  const options = [
    { value: 'a', label: '选项甲' },
    { value: 'b', label: '选项乙' },
    { value: 'c', label: '禁用项', disabled: true },
  ]

  it('渲染原生 select + 自定义箭头 + 选项', () => {
    const w = mount(BaseSelect, { props: { modelValue: 'a', options } })
    const select = w.find('select.hf-select')
    expect(select.exists()).toBe(true)
    const arrow = w.find('.hf-select__arrow')
    expect(arrow.exists()).toBe(true)
    const optEls = w.findAll('option')
    expect(optEls).toHaveLength(3)
    expect(optEls[0].text()).toBe('选项甲')
  })

  it('change 事件双向绑定，emit update:modelValue + change', async () => {
    const w = mount(BaseSelect, { props: { modelValue: 'a', options } })
    const select = w.find('select')
    await select.setValue('b')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
    expect(w.emitted('change')?.[0]).toEqual(['b'])
  })

  it('placeholder 为空时不渲染 disabled 首选项', () => {
    const w = mount(BaseSelect, { props: { modelValue: '', options, placeholder: '请选择' } })
    const firstOpt = w.find('option')
    expect(firstOpt.attributes('disabled')).toBeDefined()
    expect(firstOpt.text()).toBe('请选择')
  })

  it('aria-invalid 透出校验失败态', () => {
    const w = mount(BaseSelect, { props: { options, invalid: true } })
    expect(w.find('select').attributes('aria-invalid')).toBe('true')
  })
})
