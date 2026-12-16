// ============================================================
// BodyGreenhouse 视图测试
// 身体温室：记录睡眠、运动、饮食，支持搜索和周趋势
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, computed } from 'vue'
import { invalidateCache } from '../../engine/storage/core'
import { storage } from '../../engine/storage'
import { removeKV } from '../../engine/storage/kv'

const { mockSetFourDiagnosisFocus } = vi.hoisted(() => ({
  mockSetFourDiagnosisFocus: vi.fn(),
}))
vi.mock('../../composables/useFourDiagnosis', () => ({
  setFourDiagnosisFocus: mockSetFourDiagnosisFocus,
}))

interface BodyLog { id: string; type: string; value: Record<string, any>; at: string }

const mockLogs: BodyLog[] = [
  { id: 'l1', type: 'sleep', value: { hours: 7 }, at: '2026-07-20T06:00:00.000Z' },
  { id: 'l2', type: 'exercise', value: { minutes: 30, type: '跑步' }, at: '2026-07-21T08:00:00.000Z' },
  { id: 'l3', type: 'meal', value: { note: '沙拉鸡胸肉' }, at: '2026-07-21T12:00:00.000Z' },
  { id: 'l4', type: 'sleep', value: { hours: 6.5 }, at: '2026-07-21T23:00:00.000Z' },
  { id: 'l5', type: 'meal', value: { note: '奶茶' }, at: '2026-07-22T15:00:00.000Z' },
]

function calcExerciseMinutes(logs: BodyLog[]): number {
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - now.getDay())
  weekStart.setHours(0, 0, 0, 0)
  return logs
    .filter(l => l.type === 'exercise' && new Date(l.at) >= weekStart)
    .reduce((sum, l) => sum + (l.value.minutes || 0), 0)
}

function calcSleepAvg(logs: BodyLog[]): number {
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - now.getDay())
  weekStart.setHours(0, 0, 0, 0)
  const sleepLogs = logs.filter(l => l.type === 'sleep' && new Date(l.at) >= weekStart)
  if (sleepLogs.length === 0) return 0
  return sleepLogs.reduce((sum, l) => sum + (l.value.hours || 0), 0) / sleepLogs.length
}

// ---- 模拟 health store (Pinia 自动解包 ref，返回普通值) ----
let mockBodyLogs: BodyLog[] = [...mockLogs]
const mockCycleData: { lastStart: string; lastDuration: number; history: { start: string; duration: number }[] } = { lastStart: '', lastDuration: 5, history: [] }
const mockAddBodyLog = vi.fn()
const mockLogCycle = vi.fn()
const mockAddSleepLog = vi.fn()
const mockSetSleepGoal = vi.fn()
const mockSetWaterGoal = vi.fn()
const mockAddSymptomLog = vi.fn()
let mockMedItems: any[] = []
let mockMedDoses: any[] = []
let mockSideEffects: any[] = []
const mockAddMedicationItem = vi.fn()
const mockRemoveMedicationItem = vi.fn()
const mockToggleMedicationItem = vi.fn()
const mockLogMedicationDose = vi.fn()
const mockAddSideEffectLog = vi.fn()
let mockRestingRecords: any[] = []
const mockLogRestingHr = vi.fn()
const mockRemoveRestingHr = vi.fn()
let mockFastingSessions: any[] = []
const mockStartFasting = vi.fn()
const mockEndFasting = vi.fn()
const mockUpdateFastingReflection = vi.fn()
const mockRemoveFastingSession = vi.fn()

