// 长期趋势面板：沉默默认 → 开启 → 窗口切换
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

async function mountPanel() {
  const mod = await import('../WellnessTrendsPanel.vue')
  return mount(mod.default)
}

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('WellnessTrendsPanel', () => {
  it('默认关：只显示开启入口，不预读不渲染三条曲线', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-testid="wt-enable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="wt-line-emotion"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="wt-line-exercise"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="wt-line-activity"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="wt-window-7"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('不联网')
  })

  it('开启后渲染三曲线 + 7/30/90 窗口，默认 30 天', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="wt-enable"]').trigger('click')
    expect(wrapper.find('[data-testid="wt-line-emotion"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="wt-line-exercise"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="wt-line-activity"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="wt-window-"]').map(e => e.text())).toEqual(['7 天', '30 天', '90 天'])
    expect(wrapper.find('[data-testid="wt-window-30"]').attributes('aria-pressed')).toBe('true')
  })

  it('切换窗口后按下态跟随，关闭即回到沉默默认', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="wt-enable"]').trigger('click')
    await wrapper.find('[data-testid="wt-window-7"]').trigger('click')
    expect(wrapper.find('[data-testid="wt-window-7"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="wt-window-30"]').attributes('aria-pressed')).toBe('false')

    await wrapper.find('[data-testid="wt-disable"]').trigger('click')
    expect(wrapper.find('[data-testid="wt-line-emotion"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="wt-enable"]').exists()).toBe(true)
  })
})
