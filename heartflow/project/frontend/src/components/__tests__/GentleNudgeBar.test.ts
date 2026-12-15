// 不惩罚引导横条组件测试
// 覆盖：四态渲染、动作链接映射、无惩罚措辞
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'

const state = vi.hoisted(() => ({
  grace: { enabled: false, restWeekdays: [] as number[], freezeQuota: 0, frozenDates: [] as string[] },
  habits: [] as Array<{ enabled: boolean; streak: number; completedDates?: string[] }>,
  todayCount: 0,
}))

vi.mock('../../modules/streak/grace', async () => {
  const actual = await vi.importActual<typeof import('../../modules/streak/grace')>('../../modules/streak/grace')
  return {
    ...actual,
    useStreakGrace: () => ({ config: { value: state.grace } }),
  }
})
vi.mock('../../modules/discipline/workshop', () => ({
  getHabits: () => state.habits,
}))
vi.mock('../../resonance/bridges/timer', () => ({
  useTimer: () => ({ get todayCompletedCount() { return state.todayCount } }),
}))

import GentleNudgeBar from '../GentleNudgeBar.vue'

beforeEach(() => {
  clearAll()
  state.grace = { enabled: false, restWeekdays: [], freezeQuota: 0, frozenDates: [] }
  state.habits = []
  state.todayCount = 0
})

describe('GentleNudgeBar', () => {
  it('无记录时给最低门槛引导，动作跳自律工坊', () => {
    const w = mount(GentleNudgeBar)
    expect(w.attributes('data-tone')).toBe('unknown')
    expect(w.find('[data-test="gnb-headline"]').text()).toContain('记一句')
    expect(w.find('[data-test="gnb-action"]').attributes('href')).toBe('#/discipline-workshop')
    expect(w.text()).not.toMatch(/失败|惩罚|清零/)
  })

  it('习惯有连续时只陈述事实，动作跳逐日心锚', () => {
    state.habits = [{ enabled: true, streak: 5 }]
    state.todayCount = 1
    const w = mount(GentleNudgeBar)
    expect(w.attributes('data-tone')).toBe('steady')
    expect(w.find('[data-test="gnb-headline"]').text()).toContain('5 天')
    expect(w.find('[data-test="gnb-action"]').attributes('href')).toBe('#/anchor')
  })

  it('上次有记录今天空着时温和接住', () => {
    state.habits = [{ enabled: true, streak: 0, completedDates: ['2026-01-01'] }]
    const w = mount(GentleNudgeBar)
    expect(w.attributes('data-tone')).toBe('returning')
    expect(w.find('[data-test="gnb-headline"]').text()).toContain('回来了')
    expect(w.find('[data-test="gnb-action"]').attributes('href')).toBe('#/discipline-workshop')
  })

  it('宽容日给「照常算数」，动作跳宽容房间', () => {
    const today = new Date()
    state.grace = {
      enabled: true,
      restWeekdays: [today.getDay()],
      freezeQuota: 2,
      frozenDates: [],
    }
    const w = mount(GentleNudgeBar)
    expect(w.attributes('data-tone')).toBe('grace')
    expect(w.find('[data-test="gnb-headline"]').text()).toContain('算数')
    expect(w.find('[data-test="gnb-action"]').attributes('href')).toBe('#/streak-grace')
  })
})
