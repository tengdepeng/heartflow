// 心流花园（心流页三株）组件测试
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import FocusGarden from '../FocusGarden.vue'
import GardenFlower from '../GardenFlower.vue'
import {
  resetPlantSlots, setGardenPlantCustom, setGardenShowcase, setPlantSlot,
} from '../../modules/emotion/use-garden-plant-custom'
import {
  recordGardenFocusMinutes, reloadGardenGrowth, setActiveGardenSlot,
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

describe('FocusGarden · 心流页三株', () => {
  beforeEach(async () => {
    const { storage } = await import('../../engine/storage')
    ;(storage as unknown as { __data: Map<string, unknown> }).__data.clear()
    reloadGardenGrowth()
    setActiveGardenSlot('novel')
    setGardenShowcase(true)
    setGardenPlantCustom(false)
    resetPlantSlots()
  })

  it('默认可见：三株是首页核心视觉，标签为写小说/读论文/练字', async () => {
    const wrapper = mount(FocusGarden, { props: { progress: 60 } })
    await nextTick()
    expect(wrapper.find('[data-test="focus-garden"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-slot]').length).toBe(3)
    const text = wrapper.text()
    expect(text).toContain('写小说')
    expect(text).toContain('读论文')
    expect(text).toContain('练字')
  })

  it('可关：关掉展示开关后零 DOM（零强制）', async () => {
    setGardenShowcase(false)
    const wrapper = mount(FocusGarden, { props: { progress: 60 } })
    await nextTick()
    expect(wrapper.find('[data-test="focus-garden"]').exists()).toBe(false)
  })

  it('默认荷兰竹，不依赖品种自定义开关', async () => {
    setGardenPlantCustom(false)
    const wrapper = mount(FocusGarden, { props: { progress: 60 } })
    await nextTick()
    const flowers = wrapper.findAllComponents(GardenFlower)
    expect(flowers.length).toBe(3)
    expect(flowers.map(f => f.props('variety'))).toEqual(['lotus', 'orchid', 'bamboo'])
  })

  it('实时专注只喂给正在照料的那一株，三株不再共用同一个进度', async () => {
    const wrapper = mount(FocusGarden, { props: { progress: 80, sessionMinutes: 25 } })
    await nextTick()
    const flowers = wrapper.findAllComponents(GardenFlower)
    expect(flowers.length).toBe(3)
    // 80% × 25 分钟 = 20 分钟；20/75 ≈ 27%，只有照料中的写小说涨
    expect(flowers[0].props('progress')).toBe(27)
    expect(flowers[1].props('progress')).toBe(0)
    expect(flowers[2].props('progress')).toBe(0)
  })

  it('长期累计各自独立：读论文已长到 80%，切回写小说后仍保留', async () => {
    recordGardenFocusMinutes('reading', 60)
    setActiveGardenSlot('novel')
    const wrapper = mount(FocusGarden, { props: { progress: 0 } })
    await nextTick()
    const flowers = wrapper.findAllComponents(GardenFlower)
    expect(flowers[0].props('progress')).toBe(0)
    expect(flowers[1].props('progress')).toBe(80)
    expect(flowers[2].props('progress')).toBe(0)
    expect(wrapper.text()).toContain('盛放')
  })

  it('三株是活的可点物件：摆动动画开启，点击发出 select 且标记正在照料', async () => {
    const wrapper = mount(FocusGarden, { props: { progress: 0 } })
    await nextTick()
    const flowers = wrapper.findAllComponents(GardenFlower)
    flowers.forEach(f => expect(f.props('paused')).toBe(false))
    const plants = wrapper.findAll('[data-slot]')
    expect(plants.length).toBe(3)
    expect(plants[0].attributes('data-active')).toBe('true')
    await plants[1].trigger('click')
    const selectEvents = wrapper.emitted('select') || []
    expect(selectEvents[selectEvents.length - 1]).toEqual(['reading'])
  })

  it('品种/画风/墨色自定义仍生效（播种或面板改过则尊重）', async () => {
    setPlantSlot('novel', { variety: 'ginkgo', palette: 'gold', inkDensity: 0.5 })
    const wrapper = mount(FocusGarden, { props: { progress: 60 } })
    await nextTick()
    const novel = wrapper.findAllComponents(GardenFlower)[0]
    expect(novel.props('variety')).toBe('ginkgo')
    expect(novel.props('palette')).toBe('gold')
    expect(novel.props('inkDensity')).toBe(0.5)
  })

  it('非法 progress 不崩，回落 0', async () => {
    const wrapper = mount(FocusGarden, { props: { progress: Number.NaN } })
    await nextTick()
    expect(wrapper.text()).toContain('静待落笔')
    expect(wrapper.findAllComponents(GardenFlower).length).toBe(3)
  })
})
