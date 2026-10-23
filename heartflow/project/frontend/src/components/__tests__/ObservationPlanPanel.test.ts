// ============================================================
// ObservationPlanPanel 今夜观测计划面板测试
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

/**
 * ⚠️ 行星档案测试依赖「今夜有没有裸眼行星」（由真实行星位置算出，随日期变化）。
 * 若用当前真实时间，测试会随季节腐烂 ⇒ **固定系统时间**到 2026-10-23 晚
 * （该夜土星/木星在地平线上，实测有 chip），保证断言稳定且可复现。
 */
afterEach(() => {
  vi.useRealTimers()
})

async function mountPanel() {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date('2026-10-23T20:30:00'))
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const mod = await import('../ObservationPlanPanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('ObservationPlanPanel 今夜观测计划面板', () => {
  it('渲染观测计划标题与概况三格', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.opp').exists()).toBe(true)
    expect(wrapper.text()).toContain('今夜观测计划')
    expect(wrapper.text()).toContain('月相')
    expect(wrapper.text()).toContain('观星指数')
    expect(wrapper.text()).toContain('星等上限')
    expect(wrapper.findAll('.opp-cell').length).toBe(3)
  })

  it('渲染开场摘要与分时段建议', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.opp-summary').exists()).toBe(true)
    expect(wrapper.text()).toContain('分时段建议')
    expect(wrapper.findAll('.opp-phase').length).toBeGreaterThanOrEqual(3)
  })

  it('渲染今夜最值得看清单', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('今夜最值得看')
    expect(wrapper.findAll('.opp-best').length).toBeGreaterThan(0)
  })

  it('温和洞察不超过 4 条', async () => {
    const wrapper = await mountPanel()
    const insights = wrapper.findAll('.opp-insights li')
    expect(insights.length).toBeGreaterThan(0)
    expect(insights.length).toBeLessThanOrEqual(4)
  })

  it('重新生成按钮可刷新计划', async () => {
    const wrapper = await mountPanel()
    const btn = wrapper.find('.opp-btn')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.opp-summary').exists()).toBe(true)
  })

  it('行星档案默认不展开（弹性条款 · 零行为变化）', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-test="opp-body-detail"]').exists()).toBe(false)
  })

  it('点选行星 → 就地展开该天体档案（含物理参数 + 科普正文）', async () => {
    const wrapper = await mountPanel()
    const chips = wrapper.findAll('[data-test^="opp-planet-"]')
    // 固定系统时间后应至少有一颗裸眼行星在地平线上（见 mountPanel 内的 setSystemTime）
    expect(chips.length).toBeGreaterThan(0)
    const label = (chips[0]!.attributes('data-test') ?? '').replace('opp-planet-', '')
    await chips[0]!.trigger('click')
    await wrapper.vm.$nextTick()

    const detail = wrapper.find('[data-test="opp-body-detail"]')
    expect(detail.exists()).toBe(true)
    const txt = detail.text()
    expect(txt).toContain(label)
    expect(txt).not.toContain('\\n') // 字面 \n 必须已切段
    expect(wrapper.find('[data-test="opp-body-facts"]').text().length).toBeGreaterThan(0)
    expect(wrapper.findAll('.opp-body-para').length).toBeGreaterThan(0)

    // 再点一次收起（可双向）
    await wrapper.findAll('[data-test^="opp-planet-"]')[0]!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="opp-body-detail"]').exists()).toBe(false)
  })
})

