import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const kv = new Map<string, unknown>()
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => { kv.set(k, v) },
  },
}))

describe('FocusCelebration', () => {
  beforeEach(() => { vi.resetModules(); kv.clear() })

  async function make() {
    // 串行 import：组件内部 import 的模块与这里拿到的 mod 必须是同一个 reset 周期实例
    const mod = await import('../../modules/focus/use-focus-celebration')
    const { default: Comp } = await import('../FocusCelebration.vue')
    return { Comp, mod }
  }

  it('总开关默认关：active=true 也零 DOM', async () => {
    const { Comp } = await make()
    const w = mount(Comp, { props: { active: true }, attachTo: document.body })
    await nextTick()
    expect(w.find('.focus-celebration').exists()).toBe(false)
    w.unmount()
  })

  it('开启后 active 边沿触发一次，播完自动隐藏', async () => {
    const { Comp, mod } = await make()
    mod.setFocusCelebration(true)
    vi.useFakeTimers()
    const w = mount(Comp, { props: { active: false }, attachTo: document.body })
    await nextTick()
    // Teleport 内容在 body，不在 wrapper 树里
    expect(document.querySelector('.focus-celebration')).toBeNull()

    await w.setProps({ active: true })
    await nextTick()
    expect(document.querySelector('.focus-celebration')).not.toBeNull()
    expect(document.querySelector('.celeb-art')).not.toBeNull()
    expect(document.querySelector('.celeb-sr')?.textContent).toBe('专注圆满')

    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(document.querySelector('.focus-celebration')).toBeNull()
    vi.useRealTimers()
    w.unmount()
  })

  it('完成态保持 true 不重复播放', async () => {
    const { Comp, mod } = await make()
    mod.setFocusCelebration(true)
    vi.useFakeTimers()
    const w = mount(Comp, { props: { active: false }, attachTo: document.body })
    await w.setProps({ active: true })
    await nextTick()
    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(document.querySelector('.focus-celebration')).toBeNull()
    // active 仍为 true 不重播
    await nextTick()
    expect(document.querySelector('.focus-celebration')).toBeNull()
    vi.useRealTimers()
    w.unmount()
  })

  it('强度档映射 CSS 类、里程碑切换图片', async () => {
    const { Comp, mod } = await make()
    mod.setFocusCelebration(true)
    mod.setCelebrationIntensity('vivid')
    const w = mount(Comp, { props: { active: false, milestone: true }, attachTo: document.body })
    await w.setProps({ active: true })
    await nextTick()
    const root = document.querySelector('.focus-celebration')
    expect(root?.classList.contains('celeb-vivid')).toBe(true)
    expect(document.querySelector('.celeb-art')?.getAttribute('style')).toContain('focus-celebration-milestone.png')
    w.unmount()
  })
})
