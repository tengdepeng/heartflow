// ============================================================
// 留光阁手机端分区折叠 + 统计摘要点击展开（2026-12-16）
// 口径：手机端分组头可见、默认只开目标总览、点击切换；桌面端恒开无 header。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'

let phoneMode = true
vi.mock('../../composables/useBreakpoint', () => ({
  useBreakpoint: () => ({
    isPhone: ref(phoneMode),
    isTablet: ref(false),
    isDesktop: ref(!phoneMode),
  }),
}))

const mockNavigateToRoom = vi.hoisted(() => vi.fn())
vi.mock('../../composables/useRoomNavigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../composables/useRoomNavigation')>()
  return { ...actual, navigateToRoom: mockNavigateToRoom }
})

vi.mock('../../engine/storage', () => ({
  trackStorage: () => {},
  storage: {
    getGoals: () => [],
    setGoals: () => {},
    getKV: (_k: string, d: any) => d,
    setKV: () => {},
  },
}))

const thin = (name: string) => ({ default: { name, template: `<section data-test="${name}" />` } })
vi.mock('../../components/LightVeinPanel.vue', () => thin('light-vein-panel'))
vi.mock('../../components/LightMilestoneTrail.vue', () => thin('light-milestone-trail'))
vi.mock('../../components/LightPracticePanel.vue', () => thin('light-practice-panel'))
vi.mock('../../components/MeditationTimerPanel.vue', () => thin('meditation-timer'))
vi.mock('../../components/MeditationAudioPanel.vue', () => thin('meditation-audio'))
vi.mock('../../components/MeditationCheckinPanel.vue', () => thin('meditation-checkin'))
vi.mock('../../components/LightStreakPanel.vue', () => thin('light-streak'))
vi.mock('../../components/LightGardenPanel.vue', () => thin('light-garden'))
vi.mock('../../components/BodySyncPanel.vue', () => thin('body-sync'))
vi.mock('../../components/GoalDeadlinePanel.vue', () => thin('goal-deadline'))
vi.mock('../../components/InsightPanel.vue', () => thin('insight-panel'))
vi.mock('../../components/GoalGrowthArchivePanel.vue', () => thin('goal-growth-archive'))
vi.mock('../../components/SpecialPlanArchivePanel.vue', () => thin('special-plan-archive'))
vi.mock('../../components/OldDreamPanel.vue', () => thin('old-dream'))

async function mountView() {
  const { default: LightPavilion } = await import('../LightPavilion.vue')
  return mount(LightPavilion, {
    global: {
      plugins: [createPinia()],
      stubs: { Teleport: true, Transition: true, RouterLink: { template: '<a><slot/></a>' }, RouterView: { template: '<div/>' } },
    },
  })
}

describe('留光阁手机端分区折叠', () => {
  beforeEach(() => { phoneMode = true })

  it('手机端渲染三个分组头，默认只开「目标总览」', async () => {
    const w = await mountView()
    expect(w.find('[data-test="lp-group-overview"]').exists()).toBe(true)
    expect(w.find('[data-test="lp-group-meditation"]').exists()).toBe(true)
    expect(w.find('[data-test="lp-group-insight"]').exists()).toBe(true)
    const hidden = (test: string) => (w.find(`[data-test="${test}"]`).attributes('style') || '').includes('display: none')
    // 目标总览默认开；冥想/洞察默认收起（v-show 落内联 display:none）
    expect(hidden('lp-group-body-overview')).toBe(false)
    expect(hidden('lp-group-body-meditation')).toBe(true)
    expect(hidden('lp-group-body-insight')).toBe(true)
  })

  it('点击「冥想实践」展开其面板，再点收起', async () => {
    const w = await mountView()
    const head = w.find('[data-test="lp-group-meditation"]')
    const body = w.find('[data-test="lp-group-body-meditation"]')
    expect((body.attributes('style') || '').includes('display: none')).toBe(true)
    await head.trigger('click')
    expect((body.attributes('style') || '').includes('display: none')).toBe(false)
    await head.trigger('click')
    expect((body.attributes('style') || '').includes('display: none')).toBe(true)
  })

  it('统计摘要默认隐藏四格，点击后展开 2×2', async () => {
    const w = await mountView()
    const peek = w.find('[data-test="lp-stats-peek"]')
    const overview = w.find('[data-test="lp-stats-overview"]')
    expect(peek.exists()).toBe(true)
    expect(overview.classes()).toContain('is-peek-hidden')
    await peek.trigger('click')
    expect(overview.classes()).not.toContain('is-peek-hidden')
  })

  it('P2-1：展开后摘要条隐藏、收起行内联进面板头部，不再双卡叠占', async () => {
    const w = await mountView()
    expect(w.find('[data-test="lp-stats-peek"]').exists()).toBe(true)
    expect(w.find('[data-test="lp-stats-head"]').exists()).toBe(false)
    await w.find('[data-test="lp-stats-peek"]').trigger('click')
    // 摘要条让位给面板头部收起行：同一容器只显示一张卡
    expect(w.find('[data-test="lp-stats-peek"]').exists()).toBe(false)
    expect(w.find('[data-test="lp-stats-head"]').exists()).toBe(true)
    expect(w.find('[data-test="lp-stats-overview"]').classes()).toContain('is-expanded')
    await w.find('[data-test="lp-stats-head"]').trigger('click')
    expect(w.find('[data-test="lp-stats-peek"]').exists()).toBe(true)
    expect(w.find('[data-test="lp-stats-head"]').exists()).toBe(false)
  })

  it('P2-2：冥想组后 5 个面板默认收起，点击「展开其余」才显示', async () => {
    const w = await mountView()
    const more = w.find('[data-test="lp-meditation-more"]')
    const rest = w.find('[data-test="lp-meditation-rest"]')
    expect(more.exists()).toBe(true)
    expect((rest.attributes('style') || '').includes('display: none')).toBe(true)
    await w.find('[data-test="lp-group-meditation"]').trigger('click') // 打开冥想组
    await more.trigger('click')
    expect((rest.attributes('style') || '').includes('display: none')).toBe(false)
    await more.trigger('click')
    expect((rest.attributes('style') || '').includes('display: none')).toBe(true)
  })

  it('桌面端无分组头，所有分组恒开', async () => {
    phoneMode = false
    const w = await mountView()
    expect(w.find('[data-test="lp-group-overview"]').exists()).toBe(false)
    expect(w.find('[data-test="lp-stats-peek"]').exists()).toBe(false)
    const hidden = (test: string) => (w.find(`[data-test="${test}"]`).attributes('style') || '').includes('display: none')
    expect(hidden('lp-group-body-overview')).toBe(false)
    expect(hidden('lp-group-body-meditation')).toBe(false)
    expect(hidden('lp-group-body-insight')).toBe(false)
  })
})
