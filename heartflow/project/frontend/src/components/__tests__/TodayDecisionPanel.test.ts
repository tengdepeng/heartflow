// ============================================================
// 今日决策面板组件测试（#115）
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import TodayDecisionPanel from '../TodayDecisionPanel.vue'
import type { TodayDecision } from '../../modules/body/today-decision'

// vi.mock 会被提升到文件顶部，fixture 必须用 vi.hoisted 定义
const { DECISION, ACTION_LOG_STATE } = vi.hoisted(() => ({
  ACTION_LOG_STATE: { checkedIds: [] as string[] },
  DECISION: {
    date: '2026-03-15',
    verdict: 'rest',
    headline: '今天更适合收一收',
    summary: '恢复分：52 分（偏低），2 个分量参与对照',
    score: 52,
    drivers: [
      { key: 'recovery', label: '恢复分', detail: '52 分（偏低），2 个分量参与对照', direction: 'caution' },
      { key: 'sleepDebt', label: '睡眠债务', detail: '近 7 天 5 条记录，净欠 200 分钟', direction: 'caution' },
    ],
    actions: [
      { id: 'sleep-earlier', label: '今晚早一点睡', detail: '把睡眠时长补回来。', kind: 'sleep' },
      { id: 'gentle-move', label: '只做轻松活动', detail: '散步、拉伸一类。', kind: 'move' },
    ],
    confidence: 'medium',
    missingData: ['训练负荷：需要运动强度或心率区间记录'],
    disclaimer: '今日决策只做自身对照，不构成诊断或训练处方。',
  } as TodayDecision,
}))

vi.mock('../../modules/body/health-timeline', () => ({
  readHealthTimeline: () => [],
}))
vi.mock('../../modules/body/today-decision', () => ({
  decideFromTimeline: () => DECISION,
  TODAY_DECISION_DISCLAIMER: DECISION.disclaimer,
}))
vi.mock('../../modules/body/action-log', () => ({
  buildActionReview: () => null,
  listActions: () => ACTION_LOG_STATE.checkedIds.map((actionId) => ({ actionId })),
}))

beforeEach(() => { ACTION_LOG_STATE.checkedIds = [] })

describe('TodayDecisionPanel', () => {
  it('渲染结论、驱动、动作、缺口与免责声明', async () => {
    const w = mount(TodayDecisionPanel)
    await nextTick()
    const panel = w.get('[data-test="today-decision"]')
    expect(panel.attributes('data-verdict')).toBe('rest')
    expect(w.get('[data-test="td-headline"]').text()).toBe('今天更适合收一收')
    expect(w.get('[data-test="td-confidence"]').text()).toBe('依据一般')
    expect(w.findAll('[data-test="td-drivers"] .td-driver')).toHaveLength(2)
    expect(w.find('[data-test="td-missing"]').text()).toContain('训练负荷')
    expect(w.text()).toContain('不构成诊断或训练处方')
    expect(w.find('[data-test="td-action-sleep-earlier"]').exists()).toBe(true)
    expect(w.find('[data-test="td-action-gentle-move"]').exists()).toBe(true)
  })

  it('点动作按钮 emit act 并标记选中态，按钮为可访问按钮', async () => {
    const w = mount(TodayDecisionPanel)
    await nextTick()
    const btn = w.get('[data-test="td-action-sleep-earlier"]')
    expect(btn.element.tagName).toBe('BUTTON')
    expect(btn.attributes('aria-pressed')).toBe('false')

    await btn.trigger('click')

    const emitted = w.emitted('act')!
    expect(emitted).toHaveLength(1)
    expect((emitted[0][0] as { id: string }).id).toBe('sleep-earlier')
    expect(emitted[0][1]).toBe('rest')
    expect(w.get('[data-test="td-action-sleep-earlier"]').classes()).toContain('is-picked')
    expect(w.get('[data-test="td-action-sleep-earlier"]').attributes('aria-pressed')).toBe('true')
  })

  it('刷新后从当日打卡恢复选中态', async () => {
    ACTION_LOG_STATE.checkedIds = ['gentle-move']
    const w = mount(TodayDecisionPanel)
    await nextTick()
    expect(w.get('[data-test="td-action-gentle-move"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-test="td-action-sleep-earlier"]').attributes('aria-pressed')).toBe('false')
  })
})
