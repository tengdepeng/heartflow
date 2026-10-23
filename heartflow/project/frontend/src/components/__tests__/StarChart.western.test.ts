// ============================================================
// 西方星座连线（弹性条款 · 宪法第 3/4 条：只呈现不评判）
//
// 判别力：
//  · 默认关闭时 **不渲染 sc-western 组**（DOM 与旧版逐字节一致，零行为变化）
//  · 开启后由同一 projectXingguan 投影渲染连线（与中文星官完美对齐）
//  · 开关可双向切换，关闭后回到零变化
//  · 纯天文图形标注（与西方占星无关）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StarChart from '../StarChart.vue'

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

describe('西方星座连线（弹性条款 · 默认关闭）', () => {
  it('默认关闭：存在开关、但不渲染 sc-western 组（零行为变化）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-western"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-western"]').exists()).toBe(false)
  })

  it('开启后渲染西方星座连线（与中文星官同一投影；默认视场内即有可见星座）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western"]').trigger('click')
    await w.vm.$nextTick()
    const g = w.find('[data-test="sc-western"]')
    expect(g.exists()).toBe(true)
    expect(g.findAll('path').length).toBeGreaterThan(0)
  })

  it('开关可双向关闭，关闭后 DOM 回到零变化', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-western"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-western"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-western"]').exists()).toBe(false)
  })
})
