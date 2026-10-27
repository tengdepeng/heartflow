// ============================================================
// DailyAlmanacChip 组件测试
// 覆盖：默认渲染 · 超级自定义总开关关闭后彻底不渲染 · 重新开启即时恢复
//       · 双体系对照可展开
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DailyAlmanacChip from '../DailyAlmanacChip.vue'
import { useAlmanacDayCardEnabled, setAlmanacDayCardEnabled } from '../../modules/almanac/use-almanac-prefs'

describe('DailyAlmanacChip', () => {
  beforeEach(() => {
    localStorage.clear()
    setAlmanacDayCardEnabled(true)
  })

  it('默认开启时渲染今日七曜与值宿', () => {
    const w = mount(DailyAlmanacChip)
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(true)
    expect(w.find('.dl-luminary').text()).toMatch(/曜/)
    expect(w.find('.dl-mansion-val').text().length).toBeGreaterThan(0)
  })

  it('总开关关闭：卡片彻底不渲染（不留空壳）', async () => {
    setAlmanacDayCardEnabled(false)
    await nextTick()
    const w = mount(DailyAlmanacChip)
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(false)
  })

  it('总开关重新开启：即时恢复渲染（无需刷新）', async () => {
    setAlmanacDayCardEnabled(false)
    await nextTick()
    const w = mount(DailyAlmanacChip)
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(false)
    setAlmanacDayCardEnabled(true)
    await nextTick()
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(true)
  })

  it('组件与全局偏好共享同一真源（外部改状态即生效）', async () => {
    const w = mount(DailyAlmanacChip)
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(true)
    useAlmanacDayCardEnabled().value = false
    await nextTick()
    expect(w.find('[data-test="daily-luminary"]').exists()).toBe(false)
  })

  it('双体系对照默认收起，点击后展开', async () => {
    const w = mount(DailyAlmanacChip)
    expect(w.find('[data-test="dl-dual"]').exists()).toBe(false)
    await w.find('[data-test="dl-toggle"]').trigger('click')
    expect(w.find('[data-test="dl-dual"]').exists()).toBe(true)
  })
})
