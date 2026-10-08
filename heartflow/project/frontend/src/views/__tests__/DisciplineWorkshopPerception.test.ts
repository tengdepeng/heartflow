// ============================================================
// INCR-563 · 意志力感知·呈现 视图测试（隔离文件，避免触碰自律工坊既有 WIP 测试）
// 呈现式中性面板：#82 习惯自动化 / #74 难度构成 / #83 仪式时段偏好（粗粒度代理）。
// 只呈现不评判；数据源走既有桥的 habits / rituals。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

// ---- 模拟 pinia ----
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => store,
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

// ---- 模拟 MeditationStudio ----
vi.mock('../../components/MeditationStudio.vue', () => ({
  default: { template: '<div data-test="meditation-studio" />' },
}))

// ---- 模拟 DailyRitualPanel ----
vi.mock('../../components/discipline/DailyRitualPanel.vue', () => ({
  default: { template: '<div data-test="daily-ritual-panel" />' },
}))

// ---- 模拟 useViewEntrance ----
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({
    entranceRef: ref(null),
    entranceClass: ref(''),
  }),
}))

// ---- 模拟 workshop-bridge 模块 ----
const mockHabits = ref<any[]>([])
const mockFailures = ref<any[]>([])
const mockGenerateSuggestions = vi.fn<() => Array<{ id: string; name: string; reason: string }>>(() => [])
const mockAdoptSuggestion = vi.fn()
const mockBundles = ref<any[]>([])
const mockCreateBundleFromPreset = vi.fn()
const mockCreateChallenge = vi.fn()
const mockStreaks = ref<any[]>([])
const mockRituals = ref<any[]>([])
const mockGetTopStreaks = vi.fn((_limit: number = 10) => mockStreaks.value)
const mockHabitsToCalendarLikes = vi.fn((habits: any[]) =>
  habits.map((h) => ({
    id: h.id,
    text: h.title,
    streak: h.streak ?? 0,
    streakPct: 0,
    ticks: [...(h.completedDates ?? [])].sort(),
  })),
)
vi.mock('../../modules/discipline/workshop-bridge', () => ({
  useDisciplineBridge: () => ({
    init: vi.fn(),
    getStats: () => ({ activeHabits: 5, unlockedBadges: 3, totalPoints: 1280 }),
    getHabitHealthScore: () => 85,
    getTodayHabits: () => [],
    getActiveChallenges: () => [],
    badges: ref([]),
    HABIT_TEMPLATES: [],
    CHALLENGE_TEMPLATES: [],
    streaks: mockStreaks,
    habits: mockHabits,
    getTopStreaks: mockGetTopStreaks,
    failures: mockFailures,
    suggestions: mockGenerateSuggestions(),
    generateSuggestions: mockGenerateSuggestions,
    adoptSuggestion: mockAdoptSuggestion,
    bundles: mockBundles,
    BUNDLE_PRESETS: [{ name: '晨间唤醒', habitIds: [], bonusMultiplier: 1.2 }],
    createBundleFromPreset: mockCreateBundleFromPreset,
    completeHabit: vi.fn(),
    clearHabitCheckin: vi.fn(),
    createHabitFromTemplate: vi.fn(),
    createChallengeFromTemplate: vi.fn(),
    createChallenge: mockCreateChallenge,
    rituals: mockRituals,
    RITUAL_TEMPLATES: [
      { title: '晨间启动仪式', triggerTime: 'morning' },
      { title: '午间充电', triggerTime: 'afternoon' },
      { title: '晚间放松仪式', triggerTime: 'evening' },
      { title: '周末回顾', triggerTime: 'anytime' },
      { title: '深度专注仪式', triggerTime: 'anytime' },
    ],
    createRitualFromTemplate: vi.fn(),
    completeRitual: vi.fn(),
    getHabitHealthAssessment: () => ({
      score: 85,
      grade: 'excellent',
      label: '自律大师',
      suggestions: [],
    }),
  }),
  getHabitTemplatesByCategory: () => [],
  getChallengeTemplatesByDifficulty: () => [],
  habitsToCalendarLikes: mockHabitsToCalendarLikes,
}))

// ---- 模拟 modules/tasks ----
const mockBoardTasks = ref<any[]>([])
vi.mock('../../modules/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../modules/tasks')>()
  return {
    ...actual,
    useTaskManager: () => ({ tasks: mockBoardTasks, load: vi.fn() }),
  }
})

async function getWrapper() {
  const { default: DisciplineWorkshop } = await import('../DisciplineWorkshop.vue')
  return mount(DisciplineWorkshop, {
    global: { stubs: { Teleport: true, Transition: true } },
  })
}

function daysAgoKey(n: number): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function mkHabit(id: string, difficulty: string, completedDates: string[], enabled = true) {
  return {
    id, title: id, description: '', icon: '✅', difficulty, frequency: 'daily',
    target: 1, streak: 0, bestStreak: 0, totalCompleted: completedDates.length,
    enabled, createdAt: '2026-01-01', completedDates, skippedDates: [], isNegative: false,
  }
}

function mkRitual(id: string, triggerTime: string, enabled = true) {
  return {
    id, title: id, description: '', icon: '🕯️', steps: [], estimatedDuration: 10,
    triggerTime, enabled, completionCount: 0,
  }
}

describe('INCR-563 意志力感知·呈现（视图挂载）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockHabits.value = []
    mockRituals.value = []
  })

  it('无习惯无仪式 → 渲染空态，不渲染中性卡', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.dw-perception').exists()).toBe(true)
    expect(wrapper.text()).toContain('意志力感知 · 呈现')
    expect(wrapper.text()).toContain('只呈现你已有的习惯与仪式数据')
    expect(wrapper.find('.perception-empty').exists()).toBe(true)
    expect(wrapper.text()).toContain('还没有可呈现的习惯或仪式数据')
    expect(wrapper.findAll('.perception-card').length).toBe(0)
  })

  it('有数据 → 渲染三张中性卡（#82/#74/#83），分别含 5/4/4 条分布', async () => {
    mockHabits.value = [
      mkHabit('a', 'hard', Array.from({ length: 30 }, (_, i) => daysAgoKey(i + 1))),
      mkHabit('b', 'easy', []),
      mkHabit('c', 'medium', []),
      mkHabit('d', 'extreme', []),
    ]
    mockRituals.value = [
      mkRitual('r1', 'morning'),
      mkRitual('r2', 'afternoon'),
      mkRitual('r3', 'evening'),
      mkRitual('r4', 'anytime'),
    ]
    const wrapper = await getWrapper()
    expect(wrapper.findAll('.perception-card').length).toBe(3)

    const text = wrapper.text()
    expect(text).toContain('习惯自动化')
    expect(text).toContain('难度构成')
    expect(text).toContain('仪式时段偏好')
    expect(text).toContain('已自动化（强 + 极强）')
    // #82：强度等级分布 5 条（弱/中/稳/强/极强）
    const autoCard = wrapper.findAll('.perception-card')[0]
    expect(autoCard.findAll('.pc-bar-row').length).toBe(5)
    // #74：难度构成 4 条（简单/中等/困难/极限）
    const costCard = wrapper.findAll('.perception-card')[1]
    expect(costCard.findAll('.pc-bar-row').length).toBe(4)
    // #83：时段偏好 4 条（清晨/午后/夜晚/不限）
    const phaseCard = wrapper.findAll('.perception-card')[2]
    expect(phaseCard.findAll('.pc-bar-row').length).toBe(4)
    expect(text).toContain('有明确时段偏好')
  })
})
