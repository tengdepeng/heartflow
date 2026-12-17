import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseAlert from '../BaseAlert.vue'

describe('BaseAlert', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('info 默认语义渲染，有 ℹ 图标 + role="alert"', () => {
    const w = mount(BaseAlert, { slots: { default: '信息内容' } })
    expect(w.classes()).toContain('hf-alert--info')
    expect(w.attributes('role')).toBe('alert')
    expect(w.text()).toContain('信息内容')
    expect(w.find('.hf-alert__icon svg').exists()).toBe(true)
  })

  it('error 语义 aria-live="assertive"', () => {
    const w = mount(BaseAlert, {
      props: { tone: 'error' },
      slots: { default: '错误' },
    })
    expect(w.attributes('aria-live')).toBe('assertive')
    expect(w.find('.hf-alert__icon svg').exists()).toBe(true)
  })

  it('closable=true 渲染关闭按钮，点击触发 close emit', async () => {
    const w = mount(BaseAlert, {
      props: { closable: true },
      slots: { default: '可关' },
    })
    const close = w.find('.hf-alert__close')
    expect(close.exists()).toBe(true)
    await close.trigger('click')
    expect(w.emitted('close')).toBeDefined()
  })

  it('autoHideMs 在指定 ms 后自动触发 close', () => {
    const w = mount(BaseAlert, {
      props: { closable: true, autoHideMs: 1500 },
      slots: { default: '自动消失' },
    })
    expect(w.emitted('close')).toBeUndefined()
    vi.advanceTimersByTime(1499)
    expect(w.emitted('close')).toBeUndefined()
    vi.advanceTimersByTime(2)
    expect(w.emitted('close')).toBeDefined()
  })

  it('自定义 icon 覆盖默认', () => {
    const w = mount(BaseAlert, {
      props: { tone: 'success', icon: '👍' },
      slots: { default: 'OK' },
    })
    expect(w.find('.hf-alert__icon').text()).toBe('👍')
  })
})
