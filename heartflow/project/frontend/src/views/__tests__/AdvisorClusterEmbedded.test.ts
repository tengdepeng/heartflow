// F 批幕僚簇：幕僚大厅内嵌好感/荣休录两视图，query 直达 / KV 持久化 / embedded 下传
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref, computed, reactive } from 'vue'

// 覆写 defineAsyncComponent 为同步 stub：避免 async loader 在环境销毁后加载真实子页依赖。
vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  defineAsyncComponent: () => ({ template: '<div class="async-child-stub"></div>', props: ['embedded'] }),
}))

const h = vi.hoisted(() => ({ path: '/advisors', query: {} as Record<string, string>, replaced: [] as any[], kv: {} as Record<string, any> }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: (to: any) => { h.replaced.push(to); h.query = to.query } }),
  useRoute: () => ({ query: h.query, path: h.path ?? '/advisors' }),
  RouterLink: { template: '<a><slot/></a>' },
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div class="stub-layout"><slot name="actions" /><slot name="meta" /><slot name="breadcrumb" /><slot /></div>' },
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceClass: {}, entranceRef: ref(null) }),
}))
vi.mock('../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))
vi.mock('../../engine/storage/kv', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  getKV: (k: string, d: any) => h.kv[k] ?? d,
  setKV: (k: string, v: any) => { h.kv[k] = v },
}))

// 内嵌子页 + 主视图重组件纯 stub
vi.mock('../AdvisorAffinity.vue', () => ({ default: { template: '<div class="embedded-child">AdvisorAffinity</div>', props: ['embedded'] } }))
vi.mock('../AdvisorArchive.vue', () => ({ default: { template: '<div class="embedded-child">AdvisorArchive</div>', props: ['embedded'] } }))
vi.mock('../../components/AdvisorScheduler.vue', () => ({ default: { template: '<div class="stub-AdvisorScheduler"></div>' } }))
vi.mock('../../components/DialogueSessionList.vue', () => ({ default: { template: '<div class="stub-DialogueSessionList"></div>' } }))
vi.mock('../../components/CoordinatorSettingsPanel.vue', () => ({ default: { template: '<div class="stub-CoordinatorSettingsPanel"></div>' } }))
vi.mock('../../components/AdvisorRestraintPanel.vue', () => ({ default: { template: '<div class="stub-AdvisorRestraintPanel"></div>' } }))
vi.mock('../../components/AdvisorCarrierEditor.vue', () => ({ default: { template: '<div class="stub-AdvisorCarrierEditor"></div>' } }))
vi.mock('../../components/AdvisorInteractionPanel.vue', () => ({ default: { template: '<div class="stub-AdvisorInteractionPanel"></div>' } }))
vi.mock('../../components/AdvisorWitnessPanel.vue', () => ({ default: { template: '<div class="stub-AdvisorWitnessPanel"></div>' } }))
vi.mock('../../components/AdvisorCelebrationPanel.vue', () => ({ default: { template: '<div class="stub-AdvisorCelebrationPanel"></div>' } }))
vi.mock('../../components/AdvisorDailyLifePanel.vue', () => ({ default: { template: '<div class="stub-AdvisorDailyLifePanel"></div>' } }))
vi.mock('../../components/AdvisorOverviewPanel.vue', () => ({ default: { template: '<div class="stub-AdvisorOverviewPanel"></div>' } }))
vi.mock('../../components/AuraThemePicker.vue', () => ({ default: { template: '<div class="stub-AuraThemePicker"></div>' } }))
vi.mock('../../components/FeatureSearchPanel.vue', () => ({ default: { template: '<div class="stub-FeatureSearchPanel"></div>' } }))
vi.mock('../../components/DecisionWheelPanel.vue', () => ({ default: { template: '<div class="stub-DecisionWheelPanel"></div>' } }))
vi.mock('../../components/CommandDecomposePanel.vue', () => ({ default: { template: '<div class="stub-CommandDecomposePanel"></div>' } }))
vi.mock('../../components/DispatchPanel.vue', () => ({ default: { template: '<div class="stub-DispatchPanel"></div>' } }))
vi.mock('../../components/SearchInput.vue', () => ({ default: { template: '<div class="stub-SearchInput"></div>' } }))
vi.mock('../../components/NoteSticky.vue', () => ({ default: { template: '<div class="stub-NoteSticky"></div>' } }))
vi.mock('../../components/FabButton.vue', () => ({ default: { template: '<div class="stub-FabButton"></div>' } }))
vi.mock('../../components/EmptyState.vue', () => ({ default: { template: '<div class="stub-EmptyState"></div>' } }))

