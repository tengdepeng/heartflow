// ============================================================
// 今日决策台组件测试
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TodayDashboard from '../TodayDashboard.vue'
import { clearAll } from '../../engine/storage/core'
import { storage } from '../../engine/storage'
import { BODY_STORAGE_KEYS } from '../../modules/body/types'

const NOW = '2026-03-15T02:00:00.000Z'
const DEFAULTS = vi.hoisted(() => ({
  decision: {
    date: '2026-03-15',
    verdict: 'steady',
    headline: '按平常节奏就好',
    summary: '恢复分处于平稳区间。',
    score: 72,
    drivers: [],
    actions: [{ id: 'keep-routine', label: '按平常节奏来', detail: '', kind: 'observe' }],
    confidence: 'high',
    missingData: [],
    disclaimer: '仅作自身对照。',
  },
}))

vi.mock('../../modules/body/today-decision', () => ({
  decideFromTimeline: () => DEFAULTS.decision,
  assembleTodayDecision: () => ({
    decision: DEFAULTS.decision,
    recovery: { score: 72, level: 'steady' },
    sleepDebt: { hasData: true, avgMinutes: 432, goalMinutes: 480, debtMinutes: 0 },
    loadStatus: { key: 'steady', label: '负荷平稳', ratio: 1.05 },
  }),
}))

beforeEach(() => { clearAll() })

describe('TodayDashboard', () => {
  it('挂载后渲染三转盘、结论与两个复用入口', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW))
    const w = mount(TodayDashboard)
    await nextTick()

    expect(w.find('[data-test="today-dashboard"]').exists()).toBe(true)
    expect(w.get('[data-test="tdb-headline"]').text()).toBe('按平常节奏就好')
    expect(w.findAll('.tdb-dial')).toHaveLength(3)
    expect(w.find('[data-test="tdb-review-link"]').exists()).toBe(true)
    expect(w.find('[data-test="tdb-retro-link"]').exists()).toBe(true)
    vi.useRealTimers()
  })

  it('点击动作写入本地打卡，按钮进入选中态', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW))
    storage.setKV(BODY_STORAGE_KEYS.metrics, [])
    const w = mount(TodayDashboard)
    await nextTick()

    const btn = w.get('[data-test="tdb-action-keep-routine"]')
    expect(btn.attributes('aria-pressed')).toBe('false')
    await btn.trigger('click')

    expect(w.get('[data-test="tdb-action-keep-routine"]').attributes('aria-pressed')).toBe('true')
    const logs = storage.getKV('hf:body:action_logs', []) as Array<{ actionId: string }>
    expect(logs).toHaveLength(1)
    expect(logs[0].actionId).toBe('keep-routine')
    vi.useRealTimers()
  })
})
