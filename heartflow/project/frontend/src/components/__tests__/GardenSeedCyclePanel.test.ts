// 种子库闭环面板：默认关 → 播种 → 收获（同一轮只一次）
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import type { TimeSeed } from '../../modules/play/seeds'

async function writeSeed(seed: TimeSeed) {
  const { storage } = await import('../../engine/storage')
  storage.setKV('hf:play_seeds', [seed])
}

async function mountPanel(progress = 0) {
  const mod = await import('../GardenSeedCyclePanel.vue')
  return mount(mod.default, { props: { progress } })
}

const happySeed: TimeSeed = {
  id: 's1', content: '晨跑后的松快', mood: 'happy', createdAt: '2026-03-01T08:00:00.000Z',
}

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('GardenSeedCyclePanel', () => {
  it('默认关：不预读不渲染种子与收获位', async () => {
    const wrapper = await mountPanel(100)
    expect(wrapper.find('[data-testid="gsc-enable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gsc-seed-s1"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="gsc-harvest-"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('不联网')
  })

  it('开启后显示种子列表与三株收获位，未成熟时按钮禁用', async () => {
    await writeSeed(happySeed)
    const wrapper = await mountPanel(60)
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    expect(wrapper.find('[data-testid="gsc-seed-s1"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="gsc-harvest-"]')).toHaveLength(3)
    expect(wrapper.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('还差 40%')
  })

  it('播种：心情种映射到对应槽位花型（happy → peach）', async () => {
    await writeSeed(happySeed)
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    await wrapper.find('[data-testid="gsc-sow-s1-novel"]').trigger('click')

    const { useGardenPlantCustom } = await import('../../modules/emotion/use-garden-plant-custom')
    expect(useGardenPlantCustom().slots.value.novel.variety).toBe('peach')
  })

  it('收获：progress=100 时写入种子库，同一轮不可重复', async () => {
    const wrapper = await mountPanel(100)
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    const btn = wrapper.find('[data-testid="gsc-harvest-novel"]')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')

    const { storage } = await import('../../engine/storage')
    const seeds = storage.getKV<TimeSeed[]>('hf:play_seeds', [])
    expect(seeds).toHaveLength(1)
    expect(seeds[0].content).toContain('专注花园收获')
    expect(wrapper.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeDefined()
  })

  it('播种真消耗：播掉的种子从种子库移除，不再出现在列表', async () => {
    await writeSeed(happySeed)
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    await wrapper.find('[data-testid="gsc-sow-s1-novel"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="gsc-seed-s1"]').exists()).toBe(false)
    const { storage } = await import('../../engine/storage')
    expect(storage.getKV<TimeSeed[]>('hf:play_seeds', [])).toHaveLength(0)
  })

  it('收获持久化：同一 roundId 重新挂载仍显示已收获（切走/重启不丢）', async () => {
    const mod = await import('../GardenSeedCyclePanel.vue')
    const first = mount(mod.default, { props: { progress: 100, roundId: '2026-12-08-#3' } })
    await first.find('[data-testid="gsc-enable"]').trigger('click')
    await first.find('[data-testid="gsc-harvest-novel"]').trigger('click')
    await first.unmount()

    // 重新挂载（模拟切走路由回来 / App 重启），同一轮
    const second = mount(mod.default, { props: { progress: 100, roundId: '2026-12-08-#3' } })
    expect(second.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeDefined()
    expect(second.find('[data-testid="gsc-harvest-novel"]').text()).toContain('本轮已收获')
    // 同一轮其他槽位仍可收（逐槽位独立）
    expect(second.find('[data-testid="gsc-harvest-reading"]').attributes('disabled')).toBeUndefined()
  })

  it('完成新一轮：roundId 变化后同槽位可再次收成', async () => {
    const mod = await import('../GardenSeedCyclePanel.vue')
    const first = mount(mod.default, { props: { progress: 100, roundId: '2026-12-08-#3' } })
    await first.find('[data-testid="gsc-enable"]').trigger('click')
    await first.find('[data-testid="gsc-harvest-novel"]').trigger('click')
    await first.unmount()

    const second = mount(mod.default, { props: { progress: 100, roundId: '2026-12-08-#4' } })
    expect(second.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeUndefined()
  })
})
