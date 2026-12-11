// 心流花园（心流页三株）组件测试
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import FocusGarden from '../FocusGarden.vue'
import GardenFlower from '../GardenFlower.vue'
import {
  resetPlantSlots, setGardenPlantCustom, setGardenShowcase, setPlantSlot,
} from '../../modules/emotion/use-garden-plant-custom'

vi.mock('../../engine/storage', () => {
  const data = new Map<string, unknown>()
  return {
    storage: {
      getKV: (k: string, d: unknown) => (data.has(k) ? data.get(k) : d),
      setKV: (k: string, v: unknown) => { data.set(k, v) },
    },
  }
})

describe('FocusGarden · 心流页三株', () => {
  beforeEach(() => {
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

  it('三株进度接真实专注进度，五档形态同步', async () => {
    const wrapper = mount(FocusGarden, { props: { progress: 80 } })
    await nextTick()
    const flowers = wrapper.findAllComponents(GardenFlower)
    expect(flowers.length).toBe(3)
    flowers.forEach(f => expect(f.props('progress')).toBe(80))
    expect(wrapper.text()).toContain('盛放')
    expect(wrapper.text()).toContain('繁花渐盛')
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
