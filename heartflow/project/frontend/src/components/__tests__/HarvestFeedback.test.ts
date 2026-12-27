// 专注完成 · 收成反馈测试：只陈述事实、门控三株展示、按真实花株生长提示、完成边沿出现、可关闭、新一轮复位。
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { buildHarvestFeedbackCopy } from '../../modules/garden/harvest-feedback'
import { setGardenShowcase } from '../../modules/emotion/use-garden-plant-custom'
import {
  recordGardenFocusMinutes,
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

async function resetGarden() {
  const { storage } = await import('../../engine/storage')
  ;(storage as unknown as { __data: Map<string, unknown> }).__data.clear()
  reloadGardenGrowth()
  setActiveGardenSlot('novel')
}

describe('buildHarvestFeedbackCopy', () => {
  it('只陈述事实，无比较/连胜/内疚/物质承诺', () => {
    const copy = buildHarvestFeedbackCopy(3)
    expect(copy).toContain('第 3 次专注已落定')
    expect(copy).not.toMatch(/连胜|超过|击败|落后|失败|中断|记得兑现/)
  })
  it('非法完成数回落中性叙述', () => {
    expect(buildHarvestFeedbackCopy(0)).toContain('第 1 次')
    expect(buildHarvestFeedbackCopy(NaN)).toContain('第 1 次')
  })
  it('未到可收成时只陈述这一株又长了一寸，不提收成', () => {
    const copy = buildHarvestFeedbackCopy(2, false, '写小说')
    expect(copy).toContain('「写小说」又长了一寸')
    expect(copy).not.toContain('收成')
  })
  it('真满一轮时才提示已可收成一颗种子', () => {
    const copy = buildHarvestFeedbackCopy(2, true, '读论文')
    expect(copy).toContain('「读论文」又长了一寸')
    expect(copy).toContain('已可收成一颗种子')
  })
})

describe('HarvestFeedback · 组件', () => {
  beforeEach(async () => {
    await resetGarden()
    setGardenShowcase(true)          // 三株展示默认开
  })

  it('关掉三株展示 → 即使完成态也零 DOM（零强制，反馈随花园一起消失）', async () => {
    setGardenShowcase(false)
    const { default: HarvestFeedback } = await import('../HarvestFeedback.vue')
    const wrapper = mount(HarvestFeedback, { props: { active: true, count: 2 } })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(false)
  })

  it('默认三株展示开：完成边沿出现，按真实进度只说长了一寸；可关闭且本轮不再出现', async () => {
    recordGardenFocusMinutes('novel', 25)
    const { default: HarvestFeedback } = await import('../HarvestFeedback.vue')
    const wrapper = mount(HarvestFeedback, { props: { active: false, count: 2 } })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(false)

    await wrapper.setProps({ active: true })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('第 2 次专注已落定')
    expect(wrapper.text()).toContain('「写小说」又长了一寸')
    expect(wrapper.text()).not.toContain('收成')

    await wrapper.find('[data-testid="hf-harvest-feedback-close"]').trigger('click')
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(false)
  })

  it('当前照料的那株真满 75 分钟才提示已可收成一颗种子', async () => {
    recordGardenFocusMinutes('novel', 75)
    const { default: HarvestFeedback } = await import('../HarvestFeedback.vue')
    const wrapper = mount(HarvestFeedback, { props: { active: false, count: 1 } })
    await nextTick()
    await wrapper.setProps({ active: true })
    await nextTick()
    expect(wrapper.text()).toContain('「写小说」又长了一寸')
    expect(wrapper.text()).toContain('已可收成一颗种子')
  })

  it('文案跟随当前照料的那株，不写死成第一株', async () => {
    setActiveGardenSlot('reading')
    recordGardenFocusMinutes('reading', 25)
    const { default: HarvestFeedback } = await import('../HarvestFeedback.vue')
    const wrapper = mount(HarvestFeedback, { props: { active: false, count: 1 } })
    await nextTick()
    await wrapper.setProps({ active: true })
    await nextTick()
    expect(wrapper.text()).toContain('「读论文」又长了一寸')
    expect(wrapper.text()).not.toContain('写小说')
  })

  it('完成态保持不重复触发；开新一轮（active 归 false）复位后可再提示', async () => {
    const { default: HarvestFeedback } = await import('../HarvestFeedback.vue')
    // 挂载即完成态不提示（避免切路由回来重复打扰）；用 false→true 边沿触发
    const wrapper = mount(HarvestFeedback, { props: { active: false, count: 1 } })
    await nextTick()
    await wrapper.setProps({ active: true })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(true)
    await wrapper.find('[data-testid="hf-harvest-feedback-close"]').trigger('click')
    // active 仍为 true，不应因属性重发而复活
    await wrapper.setProps({ count: 1 })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(false)

    await wrapper.setProps({ active: false })
    await nextTick()
    await wrapper.setProps({ active: true, count: 2 })
    await nextTick()
    expect(wrapper.find('[data-testid="hf-harvest-feedback"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('第 2 次')
  })
})