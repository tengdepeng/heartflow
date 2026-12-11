import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { storage } from '../../engine/storage'
import GardenPlantPanel from '../GardenPlantPanel.vue'
import {
  GARDEN_PLANT_CUSTOM_KEY, GARDEN_PLANT_SLOTS_KEY, GARDEN_SHOWCASE_KEY,
  reloadGardenPlantCustom, resetPlantSlots, setGardenPlantCustom, setGardenShowcase,
} from '../../modules/emotion/use-garden-plant-custom'
import { PLANT_VARIETY_IDS, GARDEN_PALETTE_IDS } from '../../modules/emotion/garden-plants'

describe('GardenPlantPanel 植物自定义面板（宪法第二条）', () => {
  beforeEach(() => {
    storage.setKV(GARDEN_PLANT_CUSTOM_KEY, false)
    storage.setKV(GARDEN_PLANT_SLOTS_KEY, {})
    storage.setKV(GARDEN_SHOWCASE_KEY, true)
    resetPlantSlots()
    setGardenPlantCustom(false)
    setGardenShowcase(true)
    reloadGardenPlantCustom()
  })

  it('首页三株展示开关默认开、可关、持久化，且与品种自定义解耦', async () => {
    const w = mount(GardenPlantPanel)
    const showcase = w.find('[data-test="garden-showcase-toggle"]')
    expect(showcase.attributes('aria-checked')).toBe('true')
    await showcase.trigger('click')
    expect(showcase.attributes('aria-checked')).toBe('false')
    expect(storage.getKV(GARDEN_SHOWCASE_KEY, true)).toBe(false)
    // 关掉展示不影响品种自定义开关（两者解耦）
    expect(w.find('[data-test="garden-custom-toggle"]').attributes('aria-checked')).toBe('false')
    setGardenShowcase(true)
  })

  it('默认关闭：面板零 DOM（不挂载三株预览/控件）', () => {
    const w = mount(GardenPlantPanel)
    expect(w.find('[data-test="garden-plant-panel"]').exists()).toBe(true)
    expect(w.find('[data-test="garden-custom-toggle"]').attributes('aria-checked')).toBe('false')
    expect(w.findAll('.gpp-slot').length).toBe(0)
    expect(w.findAll('.gpp-variety').length).toBe(0)
  })

  it('点击开关开启：渲染三株 + 12 品种 + 5 画风，aria-checked 同步', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    expect(w.find('[data-test="garden-custom-toggle"]').attributes('aria-checked')).toBe('true')
    expect(w.findAll('.gpp-slot').length).toBe(3)
    expect(w.findAll('[data-slot]').map(n => n.attributes('data-slot'))).toEqual(['novel', 'reading', 'calligraphy'])
    // 每株 12 品种 + 5 画风
    expect(w.findAll('.gpp-variety').length).toBe(36)
    expect(w.findAll('.gpp-palette').length).toBe(15)
    // 预览即时渲染（3 株各有 GardenFlower SVG）
    expect(w.findAll('.gpp-preview svg').length).toBe(3)
    // 持久化到 KV
    expect(storage.getKV(GARDEN_PLANT_CUSTOM_KEY, false)).toBe(true)
  })

  it('品种选择：点「梅」只改第一株，预览即时生效', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    const first = w.find('[data-slot="novel"]')
    const plum = first.findAll('[data-variety]').find(n => n.attributes('data-variety') === 'plum')
    expect(plum).toBeTruthy()
    await plum!.trigger('click')
    expect(plum!.attributes('aria-pressed')).toBe('true')
    // 预览里的花名标签跟着变（GardenFlower 的 label）
    expect(first.find('.flower-label').text()).toBe('梅')
    // 其他两株不受影响
    expect(w.find('[data-slot="reading"] .flower-label').text()).toBe('兰')
    expect(w.find('[data-slot="calligraphy"] .flower-label').text()).toBe('竹')
    // KV 落盘
    const saved = storage.getKV<Record<string, { variety: string }>>(GARDEN_PLANT_SLOTS_KEY, {})
    expect(saved?.novel?.variety).toBe('plum')
  })

  it('画风切换：跟随主题 / 朱砂 / 青绿 / 金碧 / 月白 五档可选且互斥', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    const first = w.find('[data-slot="novel"]')
    expect(first.findAll('[data-palette]').map(n => n.attributes('data-palette'))).toEqual(GARDEN_PALETTE_IDS)
    const jade = first.findAll('[data-palette]').find(n => n.attributes('data-palette') === 'jade')
    await jade!.trigger('click')
    expect(jade!.attributes('aria-pressed')).toBe('true')
    const theme = first.findAll('[data-palette]').find(n => n.attributes('data-palette') === 'theme')
    expect(theme!.attributes('aria-pressed')).toBe('false')
    const saved = storage.getKV<Record<string, { palette: string }>>(GARDEN_PLANT_SLOTS_KEY, {})
    expect(saved?.novel?.palette).toBe('jade')
  })

  it('墨色滑块：调低浓淡落盘，预览花瓣 opacity 随之降低', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    const first = w.find('[data-slot="novel"]')
    const before = Number(first.find('.gpp-preview path').attributes('opacity'))
    const ink = first.findAll('input[type="range"]')[1]
    await ink.setValue('0.5')
    const after = Number(first.find('.gpp-preview path').attributes('opacity'))
    expect(after).toBeLessThan(before)
    const saved = storage.getKV<Record<string, { inkDensity: number }>>(GARDEN_PLANT_SLOTS_KEY, {})
    expect(saved?.novel?.inkDensity).toBe(0.5)
  })

  it('恢复默认：三株回到荷/兰/竹 + 跟随主题 + 墨色满', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    await w.find('[data-slot="novel"] [data-variety="plum"]').trigger('click')
    await w.find('[data-slot="reading"] [data-palette="gold"]').trigger('click')
    await w.find('.gpp-footer button').trigger('click')
    const labels = w.findAll('.flower-label').map(n => n.text())
    expect(labels).toEqual(['荷', '兰', '竹'])
    const saved = storage.getKV<Record<string, { variety: string; palette: string; inkDensity: number }>>(GARDEN_PLANT_SLOTS_KEY, {})
    expect(saved?.reading?.palette).toBe('theme')
    expect(saved?.novel?.inkDensity).toBe(1)
  })

  it('品种清单锁定 12 种，不缺不重', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    const ids = w.find('[data-slot="novel"]').findAll('[data-variety]').map(n => n.attributes('data-variety'))
    expect(ids).toEqual(PLANT_VARIETY_IDS)
  })

  it('生长演示滑块只改本地预览，不写 KV', async () => {
    const w = mount(GardenPlantPanel)
    await w.find('[data-test="garden-custom-toggle"]').trigger('click')
    const first = w.find('[data-slot="novel"]')
    const demo = first.findAll('input[type="range"]')[0]
    await demo.setValue('10')
    expect(first.find('.gpp-slot-stage').text()).toBe('芽')
    // 阶段文本变了，但配置 KV 不含 progress
    const saved = storage.getKV<Record<string, Record<string, unknown>>>(GARDEN_PLANT_SLOTS_KEY, {})
    expect('progress' in (saved?.novel ?? {})).toBe(false)
  })
})