vi.mock('../../stores/health', () => ({
  useHealthStore: () => ({
    bodyLogs: mockBodyLogs,
    cycleData: mockCycleData,
    addBodyLog: (...args: any[]) => mockAddBodyLog(...args),
    logCycle: (...args: any[]) => mockLogCycle(...args),
    addSleepLog: (...args: any[]) => mockAddSleepLog(...args),
    setSleepGoal: (...args: any[]) => mockSetSleepGoal(...args),
    addSymptomLog: (...args: any[]) => mockAddSymptomLog(...args),
    medicationItems: mockMedItems,
    medicationDoses: mockMedDoses,
    sideEffectLogs: mockSideEffects,
    addMedicationItem: (...args: any[]) => mockAddMedicationItem(...args),
    removeMedicationItem: (...args: any[]) => mockRemoveMedicationItem(...args),
    toggleMedicationItem: (...args: any[]) => mockToggleMedicationItem(...args),
    logMedicationDose: (...args: any[]) => mockLogMedicationDose(...args),
    addSideEffectLog: (...args: any[]) => mockAddSideEffectLog(...args),
    restingHrRecords: mockRestingRecords,
    logRestingHr: (...args: any[]) => mockLogRestingHr(...args),
    removeRestingHr: (...args: any[]) => mockRemoveRestingHr(...args),
    fastingSessions: mockFastingSessions,
    startFasting: (...args: any[]) => mockStartFasting(...args),
    endFasting: (...args: any[]) => mockEndFasting(...args),
    updateFastingReflection: (...args: any[]) => mockUpdateFastingReflection(...args),
    removeFastingSession: (...args: any[]) => mockRemoveFastingSession(...args),
    sleepGoalMinutes: 480,
    waterGoalMl: 0,
    setWaterGoal: (...args: any[]) => mockSetWaterGoal(...args),
    thisWeekExerciseMinutes: calcExerciseMinutes(mockBodyLogs),
    thisWeekSleepAvg: calcSleepAvg(mockBodyLogs),
    persistBodyLogs: vi.fn(),
    persistCycle: vi.fn(),
    $reset: () => {},
  }),
}))

// ---- 模拟 perception store ----
const mockPerceptionEnv = ref({
  hour: 12,
  timeOfDay: 'afternoon' as const,
  isDark: false,
  isOnline: true,
  batteryLevel: 0.85,
  isCharging: false,
  deviceIdleMs: 0,
  isUserIdle: false,
  isLowPower: false,
  activeApp: null,
  activeWindowTitle: null,
  isFocusing: false,
  ambientLight: 500,
  isScreenAwake: true,
  systemTheme: null,
  systemVolume: null,
  healthSummary: null,
  source: 'web' as const,
  lastUpdated: Date.now(),
})

vi.mock('../../stores/perception', () => ({
  usePerceptionStore: () => ({
    environment: mockPerceptionEnv,
    isDark: computed(() => mockPerceptionEnv.value.isDark),
    isLowPower: computed(() => mockPerceptionEnv.value.isLowPower),
    timeOfDay: computed(() => mockPerceptionEnv.value.timeOfDay),
    setEnvironment: vi.fn(),
    patchEnvironment: vi.fn(),
    $reset: () => {},
  }),
}))

// ---- 模拟 pinia ----
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => {
    const result: Record<string, any> = {}
    for (const key of Object.keys(store)) {
      if (key.startsWith('$')) continue
      result[key] = ref(store[key])
    }
    return result
  },
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

// ---- 模拟殿堂触角通知引擎（用药提醒不弹窗，仅落通知列表） ----
const { mockNotifyState } = vi.hoisted(() => ({ mockNotifyState: { quiet: false, sent: [] as any[][] } }))
vi.mock('../../modules/touchpoints/notification-engine', () => ({
  useNotificationEngine: () => ({
    isInQuietHours: () => mockNotifyState.quiet,
    send: (...args: any[]) => { mockNotifyState.sent.push(args) },
  }),
}))

async function getWrapper() {
  const { default: BodyGreenhouse } = await import('../BodyGreenhouse.vue')
  return mount(BodyGreenhouse, {
    global: {
      stubs: {
        ChronotypeAnalysisPanel: true,
        HealthGoalsPanel: true,
        HealthRemindersPanel: true,
        HealthReportPanel: { template: '<div class="hrp-stub" />' },
        'router-link': true,
      },
    },
  })
}

