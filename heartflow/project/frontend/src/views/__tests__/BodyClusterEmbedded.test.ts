// E 批身体簇：身体温室内嵌三视图（藏象/动律/蜕变），query 直达 / KV 持久化 / embedded 下传
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref, computed } from 'vue'

// 覆写 defineAsyncComponent 为同步 stub：避免 async loader 在测试环境销毁后
// 仍尝试加载真实子视图依赖（modules/movement/rhythm.ts）→ unhandled rejection。
// 本测试只验 hub/query/KV，不依赖子页真实内容。
vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  defineAsyncComponent: () => ({ template: '<div class="async-child-stub"></div>', props: ['embedded'] }),
}))

const h = vi.hoisted(() => ({ path: '/body', query: {} as Record<string, string>, replaced: [] as any[], kv: {} as Record<string, any> }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: (to: any) => { h.replaced.push(to); h.query = to.query } }),
  useRoute: () => ({ query: h.query, path: h.path ?? '/body' }),
  RouterLink: { template: '<a><slot/></a>' },
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div class="stub-layout"><slot name="actions" /><slot name="meta" /><slot /></div>' },
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceClass: {}, entranceRef: ref(null) }),
}))
vi.mock('../../engine/storage/kv', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  getKV: (k: string, d: any) => h.kv[k] ?? d,
  setKV: (k: string, v: any) => { h.kv[k] = v },
}))
vi.mock('../../composables/useFourDiagnosis', () => ({ setFourDiagnosisFocus: vi.fn() }))

// ---- Pinia / stores（移植 BodyGreenhouse.test.ts 既有 mock） ----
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
const emptyStore = {
  bodyLogs: [], cycleData: { lastStart: '', lastDuration: 5, history: [] },
  bodyNotes: [], senseNotes: [], sutraNotes: [], meridianLogs: [], wisdomLogs: [], readingLogs: [], guardHeartRateLogs: [],
  thisWeekExerciseMinutes: 0, thisWeekSleepAvg: 0, sleepGoalMinutes: 480, waterGoalMl: 0,
  medicationItems: [], medicationDoses: [], sideEffectLogs: [], restingHrRecords: [], fastingSessions: [], activeFastingSession: null,
  addBodyLog: vi.fn(), persistBodyLogs: vi.fn(), logCycle: vi.fn(), addSleepLog: vi.fn(), setSleepGoal: vi.fn(), setWaterGoal: vi.fn(),
  addSymptomLog: vi.fn(), addMedicationItem: vi.fn(), removeMedicationItem: vi.fn(), toggleMedicationItem: vi.fn(),
  logMedicationDose: vi.fn(), addSideEffectLog: vi.fn(), logRestingHr: vi.fn(), removeRestingHr: vi.fn(),
  startFasting: vi.fn(), endFasting: vi.fn(), updateFastingReflection: vi.fn(), removeFastingSession: vi.fn(),
  $reset: () => {},
}
vi.mock('../../stores/health', () => ({ useHealthStore: () => emptyStore }))
vi.mock('../../stores/perception', () => {
  const env = ref({ hour: 12, timeOfDay: 'afternoon', isDark: false, isLowPower: false, healthSummary: null })
  return {
    usePerceptionStore: () => ({
      environment: env,
      isDark: computed(() => env.value.isDark),
      isLowPower: computed(() => env.value.isLowPower),
      timeOfDay: computed(() => env.value.timeOfDay),
      setEnvironment: vi.fn(), patchEnvironment: vi.fn(), $reset: () => {},
    }),
  }
})
vi.mock('../../modules/touchpoints/notification-engine', () => ({
  useNotificationEngine: () => ({ isInQuietHours: () => false, send: vi.fn() }),
}))
vi.mock('../../modules/body', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useHealthDashboard: () => ({ dashboard: ref({ overallScore: 0, achievementRate: 0, greenhouseHealth: 0, streak: 0, activeGoals: [] }) }),
}))

// 内嵌子页纯 stub：隔离各子视图自身的重依赖
for (const name of ['BodyWisdom', 'MovementRoom', 'TransformGallery']) {
  vi.mock(`../${name}.vue`, () => ({ default: { template: `<div class="embedded-child">${name}</div>`, props: ['embedded'] } }))
}

async function mountView() {
  const mod = await import('../BodyGreenhouse.vue')
  const wrapper = mount(mod.default, { global: { stubs: { Teleport: true, Transition: false, 'router-link': true } } })
  await flushPromises()
  return wrapper
}
function reset(query: Record<string, string> = {}) {
  h.path = '/body'; h.query = { ...query }; h.kv = {}; h.replaced.length = 0
}

describe('BodyGreenhouse 身体温室 · 三视图内嵌（E 批）', () => {
  it('hub-nav 三入口齐全，默认回到身体温室主视图', async () => {
    reset()
    const wrapper = await mountView()
    const labels = wrapper.findAll('.bh-hub-btn').map((b) => b.text())
    expect(labels.some((l) => l.includes('藏象阁'))).toBe(true)
    expect(labels.some((l) => l.includes('动律之间'))).toBe(true)
    expect(labels.some((l) => l.includes('蜕变回廊'))).toBe(true)
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })

  it('query.view=movement 直达内嵌视图（旧路由 redirect 落点）', async () => {
    reset({ view: 'movement' })
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(true)
    expect(wrapper.find('.bh-embedded-title').text()).toBe('动律之间')
  })

  it('点击入口同步 query + KV，返回按钮清空', async () => {
    reset()
    const wrapper = await mountView()
    const btn = wrapper.findAll('.bh-hub-btn').find((b) => b.text().includes('藏象阁'))!
    await btn.trigger('click'); await flushPromises()
    expect(h.query.view).toBe('body-wisdom')
    expect(h.kv['hf:body:active-view']).toBe('body-wisdom')
    expect(h.replaced.length).toBe(1)
    await wrapper.find('[data-test="embedded-back"]').trigger('click'); await flushPromises()
    expect(h.query.view).toBeUndefined()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })
})
