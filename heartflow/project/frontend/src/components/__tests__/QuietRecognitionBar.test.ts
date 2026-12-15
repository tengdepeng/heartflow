// 弱社交认可横条组件测试
// 覆盖：空态、见证渲染、今日计数、收获文案、立场说明
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'

const state = vi.hoisted(() => ({
  witnesses: [] as Array<{ id: string; advisorId: string; eventType: string; title: string; timestamp: string; viewed: boolean }>,
  rewards: [] as Array<{ status: string }>,
  todayCount: 0,
}))

vi.mock('../../modules/advisor/witness', () => ({
  useAdvisorWitness: () => ({
    witnesses: { value: state.witnesses },
    getWitnessStats: () => ({
      totalWitnessed: state.witnesses.length,
      byType: {},
      byAdvisor: {},
      firstWitnessAt: '',
      lastWitnessAt: '',
      mostActiveAdvisor: '',
    }),
  }),
}))
vi.mock('../../modules/self-reward/store', () => ({
  useSelfReward: () => ({
    rewards: { value: state.rewards },
    stats: { value: { total: state.rewards.length, pending: 0, redeemable: 0, redeemed: state.rewards.filter(r => r.status === 'redeemed').length } },
  }),
}))
vi.mock('../../resonance/bridges/timer', () => ({
  useTimer: () => ({ get todayCompletedCount() { return state.todayCount } }),
}))

import QuietRecognitionBar from '../QuietRecognitionBar.vue'

beforeEach(() => {
  clearAll()
  state.witnesses = []
  state.rewards = []
  state.todayCount = 0
})

describe('QuietRecognitionBar', () => {
  it('无见证时给空态与不打分立场', () => {
    const w = mount(QuietRecognitionBar)
    expect(w.find('[data-test="qrb-empty"]').exists()).toBe(true)
    expect(w.text()).toContain('没有人在给你打分')
    expect(w.find('[data-test="qrb-moments"]').exists()).toBe(false)
  })

  it('有见证时渲染最近足迹与今日计数', () => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    state.witnesses = [
      { id: 'w2', advisorId: 'a1', eventType: 'personal-growth', title: '一次突破', timestamp: `${today}T10:00:00`, viewed: false },
      { id: 'w1', advisorId: 'a1', eventType: 'first-focus', title: '第一次专注', timestamp: '2026-01-01T10:00:00.000Z', viewed: true },
    ]
    const w = mount(QuietRecognitionBar)
    expect(w.find('[data-test="qrb-moments"]').exists()).toBe(true)
    expect(w.findAll('.qrb-moment').length).toBe(2)
    expect(w.find('[data-test="qrb-today"]').text()).toContain('+1')
    expect(w.text()).toContain('个人成长')
    expect(w.text()).not.toMatch(/排名|超过|别人/)
  })

  it('今日有专注时显示事实性收获文案，无攀比', () => {
    state.todayCount = 2
    const w = mount(QuietRecognitionBar)
    expect(w.find('[data-test="qrb-harvest"]').text()).toContain('第 2 次专注已落定')
    expect(w.find('[data-test="qrb-harvest"]').text()).not.toMatch(/棒|最|超过/)
  })
})