// ---- 可控的健康仪表盘（仅覆写 useHealthDashboard，保留 rings 等真实导出供 BodyRingsPanel） ----
const { mockDashboard, mockRouter } = vi.hoisted(() => ({
  mockDashboard: { value: { overallScore: 0, achievementRate: 0, greenhouseHealth: 0, streak: 0, activeGoals: [] as any[] } },
  mockRouter: { push: vi.fn(), replace: vi.fn() },
}))
vi.mock('../../modules/body', async () => {
  const actual = await vi.importActual<typeof import('../../modules/body')>('../../modules/body')
  return {
    ...actual,
    useHealthDashboard: () => ({ dashboard: mockDashboard }),
  }
})
vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
  useRoute: () => ({ path: '/body-greenhouse', query: {} }),
  RouterLink: { template: '<a><slot/></a>' },
}))

describe('BodyGreenhouse 视图', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockBodyLogs = [...mockLogs]
    mockCycleData.lastStart = ''
    mockCycleData.lastDuration = 5
    mockCycleData.history = []
    mockMedItems = []
    mockMedDoses = []
    mockSideEffects = []
    mockRestingRecords = []
    mockFastingSessions = []
    mockNotifyState.quiet = false
    mockNotifyState.sent = []
    // 默认设为健康状态（联动卡片隐藏）
    mockDashboard.value = { overallScore: 85, achievementRate: 1, greenhouseHealth: 80, streak: 5, activeGoals: [{}] }
    mockRouter.push.mockClear()
    mockSetFourDiagnosisFocus.mockClear()
    // E 批内嵌视图 KV：四诊测试点击会写入 body-wisdom，清理避免污染后续主视图断言
    removeKV('hf:body:active-view')
  })

  // ---- 渲染 ----

  it('渲染标题"身体温室"', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('身体温室')
  })

  it('提供「藏象阁·四诊」父房内链按钮', async () => {
    const wrapper = await getWrapper()
    const btn = wrapper.findAll('button').find(b => b.text() === '藏象阁·四诊')
    expect(btn).toBeTruthy()
    expect(btn!.attributes('type')).toBe('button')
    expect(btn!.classes()).toContain('bh-btn-primary')
  })

  it('点击先设四诊跳转意图，再内嵌切到藏象阁（E 批合并后语义）', async () => {
    mockSetFourDiagnosisFocus.mockClear()
    mockRouter.replace.mockClear()
    const wrapper = await getWrapper()
    const btn = wrapper.findAll('button').find(b => b.text() === '藏象阁·四诊')
    await btn!.trigger('click')
    expect(mockSetFourDiagnosisFocus).toHaveBeenCalledTimes(1)
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.objectContaining({ query: expect.objectContaining({ view: 'body-wisdom' }) }))
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(true)
  })

  it('渲染统计概览', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('总记录数')
    expect(wrapper.text()).toContain('本周运动')
    expect(wrapper.text()).toContain('平均睡眠')
    expect(wrapper.text()).toContain('饮食记录')
  })

  it('渲染植物卡片', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('睡眠树')
    expect(wrapper.text()).toContain('运动藤')
    expect(wrapper.text()).toContain('饮食园')
    expect(wrapper.text()).toContain('周期花')
  })

  it('有记录时显示近期记录', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('近期记录')
    expect(wrapper.text()).toContain('沙拉鸡胸肉')
  })

  it('无记录时显示空状态', async () => {
    mockBodyLogs = []
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('温室还是空的')
  })

  // ---- 搜索 ----

  it('存在搜索输入框', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.gh-search-input').exists()).toBe(true)
  })

  it('搜索过滤记录', async () => {
    const wrapper = await getWrapper()
    const input = wrapper.find('.gh-search-input')
    await input.setValue('沙拉')
    const recentLogs = wrapper.find('.recent-logs')
    expect(recentLogs.text()).toContain('沙拉鸡胸肉')
    expect(recentLogs.text()).not.toContain('跑步')
  })

  // ---- 类型筛选 ----

  it('存在类型筛选下拉框', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.gh-filter-select').exists()).toBe(true)
  })

  it('类型筛选"睡眠"只显示睡眠记录', async () => {
    const wrapper = await getWrapper()
    const select = wrapper.find('.gh-filter-select')
    await select.setValue('sleep')
    const recentLogs = wrapper.find('.recent-logs')
    expect(recentLogs.text()).toContain('睡眠')
    expect(recentLogs.text()).not.toContain('沙拉鸡胸肉')
  })

  // ---- 周趋势图 ----

  it('有记录时显示周趋势图', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('周趋势总览')
  })

  it('周趋势图包含图例', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('睡眠(h)')
    expect(wrapper.text()).toContain('运动(分)')
    expect(wrapper.text()).toContain('饮食(次)')
  })

  // ---- 身体↔情绪 互指（蓝图13:1106） ----
  it('身体疲惫（温室健康<60）时显示互指联动卡片', async () => {
    mockDashboard.value = { overallScore: 50, achievementRate: 0.5, greenhouseHealth: 40, streak: 3, activeGoals: [] }
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.body-emotion-link').exists()).toBe(true)
    expect(wrapper.text()).toContain('去情绪花房')
  })

  it('互指卡片点击导航到 /garden（非侵入、不评判）', async () => {
    mockDashboard.value = { overallScore: 50, achievementRate: 0.5, greenhouseHealth: 40, streak: 3, activeGoals: [] }
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await wrapper.find('.hf-btn').trigger('click')
    expect(mockRouter.push).toHaveBeenCalledWith('/garden')
  })

  it('身体状态健康时不显示互指卡片', async () => {
    mockDashboard.value = { overallScore: 88, achievementRate: 1, greenhouseHealth: 85, streak: 6, activeGoals: [{}] }
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.body-emotion-link').exists()).toBe(false)
  })

  // ---- 批量收口：作息时段/健康目标/健康提醒面板（INCR-175）----
  it('挂载作息时段分析面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.findComponent({ name: 'ChronotypeAnalysisPanel' }).exists()).toBe(true)
  })

  it('挂载健康目标管理面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.findComponent({ name: 'HealthGoalsPanel' }).exists()).toBe(true)
  })

  it('挂载健康提醒管理面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.findComponent({ name: 'HealthRemindersPanel' }).exists()).toBe(true)
  })

  it('挂载健康报告档案面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.hrp-stub').exists()).toBe(true)
  })

  // ---- 睡眠分期与债务（INCR-586）----
  it('挂载睡眠分期与债务面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.sleep-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain('睡眠分期与债务')
  })

  it('睡眠快速记录含分期入口，展开后出现四段与时段输入', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.sleep-stage-form').exists()).toBe(false)
    const toggle = wrapper.findAll('.hf-btn.hf-btn--ghost').find(b => b.text().includes('分期'))!
    await toggle.trigger('click')
    const form = wrapper.find('.sleep-stage-form')
    expect(form.exists()).toBe(true)
    expect(form.findAll('input[type="number"]').length).toBe(4)
    expect(form.findAll('input[type="time"]').length).toBe(2)
  })

  it('记录带分期的睡眠时透传 stages 与入睡/起床时点', async () => {
    const wrapper = await getWrapper()
    await wrapper.findAll('.hf-btn.hf-btn--ghost').find(b => b.text().includes('分期'))!.trigger('click')
    const form = wrapper.find('.sleep-stage-form')
    const numInputs = form.findAll('input[type="number"]')
    await numInputs[0].setValue(300) // 浅睡
    await numInputs[1].setValue(100) // 深睡
    await numInputs[2].setValue(80)  // REM
    const timeInputs = form.findAll('input[type="time"]')
    await timeInputs[0].setValue('23:00')
    await timeInputs[1].setValue('07:00')
    // 点击睡眠行「记录」按钮
    await wrapper.findAll('.log-row')[0].find('.hf-btn').trigger('click')
    expect(mockAddSleepLog).toHaveBeenCalledTimes(1)
    const payload = mockAddSleepLog.mock.calls[0][0]
    expect(payload.stages).toEqual({ light: 300, deep: 100, rem: 80, awake: 0 })
    expect(payload.bedtime).toBe('23:00')
    expect(payload.wakeTime).toBe('07:00')
  })

  it('分期面板目标睡眠变更回调 setSleepGoal', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'SleepStagesPanel' })
    panel.vm.$emit('update:goalMinutes', 420)
    await wrapper.vm.$nextTick()
    expect(mockSetSleepGoal).toHaveBeenCalledWith(420)
  })

  // ---- 补水追踪（INCR-590）----
  it('挂载补水追踪面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.hydration-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain('补水追踪')
  })

  it('快速记录区含饮水行与一键档', async () => {
    const wrapper = await getWrapper()
    const waterRow = wrapper.find('.water-row')
    expect(waterRow.exists()).toBe(true)
    expect(waterRow.text()).toContain('饮水')
    // 记录按钮 + 200/300/500 三档
    expect(waterRow.findAll('.hf-btn').length).toBe(4)
  })

  it('一键补水写入 water 指标（复用 greenhouse 指标链路）', async () => {
    const wrapper = await getWrapper()
    const { useBodyGreenhouse } = await import('../../modules/body')
    const gh = useBodyGreenhouse()
    const before = gh.metrics.value.length
    const btns = wrapper.find('.water-row').findAll('.hf-btn')
    await btns[1].trigger('click') // +200
    const added = gh.metrics.value.slice(before)
    expect(added.length).toBe(1)
    expect(added[0].type).toBe('water')
    expect(added[0].value).toBe(200)
  })

  it('补水面板目标变更回调 setWaterGoal', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'HydrationPanel' })
    panel.vm.$emit('update:goalOverrideMl', 2400)
    await wrapper.vm.$nextTick()
    expect(mockSetWaterGoal).toHaveBeenCalledWith(2400)
  })

  // ---- 禁食追踪（INCR-589）----
  it('挂载禁食追踪面板', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.fast-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain('禁食追踪')
    expect(wrapper.text()).toContain('不会弹窗或推送提醒')
  })

  it('开始禁食回调 startFasting（默认 16:8）', async () => {
    const wrapper = await getWrapper()
    await wrapper.find('.fast-start-btn').trigger('click')
    expect(mockStartFasting).toHaveBeenCalledWith({ presetKey: '16:8', plannedHours: 16 })
  })

  // ---- 周期预测（INCR-593）----
  it('无周期记录时不渲染预测区', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.cycle-predict-section').exists()).toBe(false)
  })

  it('有周期历史时渲染预测区、阶段标签与免责声明', async () => {
    mockCycleData.history = [
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-02', duration: 5 },
      { start: '2026-03-30', duration: 5 },
    ]
    mockCycleData.lastStart = '2026-03-30'
    const wrapper = await getWrapper()
    const section = wrapper.find('.cycle-predict-section')
    expect(section.exists()).toBe(true)
    expect(section.text()).toContain('周期预测')
    expect(section.text()).toContain('非医疗建议')
    expect(section.find('.cycle-phase-tag').exists()).toBe(true)
    expect(section.text()).toContain('下次经期（预测）')
    expect(section.text()).toContain('易孕窗口（参考）')
  })

  it('预测区展示周期阶段与参考周期长度', async () => {
    mockCycleData.history = [
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-02', duration: 5 },
      { start: '2026-03-30', duration: 5 },
    ]
    mockCycleData.lastStart = '2026-03-30'
    const wrapper = await getWrapper()
    const section = wrapper.find('.cycle-predict-section')
    expect(section.text()).toContain('参考周期 28 天')
    expect(section.find('.cycle-predict-item').exists()).toBe(true)
  })

  // ---- 症状追踪（INCR-592）----
  it('挂载症状追踪面板并含免责声明', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.find('.symptom-panel')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('症状追踪')
    expect(panel.text()).toContain('不构成任何诊断或医疗建议')
  })

  it('多选症状共用同一严重度逐条落库', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'SymptomPanel' })
    panel.vm.$emit('add', { names: ['头痛', '疲劳'], severity: 2 })
    await wrapper.vm.$nextTick()
    expect(mockAddSymptomLog).toHaveBeenCalledTimes(2)
    expect(mockAddSymptomLog).toHaveBeenNthCalledWith(1, { name: '头痛', severity: 2 })
    expect(mockAddSymptomLog).toHaveBeenNthCalledWith(2, { name: '疲劳', severity: 2 })
  })

  it('类型筛选下拉含症状选项', async () => {
    const wrapper = await getWrapper()
    const options = wrapper.findAll('.gh-filter-select option').map(o => o.attributes('value'))
    expect(options).toContain('symptom')
  })

  it('症状记录渲染到近期记录列表', async () => {
    mockBodyLogs = [
      ...mockLogs,
      { id: 'l6', type: 'symptom', value: { name: '头痛', severity: 2 }, at: '2026-07-22T16:00:00.000Z' },
    ]
    const wrapper = await getWrapper()
    const recent = wrapper.find('.recent-logs')
    expect(recent.text()).toContain('症状 头痛')
  })

  // ---- 用药与补剂（INCR-591）----
  const medItem = {
    id: 'med_阿司匹林',
    name: '阿司匹林',
    kind: 'medication',
    frequency: 'daily',
    times: ['08:00'],
    enabled: true,
    startDate: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
  }

  it('挂载用药与补剂面板并含免责声明', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.find('.medication-panel')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('用药与补剂')
    expect(panel.text()).toContain('不构成任何用药建议')
  })

  it('面板新增条目回调 store.addMedicationItem', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'MedicationPanel' })
    panel.vm.$emit('add-item', { name: '维生素D', kind: 'supplement', frequency: 'daily', times: [] })
    await wrapper.vm.$nextTick()
    expect(mockAddMedicationItem).toHaveBeenCalledWith({
      name: '维生素D',
      kind: 'supplement',
      frequency: 'daily',
      times: [],
    })
  })

  it('今日时点标记已服回调 logMedicationDose', async () => {
    mockMedItems = [medItem]
    const wrapper = await getWrapper()
    await wrapper.find('.mp-slot-btn').trigger('click')
    expect(mockLogMedicationDose).toHaveBeenCalledWith({
      itemId: 'med_阿司匹林',
      slot: '08:00',
      skipped: false,
    })
  })

  it('副作用记录逐条落库 addSideEffectLog', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'MedicationPanel' })
    panel.vm.$emit('add-side-effect', { names: ['恶心', '头晕'], severity: 2 })
    await wrapper.vm.$nextTick()
    expect(mockAddSideEffectLog).toHaveBeenCalledTimes(2)
    expect(mockAddSideEffectLog).toHaveBeenNthCalledWith(1, { name: '恶心', severity: 2, itemId: undefined })
    expect(mockAddSideEffectLog).toHaveBeenNthCalledWith(2, { name: '头晕', severity: 2, itemId: undefined })
  })

  it('同步提醒经殿堂触角发送（不弹窗）', async () => {
    mockMedItems = [medItem]
    const wrapper = await getWrapper()
    await wrapper.find('.mp-sync').trigger('click')
    expect(mockNotifyState.sent.length).toBe(1)
    const [type, title, , options] = mockNotifyState.sent[0]
    expect(type).toBe('reminder')
    expect(title).toBe('用药提醒')
    expect(options.metadata).toEqual({ itemId: 'med_阿司匹林', slot: '08:00' })
  })

  it('静默时段不发送用药提醒', async () => {
    mockMedItems = [medItem]
    mockNotifyState.quiet = true
    const wrapper = await getWrapper()
    await wrapper.find('.mp-sync').trigger('click')
    expect(mockNotifyState.sent.length).toBe(0)
  })

  // ---- 恢复分（INCR-587） ----

  it('挂载恢复分面板并含非医疗声明', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.find('.recovery-panel')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('恢复分')
    expect(panel.text()).toContain('非医疗')
    expect(panel.text()).toContain('不构成任何医疗建议或诊断')
  })

  it('恢复打卡回调 store.logRestingHr', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.findComponent({ name: 'RecoveryPanel' })
    panel.vm.$emit('log-resting-hr', { bpm: 62, hrv: 55 })
    await wrapper.vm.$nextTick()
    expect(mockLogRestingHr).toHaveBeenCalledWith({ bpm: 62, hrv: 55 })
  })

  it('恢复记录删除回调 store.removeRestingHr', async () => {
    mockRestingRecords = [
      { id: 'r1', bpm: 60, date: '2026-03-09', at: '2026-03-09T07:00:00.000Z' },
    ]
    const wrapper = await getWrapper()
    await wrapper.find('.rp-record-remove').trigger('click')
    expect(mockRemoveRestingHr).toHaveBeenCalledWith('r1')
  })

  // ---- 个人基线（INCR-594） ----

  it('挂载个人基线面板并含非医疗声明', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.find('.baseline-panel')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('个人基线')
    expect(panel.text()).toContain('非医疗')
    expect(panel.text()).toContain('不构成任何医疗建议或诊断')
  })

  // ---- 跨域因素关联（INCR-595） ----

  it('挂载因素关联面板并含非因果声明', async () => {
    const wrapper = await getWrapper()
    const panel = wrapper.find('.bf-panel')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('因素关联')
    expect(panel.text()).toContain('同期差异 · 非因果')
    expect(panel.text()).toContain('不表示因果')
  })
})

