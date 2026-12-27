// 种子库闭环面板：默认关 → 播种 → 收获（与心流花园共用同一份长期生长档案）
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import type { TimeSeed } from '../../modules/play/seeds'

async function writeSeed(seed: TimeSeed) {
  const { storage } = await import('../../engine/storage')
  storage.setKV('hf:play_seeds', [seed])
}

async function grow(slotId: string, minutes: number) {
  const { recordGardenFocusMinutes } = await import('../../modules/garden/plant-growth')
  recordGardenFocusMinutes(slotId, minutes)
}

async function mountPanel() {
  const mod = await import('../GardenSeedCyclePanel.vue')
  return mount(mod.default)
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
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-testid="gsc-enable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gsc-seed-s1"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="gsc-harvest-"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('不联网')
  })

  it('开启后显示种子列表与三株收获位，未成熟时按钮禁用', async () => {
    await writeSeed(happySeed)
    await grow('novel', 60)
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    expect(wrapper.find('[data-testid="gsc-seed-s1"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="gsc-harvest-"]')).toHaveLength(3)
    const novel = wrapper.find('[data-testid="gsc-harvest-novel"]')
    expect(novel.attributes('disabled')).toBeDefined()
    expect(novel.text()).toContain('还差 15 分钟')
    expect(wrapper.text()).toContain('80%')
  })

  it('播种：心情种映射到对应槽位花型（happy → peach）', async () => {
    await writeSeed(happySeed)
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    await wrapper.find('[data-testid="gsc-sow-s1-novel"]').trigger('click')

    const { useGardenPlantCustom } = await import('../../modules/emotion/use-garden-plant-custom')
    expect(useGardenPlantCustom().slots.value.novel.variety).toBe('peach')
  })

  it('收获：真实长满 75 分钟才能收成，收后本轮归零且累计保留', async () => {
    await grow('novel', 75)
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="gsc-enable"]').trigger('click')
    const btn = wrapper.find('[data-testid="gsc-harvest-novel"]')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')

    const { storage } = await import('../../engine/storage')
    const seeds = storage.getKV<TimeSeed[]>('hf:play_seeds', [])
    expect(seeds).toHaveLength(1)
    expect(seeds[0].content).toContain('专注花园收获')
    expect(wrapper.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeDefined()

    const { useGardenPlantGrowth } = await import('../../modules/garden/plant-growth')
    const g = useGardenPlantGrowth().growth.value.novel
    expect(g.cycleMinutes).toBe(0)
    expect(g.lifetimeMinutes).toBe(75)
    expect(g.blooms).toBe(1)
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

  it('收获持久化：三株各自独立，收过的重新挂载仍不可重复', async () => {
    await grow('novel', 75)
    await grow('reading', 75)
    const first = await mountPanel()
    await first.find('[data-testid="gsc-enable"]').trigger('click')
    await first.find('[data-testid="gsc-harvest-novel"]').trigger('click')
    await first.unmount()

    const second = await mountPanel()
    expect(second.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeDefined()
    // 另一株也各自长满，可独立收成，不受写小说已收影响
    expect(second.find('[data-testid="gsc-harvest-reading"]').attributes('disabled')).toBeUndefined()
  })

  it('完成新一轮：再次长满 75 分钟后可再次收成', async () => {
    await grow('novel', 75)
    const first = await mountPanel()
    await first.find('[data-testid="gsc-enable"]').trigger('click')
    await first.find('[data-testid="gsc-harvest-novel"]').trigger('click')
    await first.unmount()

    await grow('novel', 75)
    const second = await mountPanel()
    expect(second.find('[data-testid="gsc-harvest-novel"]').attributes('disabled')).toBeUndefined()
    await second.find('[data-testid="gsc-harvest-novel"]').trigger('click')
    const { useGardenPlantGrowth } = await import('../../modules/garden/plant-growth')
    expect(useGardenPlantGrowth().growth.value.novel.blooms).toBe(2)
  })
})