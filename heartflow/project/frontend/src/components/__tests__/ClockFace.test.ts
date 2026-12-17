import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ClockFace from '../ClockFace.vue'

const baseProps = { mode: 'minimal' as const, time: '12:34', seconds: 754, totalSeconds: 1500 }

describe('ClockFace', () => {
  it('时钟表盘可键盘聚焦并带操作说明', () => {
    const w = mount(ClockFace, { props: baseProps })
    const root = w.find('.cf')
    expect(root.attributes('role')).toBe('button')
    expect(root.attributes('tabindex')).toBe('0')
    expect(root.attributes('aria-label')).toContain('12:34')
    expect(w.find('.cf-time').text()).toBe('12:34')
  })

  it('点击与回车/空格都触发 click', async () => {
    const w = mount(ClockFace, { props: baseProps })
    const root = w.find('.cf')
    await root.trigger('click')
    await root.trigger('keydown', { key: 'Enter' })
    await root.trigger('keydown', { key: ' ' })
    expect(w.emitted('click')).toHaveLength(3)
  })

  it('暂停时朗读文案提示继续', () => {
    const w = mount(ClockFace, { props: { ...baseProps, mode: 'ring', isPaused: true } })
    expect(w.find('.cf').attributes('aria-label')).toContain('已暂停')
  })
})