import { beforeEach, describe, expect, it } from 'vitest'
import { storage } from '../../../engine/storage'
import {
  DEFAULT_PLANT_SLOTS, GARDEN_PLANT_CUSTOM_KEY, GARDEN_PLANT_SLOTS_KEY,
  reloadGardenPlantCustom, resetPlantSlots, setGardenPlantCustom, setPlantSlot,
  useGardenPlantCustom,
} from '../use-garden-plant-custom'

describe('use-garden-plant-custom 超级自定义', () => {
  beforeEach(() => {
    storage.setKV(GARDEN_PLANT_CUSTOM_KEY, false)
    storage.setKV(GARDEN_PLANT_SLOTS_KEY, {})
    resetPlantSlots()
    reloadGardenPlantCustom()
  })

  it('默认关 = 零行为变化', () => {
    const c = useGardenPlantCustom()
    expect(c.enabled.value).toBe(false)
  })

  it('开关持久化到 KV，重读后仍生效', () => {
    setGardenPlantCustom(true)
    expect(storage.getKV(GARDEN_PLANT_CUSTOM_KEY, false)).toBe(true)
    reloadGardenPlantCustom()
    expect(useGardenPlantCustom().enabled.value).toBe(true)
  })

  it('默认三株为荷/兰/竹，画风 theme 跟随主题', () => {
    const c = useGardenPlantCustom()
    expect(c.slots.value.novel.variety).toBe('lotus')
    expect(c.slots.value.reading.variety).toBe('orchid')
    expect(c.slots.value.calligraphy.variety).toBe('bamboo')
    expect(c.slots.value.novel.palette).toBe('theme')
  })

  it('单株更新只改自己，其他两株不变', () => {
    setPlantSlot('novel', { variety: 'plum', palette: 'jade', inkDensity: 0.6 })
    const c = useGardenPlantCustom()
    expect(c.slots.value.novel.variety).toBe('plum')
    expect(c.slots.value.novel.palette).toBe('jade')
    expect(c.slots.value.novel.inkDensity).toBe(0.6)
    expect(c.slots.value.reading.variety).toBe('orchid')
    expect(c.slots.value.calligraphy.variety).toBe('bamboo')
  })

  it('单株更新持久化到 KV，重读后仍生效', () => {
    setPlantSlot('reading', { variety: 'ginkgo' })
    storage.setKV(GARDEN_PLANT_CUSTOM_KEY, true)
    reloadGardenPlantCustom()
    expect(useGardenPlantCustom().slots.value.reading.variety).toBe('ginkgo')
    expect(useGardenPlantCustom().enabled.value).toBe(true)
  })

  it('一键恢复默认三株', () => {
    setPlantSlot('novel', { variety: 'pine', palette: 'gold' })
    resetPlantSlots()
    expect(useGardenPlantCustom().slots.value.novel).toEqual(DEFAULT_PLANT_SLOTS.novel)
  })

  it('脏 KV fail-soft：非法品种/画风/数值回落默认', () => {
    storage.setKV(GARDEN_PLANT_SLOTS_KEY, {
      novel: { variety: 'nope', palette: 'nope', inkDensity: 99 },
      reading: null,
    })
    storage.setKV(GARDEN_PLANT_CUSTOM_KEY, 'yes')
    reloadGardenPlantCustom()
    const c = useGardenPlantCustom()
    expect(c.enabled.value).toBe(false)
    expect(c.slots.value.novel.variety).toBe('lotus')
    expect(c.slots.value.novel.palette).toBe('theme')
    expect(c.slots.value.novel.inkDensity).toBe(1)
    expect(c.slots.value.reading.variety).toBe('orchid')
  })
})
