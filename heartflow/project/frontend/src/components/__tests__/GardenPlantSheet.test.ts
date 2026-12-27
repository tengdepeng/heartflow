// 花园小笺：点花株 → 开始照料 / 专注中锁株 / 暂停续上
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import GardenPlantSheet from '../GardenPlantSheet.vue'
import {
  reloadGardenGrowth,
  setActiveGardenSlot,
} from '../../modules/garden/plant-growth'

vi.mock('../../engine/storage', () => {
  const data = new Map<string, unknown>()
  return {
    storage: {
      __data: data,
      getKV: (k: string, d: unknown) => (data.has(k) ? data.get(k) : d),
      setKV: (k: string, v: unknown) => { data.set(k, v) },
    },
  }
})

function mountSheet(props: Record<string, unknown> = {}) {
  return mount(GardenPlantSheet, {
    props: { open: true, slotId: 'novel', liveMinutes: 25, ...props },
    global: { stubs: { Teleport: true, Transition: false } },
  })
}

describe('GardenPlantSheet · 照料入口', () => {
  beforeEach(async () => {
    const { storage } = await import('../../engine/storage')
    ;(storage as unknown as { __data: Map<string, unknown> }).__data.clear()
    reloadGardenGrowth()
    setActiveGardenSlot('novel')
  })

  it('照料中的花株显示开始按钮，点击把开始照料事件交回首页', async () => {
    const wrapper = mountSheet()
    await nextTick()
    const btn = wrapper.find('[data-testid="gps-start-focus"]')
    expect(btn.exists()).toBe(true)
    expect(btn.text()).toContain('开始照料 · 25 分钟')
    await btn.trigger('click')
    expect(wrapper.emitted('start-focus')?.[0]).toEqual(['novel'])
  })

  it('点另一株的小笺未在专注时，可设为照料中并立刻变成开始入口', async () => {
    const wrapper = mountSheet({ slotId: 'reading' })
    await nextTick()
    const select = wrapper.find('[data-testid="gps-select"]')
    expect(select.text()).toBe('设为正在照料')
    await select.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="gps-select"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gps-start-focus"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gps-notice"]').text()).toContain('设为照料中')
  })

  it('专注进行中：非当前花株被锁住，不能中途改记进度', async () => {
    const wrapper = mountSheet({ slotId: 'reading', focusState: 'running' })
    await nextTick()
    const select = wrapper.find('[data-testid="gps-select"]')
    expect(select.attributes('disabled')).toBeDefined()
    expect(select.text()).toContain('结束后可换株')
    expect(wrapper.find('[data-testid="gps-start-focus"]').exists()).toBe(false)
  })

  it('专注进行中/暂停：当前花株显示状态并在点击后交回首页收起或继续', async () => {
    const running = mountSheet({ slotId: 'novel', focusState: 'running' })
    await nextTick()
    expect(running.find('[data-testid="gps-start-focus"]').text()).toContain('正在照料中')
    expect(running.find('[data-testid="gps-focus-live"]').text()).toContain('自动落账')
    await running.find('[data-testid="gps-start-focus"]').trigger('click')
    expect(running.emitted('start-focus')?.[0]).toEqual(['novel'])
    running.unmount()

    const paused = mountSheet({ slotId: 'novel', focusState: 'paused' })
    await nextTick()
    expect(paused.find('[data-testid="gps-start-focus"]').text()).toBe('继续这一轮照料')
    expect(paused.find('[data-testid="gps-focus-live"]').text()).toContain('已暂停')
  })

  it('其他计时进行中：当前花株按钮禁用并说明，不让花园另起一轮打断它', async () => {
    const wrapper = mountSheet({ slotId: 'novel', focusState: 'busy' })
    await nextTick()
    const btn = wrapper.find('[data-testid="gps-start-focus"]')
    expect(btn.attributes('disabled')).toBeDefined()
    expect(btn.text()).toBe('其他计时进行中')
    expect(wrapper.find('[data-testid="gps-focus-live"]').exists()).toBe(false)
  })
})