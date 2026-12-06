// 情绪趋势面板：统一时间窗口接入（默认 30 天与既有口径一致）
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import type { EmotionRecord } from '../../modules/emotion/types'

async function mountPanel(records: EmotionRecord[] = []) {
  const mod = await import('../EmotionTrendsPanel.vue')
  return mount(mod.default, { props: { records } })
}

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('EmotionTrendsPanel · 时间窗口', () => {
  it('默认 30 天按下，窗口按钮与身体温室共享同一组', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.findAll('[data-testid^="etp-window-"]').map(e => e.text())).toEqual(['7 天', '30 天', '90 天'])
    expect(wrapper.find('[data-testid="etp-window-30"]').attributes('aria-pressed')).toBe('true')
  })

  it('切换窗口后按下态跟随，文案同步', async () => {
    const records: EmotionRecord[] = [{
      id: 'r1', type: 'happy', note: '', createdAt: new Date().toISOString(), intensity: 4,
    }]
    const wrapper = await mountPanel(records)
    await wrapper.find('[data-testid="etp-window-7"]').trigger('click')
    expect(wrapper.find('[data-testid="etp-window-7"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="etp-window-30"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.text()).toContain('近 7 天记录')
  })
})
