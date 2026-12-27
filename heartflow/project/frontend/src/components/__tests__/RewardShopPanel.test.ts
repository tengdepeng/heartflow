// ============================================================
// 自选奖励商店面板测试（P1-4）
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

vi.mock('../../modules/discipline', () => ({
  useDisciplineWorkshop: () => ({ getHabitStats: () => ({ totalPoints: 50 }) }),
}))

async function mountPanel() {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const mod = await import('../RewardShopPanel.vue')
  const w = mount(mod.default)
  await w.vm.$nextTick()
  return w
}

describe('RewardShopPanel 自选奖励', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('默认关，开启后才能添加并兑换奖励', async () => {
    const w = await mountPanel()
    expect(w.find('[data-test="rsp-points"]').exists()).toBe(false)
    await w.find('[data-test="rsp-enable"]').setValue(true)
    expect(w.find('[data-test="rsp-points"]').text()).toContain('可用 50')

    await w.find('[data-test="rsp-title"]').setValue('泡一壶茶')
    await w.find('[data-test="rsp-cost"]').setValue(30)
    await w.find('[data-test="rsp-add"]').trigger('click')
    await w.vm.$nextTick()
    const redeem = w.find('[data-test^="rsp-redeem-"]')
    expect(redeem.exists()).toBe(true)
    expect(redeem.attributes('disabled')).toBeUndefined()

    await redeem.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="rsp-points"]').text()).toContain('可用 20')
    expect(w.find('[data-test="rsp-notice"]').text()).toContain('已兑换')
    expect(redeem.attributes('disabled')).toBeDefined()
  })

  it('成长值不足时兑换按钮禁用且不评判', async () => {
    const w = await mountPanel()
    await w.find('[data-test="rsp-enable"]').setValue(true)
    await w.find('[data-test="rsp-title"]').setValue('长途旅行')
    await w.find('[data-test="rsp-cost"]').setValue(500)
    await w.find('[data-test="rsp-add"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test^="rsp-redeem-"]').attributes('disabled')).toBeDefined()
  })
})
