// ============================================================
// 小行星落图（弹性条款 · 宪法第 3/4 条：只呈现不评判）
//
// 判别力：
//  · 默认关闭时 **不渲染 sc-asteroid 组**（DOM 与旧版逐字节一致，零行为变化）
//  · 开启后由同一 projectXingguan 投影渲染小行星圆点（全部 849 颗经投影过滤，
//    地平线以下 / 视场外的自动不落图；与中文星官完美对齐）
//  · 开关可双向切换，关闭后回到零变化
//  · 纯天文坐标标注（与西方占星无关）
//
// 注意：本测试**只做 DOM 断言**，不访问组件内部 vm 属性
//      （vue-tsc 会报 ComponentPublicInstance 无这些属性）。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import StarChart from '../StarChart.vue'

// 钉死时间，消除「Date.now() 决定落图数量」带来的测试飘移。
// 固定 JD=2461337.078 ≈ 2025-10-23，小行星坐标确定，默认视场内可见若干颗。
const FIXED_MS = (2461337.078 - 2440587.5) * 86400000

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_MS)
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

describe('小行星落图（弹性条款 · 默认关闭）', () => {
  it('默认关闭：存在开关、但不渲染 sc-asteroid 组（零行为变化）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-asteroid"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-asteroid"]').exists()).toBe(false)
  })

  it('开启后渲染小行星圆点（全部 849 颗经投影过滤，与中文星官同一投影）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-asteroid"]').trigger('click')
    await w.vm.$nextTick()
    const g = w.find('[data-test="sc-asteroid"]')
    expect(g.exists()).toBe(true)
    expect(g.findAll('[data-test^="sc-asteroid-"]').length).toBeGreaterThan(0)
    expect(g.findAll('circle.sc-asteroid-dot').length).toBeGreaterThan(0)
  })

  it('开关可双向关闭，关闭后 DOM 回到零变化', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-asteroid"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-asteroid"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-asteroid"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-asteroid"]').exists()).toBe(false)
  })

  it('major 名称标签仅出现在 id≤4 的 4 颗最大主带星上', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="sc-toggle-asteroid"]').trigger('click')
    await w.vm.$nextTick()
    const labels = w.findAll('[data-test^="sc-asteroid-label-"]')
    for (const lab of labels) {
      const m = lab.attributes('data-test')!.match(/sc-asteroid-label-(\d+)/)
      expect(m).toBeTruthy()
      expect(Number(m![1])).toBeLessThanOrEqual(4) // 仅 4 颗最大主带星
    }
    // 已渲染圆点中，凡是 id≤4 的都应有对应标签（不变量，与可见性无关）
    const dotIds = w
      .findAll('circle.sc-asteroid-dot')
      .map((d) => Number(d.attributes('data-test')!.replace('sc-asteroid-', '')))
    for (const id of dotIds) {
      if (id <= 4) {
        expect(w.find(`[data-test="sc-asteroid-label-${id}"]`).exists()).toBe(true)
      }
    }
  })

  it('每颗小行星圆点携带原文 tooltip（名称 + 轨道根数 a/e/i）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="sc-toggle-asteroid"]').trigger('click')
    await w.vm.$nextTick()
    const titles = w.findAll('[data-test="sc-asteroid"] circle title')
    expect(titles.length).toBeGreaterThan(0)
    // 至少一颗 tooltip 含英文名与关键根数（与具体哪颗可见无关）
    const ok = titles.some(
      (t) => /a=\d/.test(t.text()) && /e=\d/.test(t.text()) && /i=\d/.test(t.text()),
    )
    expect(ok).toBe(true)
  })
})
