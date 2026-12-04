// D 批知识簇：经略阁 / 辞典阁两组内嵌（图谱/星图/白板/关联 + 知微/语引），query 直达 / KV 持久化 / embedded 下传
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const h = vi.hoisted(() => ({ path: '/knowledge', query: {} as Record<string, string>, replaced: [] as any[], kv: {} as Record<string, any> }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: (to: any) => { h.replaced.push(to); h.query = to.query } }),
  useRoute: () => ({ query: h.query, path: h.path ?? '/knowledge' }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div class="stub-layout"><slot name="actions" /><slot name="meta" /><slot /></div>' },
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceClass: {}, entranceRef: ref(null) }),
}))
vi.mock('../../engine/storage/kv', () => ({
  getKV: (k: string, d: any) => h.kv[k] ?? d,
  setKV: (k: string, v: any) => { h.kv[k] = v },
}))

// 经略阁依赖 mock
vi.mock('../../modules/knowledge/knowledge-port', () => ({
  exportKnowledgePort: vi.fn(), importKnowledgePort: vi.fn(),
}))
vi.mock('../../modules/knowledge/useKnowledgeTowerUi', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useKnowledgeTowerUi: () => ({
    showSteward: ref(false),
    nodes: ref([]),
    categories: ref([]),
    stormItems: ref([]),
    importSources: ref([]),
    modes: ref([]),
    mode: ref(''),
    searchQuery: ref(''),
    showImportModal: ref(false),
    handleImport: vi.fn(),
    showRelationEditor: ref(false),
    editingNodeId: ref(null),
    form: ref({}),
  }),
  KT_UI_KEY: Symbol('KT_UI_KEY'),
}))
vi.mock('../../modules/knowledge', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  lifeCyclePerception: () => ({
    stages: [], stagesTotal: 0, goldenKnots: [0, 0], dilution: [], dilutionRelative: [],
    dilutionBaseAge: 18, maxDilution: 0, dilutionRatio40: 0, dilutionRatio: 0,
    trialCost: [], trialCostMax: 0,
  }),
  decisionCognition: () => ({
    bayes: [],
    prospect: [{ magnitude: 25, gain: 0.1 }],
    lossAversion: 2,
    ci: [{ halfWidth: 0.1 }],
    bias: { multiplicative: 1.2, additive: 1.1, gapPct: 3 },
  }),
}))
vi.mock('../../components/knowledge-tower/knowledge-shared.css', () => ({}))

