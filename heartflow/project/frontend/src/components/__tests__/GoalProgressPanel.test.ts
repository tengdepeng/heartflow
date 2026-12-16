// ============================================================
// 成长庭院 · 进度统计面板测试
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import type { Goal } from '../../modules/goal'

/** After vi.resetModules() a static import points at the old core instance. */
let flushHF: () => Promise<void> = async () => {}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: `g_${Math.random().toString(36).slice(2, 8)}`,
    title: '学习一门新语言',
    description: '',
    tier: 'target',
    status: 'growing',
    domain: 'growth',
    order: 0,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
    anchorCount: 10,
    anchorDone: 4,
    ...overrides,
  }
}

async function mountPanel(goals: any[] = [], kvStore: Record<string, any> = {}) {
  await flushHF()
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  flushHF = core.flushStorage
  const mod = await import('../GoalProgressPanel.vue')
  const wrapper = mount(mod.default, { props: { goals } })
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('GoalProgressPanel 进度统计', () => {
  it('空状态提示', async () => {
    const wrapper = await mountPanel([])
    expect(wrapper.text()).toContain('进度统计')
    expect(wrapper.text()).toContain('暂无目标数据')
  })

  it('展示目标统计概览', async () => {
    const wrapper = await mountPanel([
      goal({ status: 'growing', anchorCount: 10, anchorDone: 5 }),
      goal({ status: 'bloom', anchorCount: 5, anchorDone: 5 }),
      goal({ status: 'dormant', anchorCount: 0, anchorDone: 0 }),
    ])
    const nums = wrapper.findAll('.gp-stat-num').map(n => n.text())
    expect(nums[0]).toBe('3')      // 总目标
    expect(nums[1]).toBe('1')      // 活跃
    expect(nums[2]).toBe('1')      // 已开花
    expect(nums[3]).toBe('1')      // 休眠
    expect(nums[4]).toBe('75%')    // 平均进度（休眠目标无锚点被排除）
    expect(nums[5]).toBe('10/15')  // 锚点
    expect(wrapper.text()).toContain('生长中')
  })

  it('展示生长日志', async () => {
    const logs = [{
      id: 'log_1',
      goalId: 'g_log',
      event: 'status_change',
      detail: '状态从 seed 变为 growing',
      fromStatus: 'seed',
      toStatus: 'growing',
      progress: 0.4,
      recordedAt: '2026-08-20T08:00:00.000Z',
    }]
    const wrapper = await mountPanel([], { 'hf:goal_progress_logs': logs })
    // 触发 watch 加载日志
    await wrapper.setProps({ goals: [goal({ id: 'g_log', title: '写一本书' })] })
    const logsTab = wrapper.findAll('.gp-tab')[2]
    await logsTab.trigger('click')
    expect(wrapper.text()).toContain('生长日志')
    expect(wrapper.text()).toContain('状态变化')
    expect(wrapper.text()).toContain('写一本书')
  })

  it('拍摄快照并持久化', async () => {
    const wrapper = await mountPanel([])
    const g = goal({ id: 'g_snap', title: '跑完马拉松', anchorCount: 4, anchorDone: 2 })
    await wrapper.setProps({ goals: [g] })
    const snapTab = wrapper.findAll('.gp-tab')[3]
    await snapTab.trigger('click')
    await wrapper.find('.gp-select').setValue('g_snap')
    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    expect(wrapper.text()).toContain('50%')
    await flushHF()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:goal_progress_snapshots'].length).toBe(1)
    expect(saved.kvStore['hf:goal_progress_snapshots'][0].goalId).toBe('g_snap')
  })

  it('对比页签：多选目标并排展示各自进度', async () => {
    const wrapper = await mountPanel([
      goal({ id: 'g_a', title: '甲目标', anchorCount: 10, anchorDone: 8 }),
      goal({ id: 'g_b', title: '乙目标', anchorCount: 10, anchorDone: 2 }),
    ])
    const compareTab = wrapper.findAll('.gp-tab')[1]
    await compareTab.trigger('click')
    expect(wrapper.text()).toContain('多目标进度对比')

    // 未选时提示
    expect(wrapper.text()).toContain('点选上方目标即可并排对比')

    // 勾选甲目标
    await wrapper.findAll('.gp-chip')[0].trigger('click')
    // 勾选乙目标（每次重新 findAll，避免缓存过期 DOM）
    await wrapper.findAll('.gp-chip')[1].trigger('click')

    expect(wrapper.text()).toContain('甲目标')
    expect(wrapper.text()).toContain('乙目标')
    expect(wrapper.text()).toContain('80%') // 甲 8/10
    expect(wrapper.text()).toContain('20%') // 乙 2/10
    expect(wrapper.findAll('.gp-compare-row').length).toBe(2)

    // 取消勾选乙目标后只剩甲
    await wrapper.findAll('.gp-chip')[1].trigger('click')
    expect(wrapper.findAll('.gp-compare-row').length).toBe(1)
  })

  it('对比页签：快照速率透出到对比行', async () => {
    const snapshots = [
      { id: 's1', goalId: 'g_a', anchorDone: 2, anchorCount: 10, progress: 0.2, status: 'growing', recordedAt: '2026-10-01T00:00:00.000Z' },
      { id: 's2', goalId: 'g_a', anchorDone: 4, anchorCount: 10, progress: 0.4, status: 'growing', recordedAt: '2026-10-11T00:00:00.000Z' },
    ]
    const wrapper = await mountPanel(
      [goal({ id: 'g_a', title: '甲目标', anchorCount: 10, anchorDone: 4 })],
      { 'hf:goal_progress_snapshots': snapshots },
    )
    const compareTab = wrapper.findAll('.gp-tab')[1]
    await compareTab.trigger('click')
    await wrapper.findAll('.gp-chip')[0].trigger('click')
    expect(wrapper.text()).toContain('上升 2%/天')
    expect(wrapper.text()).toContain('2 张快照')
  })
})
