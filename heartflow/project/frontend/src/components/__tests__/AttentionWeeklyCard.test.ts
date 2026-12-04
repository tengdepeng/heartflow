// ============================================================
// 数字健康周报卡片组件测试（长图渲染 mock，只验交互链路）
// ============================================================

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const { renderMock } = vi.hoisted(() => ({
  renderMock: vi.fn((..._args: unknown[]) => 'data:image/png;base64,AAAA'),
}))

vi.mock('../../modules/attention/attention-share-card', () => ({
  renderAttentionWeeklyCard: renderMock,
  weeklyCardBytes: () => new Uint8Array([1, 2, 3]),
}))

import AttentionWeeklyCard from '../AttentionWeeklyCard.vue'
import type { AttentionWeeklyReport, AttentionTrend } from '../../modules/attention/attention-model'

const trend: AttentionTrend = {
  points: Array.from({ length: 7 }, (_, i) => ({
    dateStr: `2026-11-${String(27 + i).padStart(2, '0')}`,
    focusMinutes: i * 10, score: 60, wellbeingIndex: 70, hasSample: true,
  })),
  totalFocusMinutes: 210, avgFocusMinutes: 30, weekOverWeek: 10, hasData: true,
}

function report(hasData: boolean): AttentionWeeklyReport {
  return {
    totalFocusMinutes: hasData ? 210 : 0,
    avgFocusMinutes: hasData ? 30 : 0,
    weekOverWeek: hasData ? 10 : null,
    bestDay: hasData ? { dateStr: '2026-12-03', focusMinutes: 60 } : null,
    focusStreakDays: hasData ? 3 : 0,
    lateNightDays: 0,
    averageScore: hasData ? 60 : 0,
    highlights: hasData ? ['近 7 日累计专注 210 分钟。'] : ['开启本地感知后，可查看每周数字节奏。'],
    hasData,
  }
}

describe('AttentionWeeklyCard', () => {
  it('无样本时按钮禁用并给出开启引导', () => {
    const w = mount(AttentionWeeklyCard, { props: { report: report(false), trend } })
    expect(w.find('.awc-btn').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('开启感知并积累样本后可生成')
  })

  it('把常用入口排行透传给长图渲染', async () => {
    renderMock.mockClear()
    const ranking = {
      rows: [{ id: 'home', name: '归处', route: '/home', count: 9, percent: 90 }],
      total: 10, hasData: true,
    }
    const w = mount(AttentionWeeklyCard, {
      props: { report: report(true), trend, ranking },
      attachTo: document.body,
    })
    await w.find('.awc-btn').trigger('click')
    await w.vm.$nextTick()
    expect(renderMock.mock.calls[0][3]).toEqual(ranking)
    const close = document.body.querySelector('.awc-close') as HTMLButtonElement | null
    close?.click()
    w.unmount()
  })

  it('点击生成后弹出预览层，图片可用且可关闭', async () => {
    const w = mount(AttentionWeeklyCard, {
      props: { report: report(true), trend },
      attachTo: document.body,
    })
    await w.find('.awc-btn').trigger('click')
    await w.vm.$nextTick()
    // Teleport 内容在 document.body，不在组件根节点里
    const img = document.body.querySelector('.awc-overlay img') as HTMLImageElement | null
    expect(!!img).toBe(true)
    expect(img?.getAttribute('src') || '').toContain('data:image/png')
    const close = document.body.querySelector('.awc-close') as HTMLButtonElement | null
    close?.click()
    await w.vm.$nextTick()
    expect(!!document.body.querySelector('.awc-overlay')).toBe(false)
    w.unmount()
  })
})
