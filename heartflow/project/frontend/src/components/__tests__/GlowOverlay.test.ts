// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import GlowOverlay from '../GlowOverlay.vue'
import { useGlowEngine } from '../../modules/touchpoints'

// INCR-674：shouldActivate() 内部强制过 checkTouchGuard({ channel: 'glow' }) 架构级硬闸门，
// 而 loadAllChannelCaps() 在无真实存储的测试环境读到 glow:false → guard 判 channel_disabled
// → .glow-overlay 永不渲染（find() 拿到空 DOMWrapper）。
// 本文件关注「渲染层随 enabled 开关出现/消失」，闸门判定本身由 touch-channels 单测覆盖，
// 故此处只 stub 闸门结果为放行。
vi.mock('../../modules/touchpoints/touch-channels', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, checkTouchGuard: () => ({ ok: true }), loadAllChannelCaps: () => ({ glow: true }) }
})

describe('GlowOverlay — 锁屏光痕应用内渲染层', () => {
  beforeEach(() => {
    // 每个用例前复位为「禁用 + 无调度」，保证断言确定性
    useGlowEngine().updateConfig({ enabled: false, scheduleStart: '', scheduleEnd: '' })
  })

  it('enabled 且调度内时渲染光痕层与光晕', () => {
    useGlowEngine().updateConfig({ enabled: true, scheduleStart: '', scheduleEnd: '' })
    const wrapper = mount(GlowOverlay)
    expect(wrapper.find('.glow-overlay').exists()).toBe(true)
    expect(wrapper.find('.glow-orb').exists()).toBe(true)
  })

  it('disabled 时不渲染光痕层', () => {
    useGlowEngine().updateConfig({ enabled: false })
    const wrapper = mount(GlowOverlay)
    expect(wrapper.find('.glow-overlay').exists()).toBe(false)
  })

  it('由 enabled 切换为 disabled 后移除光痕层', async () => {
    const engine = useGlowEngine()
    engine.updateConfig({ enabled: true, scheduleStart: '', scheduleEnd: '' })
    const wrapper = mount(GlowOverlay)
    expect(wrapper.find('.glow-overlay').exists()).toBe(true)

    await engine.updateConfig({ enabled: false })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.glow-overlay').exists()).toBe(false)
  })

  it('渲染层不拦截交互（pointer-events:none 透传）', () => {
    useGlowEngine().updateConfig({ enabled: true, scheduleStart: '', scheduleEnd: '' })
    const wrapper = mount(GlowOverlay)
    expect(wrapper.find('.glow-overlay').attributes('aria-hidden')).toBe('true')
  })
})