// 辞典阁依赖 mock
vi.mock('../../stores/dictionary', () => ({
  useDictionaryStore: () => ({
    entries: [], archivedEntries: [], categories: [], latestWord: '', activeEntries: [],
    filterEntries: () => [], addEntry: vi.fn(), updateEntry: vi.fn(), deleteEntry: vi.fn(),
    archiveEntry: vi.fn(), unarchiveEntry: vi.fn(), exportDict: () => '{}', importDict: vi.fn(),
  }),
}))
vi.mock('../../modules/tts', () => ({ speakText: vi.fn(), isTtsSupported: () => false }))
vi.mock('../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))

// 经略阁重组件 stub（保留 SFC 导出）
for (const name of ['ImportSourceModal', 'RelationEditor', 'DecisionAnalysisPanel', 'FlashcardsPanel', 'KnowledgeVersionPanel', 'SpacedReviewPanel', 'KnowledgeStewardPanel', 'DecisionTreePanel', 'ScenarioPlannerPanel', 'MasteryDashboardPanel', 'KnowledgeArchivePanel']) {
  vi.mock(`../../components/${name}.vue`, () => ({ default: { template: `<div class="stub-${name}"></div>` } }))
}
for (const name of ['StarMapMode', 'Scene3DMode', 'OutlineMode', 'BrainstormMode', 'TimelineMode', 'MapMode', 'RingMode', 'TreeMode', 'NetworkMode', 'GalleryMode', 'BookshelfMode', 'SocraticMode', 'ListMode', 'ImportSourcesMode', 'LettersMode', 'TapesMode', 'StewardPanel', 'NodeEditModal']) {
  vi.mock(`../../components/knowledge-tower/${name}.vue`, () => ({ default: { template: `<div class="stub-${name}"></div>` } }))
}
vi.mock('../../components/knowledge/KnowledgeCircle.vue', () => ({ default: { template: '<div class="stub-kt-circle"></div>' } }))
// 辞典阁重组件 stub
for (const name of ['HanziLookupPanel', 'HandwritingPanel', 'CustomHanziPanel', 'PoetryPanel', 'HanziGalleryPanel', 'DailyWordPanel', 'EtymologyNetworkPanel', 'SemanticNetworkPanel']) {
  vi.mock(`../../components/${name}.vue`, () => ({ default: { template: `<div class="stub-${name}"></div>` } }))
}
// 6 个内嵌子页纯 stub：不 importOriginal，隔离子视图自身的重依赖（morphology 等）
for (const name of ['KnowledgeGraph', 'StarMapView', 'KnowledgeBoards', 'AssociationGraph', 'WisdomPavilion', 'MorphologyAnalysis']) {
  vi.mock(`../${name}.vue`, () => ({ default: { template: `<div class="embedded-child">${name}</div>`, props: ['embedded'] } }))
}

async function mountView(file: 'KnowledgeTower' | 'Dictionary') {
  const mod = file === 'KnowledgeTower'
    ? await import('../KnowledgeTower.vue')
    : await import('../Dictionary.vue')
  const wrapper = mount(mod.default, { global: { stubs: { Teleport: true, Transition: false } } })
  await flushPromises()
  return wrapper
}
function reset(path: string, query: Record<string, string> = {}) {
  (h as any).path = path; h.query = { ...query }; h.kv = {}; h.replaced.length = 0
}

describe('KnowledgeTower 经略阁 · 四视图内嵌（D 批）', () => {
  it('hub-nav 四入口齐全，默认回到经略阁主视图', async () => {
    reset('/knowledge')
    const wrapper = await mountView('KnowledgeTower')
    const labels = wrapper.findAll('.kt-hub-btn').map((b) => b.text())
    expect(labels.some((l) => l.includes('关系图谱'))).toBe(true)
    expect(labels.some((l) => l.includes('知识星图'))).toBe(true)
    expect(labels.some((l) => l.includes('知识白板'))).toBe(true)
    expect(labels.some((l) => l.includes('共鸣图谱'))).toBe(true)
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })

  it('query.view 直达内嵌视图（旧路由 redirect 落点）', async () => {
    reset('/knowledge', { view: 'star-map' })
    const wrapper = await mountView('KnowledgeTower')
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(true)
    expect(wrapper.find('.kt-embedded-title').text()).toBe('知识星图')
  })

  it('点击入口同步 query + KV，返回按钮清空', async () => {
    reset('/knowledge')
    const wrapper = await mountView('KnowledgeTower')
    const btn = wrapper.findAll('.kt-hub-btn').find((b) => b.text().includes('关系图谱'))!
    await btn.trigger('click'); await flushPromises()
    expect(h.query.view).toBe('graph')
    expect(h.kv['hf:knowledge:active-view']).toBe('graph')
    expect(h.replaced.length).toBe(1)
    await wrapper.find('[data-test="embedded-back"]').trigger('click'); await flushPromises()
    expect(h.query.view).toBeUndefined()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })
})

describe('Dictionary 辞典阁 · 两视图内嵌（D 批）', () => {
  it('hub-nav 知微/语引双入口，语引保留专属入口', async () => {
    reset('/dictionary')
    const wrapper = await mountView('Dictionary')
    const labels = wrapper.findAll('.dc-hub-btn').map((b) => b.text())
    expect(labels.some((l) => l.includes('知微阁'))).toBe(true)
    expect(labels.some((l) => l.includes('古典语引'))).toBe(true)
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })

  it('query.view=morphology 直达语引内嵌视图', async () => {
    reset('/dictionary', { view: 'morphology' })
    const wrapper = await mountView('Dictionary')
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(true)
    expect(wrapper.find('.dc-embedded-title').text()).toBe('古典语引')
  })

  it('点击语引入口同步 query + KV，返回清空', async () => {
    reset('/dictionary')
    const wrapper = await mountView('Dictionary')
    const btn = wrapper.findAll('.dc-hub-btn').find((b) => b.text().includes('知微阁'))!
    await btn.trigger('click'); await flushPromises()
    expect(h.query.view).toBe('wisdom')
    expect(h.kv['hf:dictionary:active-view']).toBe('wisdom')
    await wrapper.find('[data-test="embedded-back"]').trigger('click'); await flushPromises()
    expect(h.query.view).toBeUndefined()
    expect(wrapper.find('[data-test="embedded-panel"]').exists()).toBe(false)
  })
})
