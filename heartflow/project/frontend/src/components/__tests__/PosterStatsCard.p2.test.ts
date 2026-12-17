// ============================================================
// PosterStatsCard P2-1：统计摘要展开后内联为面板头部收起行，消除双卡叠占
// ============================================================
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

vi.mock('../../composables/useBreakpoint', () => ({
  useBreakpoint: () => ({ isPhone: ref(true), isTablet: ref(false), isDesktop: ref(false) }),
}))
vi.mock('../../engine/dashboard', () => ({
  getTodayCard: () => ({ focus: { totalMinutes: 42, streakDays: 3 } }),
  getWeekCard: () => ({ focus: { days: [] } }),
}))
vi.mock('../../resonance/bridges/timer', () => ({
  useTimer: () => ({ todayCompletedCount: 2 }),
}))

describe('PosterStatsCard 统计摘要渐进披露（P2-1）', () => {
  it('默认显示摘要条、面板隐藏；展开后摘要条让位给面板头部收起行', async () => {
    const { default: PosterStatsCard } = await import('../PosterStatsCard.vue')
    const w = mount(PosterStatsCard)
    expect(w.find('[data-test="poster-stats-peek"]').exists()).toBe(true)
    expect(w.find('.poster-stats').classes()).toContain('is-peek-hidden')
    expect(w.find('[data-test="poster-stats-head"]').exists()).toBe(false)

    await w.find('[data-test="poster-stats-peek"]').trigger('click')
    expect(w.find('[data-test="poster-stats-peek"]').exists()).toBe(false)
    expect(w.find('[data-test="poster-stats-head"]').exists()).toBe(true)
    expect(w.find('.poster-stats').classes()).toContain('is-expanded')
    expect(w.text()).toContain('开花：2')

    await w.find('[data-test="poster-stats-head"]').trigger('click')
    expect(w.find('[data-test="poster-stats-peek"]').exists()).toBe(true)
    expect(w.find('[data-test="poster-stats-head"]').exists()).toBe(false)
  })
})