// ============================================================
// WellnessPlanPanel 体质调理方案 · 孤儿组件集成（INCR-257）
// 消费 useWellnessPlan（纯内存引擎）+ setup 顶层读体质画像（hf:body_wisdom_constitution）。
// ============================================================
describe('WellnessPlanPanel 体质调理方案集成', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockBodyLogs = [...mockLogs]
    mockDashboard.value = { overallScore: 85, achievementRate: 1, greenhouseHealth: 80, streak: 5, activeGoals: [{}] }
    // 真实 storage 走 localStorage，清空并失效缓存保证隔离
    localStorage.clear()
    invalidateCache()
  })

  it('渲染体质调理方案面板骨架', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('体质调理方案')
    expect(text).toContain('依体质选一方养法')
    expect(wrapper.findAll('.wp-chip').length).toBe(9)
  })

  it('默认按平和质生成方案，渲染六大建议卡片', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('饮食建议')
    expect(text).toContain('运动建议')
    expect(text).toContain('作息建议')
    expect(text).toContain('穴位按摩')
    expect(text).toContain('推荐茶饮')
    expect(text).toContain('四季调整')
    expect(text).toContain('保持均衡饮食')
    expect(text).toContain('足三里')
    expect(text).toContain('绿茶')
  })

  it('点击气虚质 chip 切换为对应调理方案', async () => {
    const wrapper = await getWrapper()
    const qiChip = wrapper.findAll('.wp-chip').find(c => c.text().includes('气虚质'))
    expect(qiChip).toBeTruthy()
    await qiChip!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(qiChip!.classes()).toContain('wp-chip-on')
    expect(wrapper.text()).toContain('多食补气食物')
    expect(wrapper.text()).toContain('黄芪茶')
  })

  it('存储已有体质画像时显示预选提示并默认选中', async () => {
    storage.setKV('hf:body_wisdom_constitution', {
      type: 'qi-deficiency',
      label: '气虚质',
      scores: {},
      characteristics: [],
      recommendations: [],
      analyzedAt: new Date().toISOString(),
    })
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已根据你的体质画像，为你预选「气虚质」')
    expect(wrapper.findAll('.wp-chip').find(c => c.classes().includes('wp-chip-on'))!.text()).toContain('气虚质')
  })

  it('体质画像为阴虛质时默认生成滋阴方案', async () => {
    storage.setKV('hf:body_wisdom_constitution', {
      type: 'yin-deficiency',
      label: '阴虚质',
      scores: {},
      characteristics: [],
      recommendations: [],
      analyzedAt: new Date().toISOString(),
    })
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已根据你的体质画像，为你预选「阴虚质」')
    expect(wrapper.text()).toContain('多食滋阴食物')
    expect(wrapper.text()).toContain('枸杞菊花茶')
  })
})