// 业务层最小 mock（只验 hub/query/KV，不依赖真实幕僚档案）
vi.mock('../../resonance/bridges/advisor', () => ({
  useAdvisor: () => ({ advisors: [], onFocusComplete: vi.fn() }),
}))
vi.mock('../../modules/advisor/use-advisor-command', () => ({
  useAdvisorCommand: () => ({
    commandText: ref(''), commandTasksReversed: ref([]), sendCommand: vi.fn(),
    strategyPreview: ref({}), strategyName: vi.fn(() => ''), strategyReason: ref(''),
  }),
}))
vi.mock('../../modules/advisor/use-advisor-crud', () => ({
  useAdvisorCrud: () => ({
    maxAdvisors: 12, isPreset: vi.fn(() => false), userAdvisors: ref([]), chatWithSelectedAdvisor: vi.fn(),
    roleLabel: vi.fn(() => ''), personalityLabel: vi.fn(() => ''), glyphOf: vi.fn(() => ''),
    affinityTierLabel: vi.fn(() => ''), affinityTierStyle: vi.fn(() => ({})),
    form: reactive({ name: '', role: '', personality: '', color: '' }), editing: ref(false),
    openCreate: vi.fn(), deriveFromPreset: vi.fn(), presetName: vi.fn(() => ''), editAdvisor: vi.fn(),
    saveAdvisor: vi.fn(), toggleDormant: vi.fn(), removeAdvisor: vi.fn(), migrateLegacyAdvisors: vi.fn(),
  }),
}))
vi.mock('../../modules/advisor/use-advisor-notes', () => ({
  useAdvisorNotes: () => ({
    noteEditor: reactive({ title: '', content: '' }), noteQuery: ref(''), noteList: ref([]),
    asSticky: vi.fn(() => false), isNoteSticky: vi.fn(() => false), noteColor: ref(''),
    noteToggleSticky: vi.fn(), noteDelete: vi.fn(), noteFmt: vi.fn(() => ''), stickyLayer: ref([]),
    floatingStickyNotes: computed(() => []), stickyCount: computed(() => 0),
    onStickyPosition: vi.fn(), onStickyMode: vi.fn(), onStickyEdit: vi.fn(), onStickyPin: vi.fn(),
  }),
}))
vi.mock('../../modules/advisor/advisor-meta', () => ({
  ROLE_OPTIONS: [], PERSONALITY_OPTIONS: [], COLORS: [],
}))
vi.mock('../../types', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  AFFINITY_TIERS: [],
}))

async function mountView() {
  const mod = await import('../AdvisorHub.vue')
  const wrapper = mount(mod.default, { global: { stubs: { Teleport: true, Transition: false, 'router-link': true } } })
  await flushPromises()
  return wrapper
}
function reset(query: Record<string, string> = {}) {
  h.path = '/advisors'; h.query = { ...query }; h.kv = {}; h.replaced.length = 0
}

describe('AdvisorHub 幕僚大厅 · 两视图内嵌（F 批）', () => {
  it('hub-nav 两入口齐全，默认回到幕僚大厅主视图', async () => {
    reset()
    const wrapper = await mountView()
    const labels = wrapper.findAll('.ah-hub-btn').map((b) => b.text())
    expect(labels.some((l) => l.includes('好感'))).toBe(true)
    expect(labels.some((l) => l.includes('荣休录'))).toBe(true)
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })

  it('query.view=advisor-archive 直达内嵌视图（旧路由 redirect 落点）', async () => {
    reset({ view: 'advisor-archive' })
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(true)
    expect(wrapper.find('.ah-embedded-title').text()).toBe('荣休录')
  })

  it('点击入口同步 query + KV，返回按钮清空', async () => {
    reset()
    const wrapper = await mountView()
    const btn = wrapper.findAll('.ah-hub-btn').find((b) => b.text().includes('好感'))!
    await btn.trigger('click'); await flushPromises()
    expect(h.query.view).toBe('advisor-affinity')
    expect(h.kv['hf:advisors:active-view']).toBe('advisor-affinity')
    expect(h.replaced.length).toBe(1)
    await wrapper.find('[data-test="embedded-back"]').trigger('click'); await flushPromises()
    expect(h.query.view).toBeUndefined()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })
})
