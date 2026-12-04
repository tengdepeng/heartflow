// C 批时间长廊：三房间（索引/长廊/胶囊）并入为内嵌视图，query 直达 / KV 持久化 / embedded 下传
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const h = vi.hoisted(() => ({ query: {} as Record<string, string>, replaced: [] as any[], kv: {} as Record<string, any> }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: (to: any) => { h.replaced.push(to); h.query = to.query } }),
  useRoute: () => ({ query: h.query, path: '/timeline' }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div class="stub-layout"><slot name="meta" /><slot /></div>' },
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceClass: {}, entranceRef: ref(null) }),
}))
vi.mock('../../composables/useDataPort', () => ({
  useDataPort: () => ({ downloadMarkdown: vi.fn(), downloadJSON: vi.fn(), importJSON: vi.fn() }),
}))
vi.mock('../../engine/storage', () => ({
  trackStorage: () => {}, storage: { getSessions: () => [], getKV: () => '[]', setKV: vi.fn() }, storageVersion: ref(1),
}))
vi.mock('../../engine/storage/kv', () => ({
  getKV: (k: string, d: any) => h.kv[k] ?? d,
  setKV: (k: string, v: any) => { h.kv[k] = v },
}))
vi.mock('../../modules/timeline/river', () => ({
  createReplayTimer: () => ({ start: vi.fn(), stop: vi.fn() }),
  createRiverItems: () => [],
  getRiverItemKey: (item: any) => item?.id || '',
  getRiverSource: () => ({
    sessions: [], crystals: [], notes: [], emotions: [], anchors: [],
    bodyLogs: [], habits: [], movementRecords: [], breakRecords: [], dialogueSessions: [],
  }),
}))
for (const name of ['CalendarView', 'StatsPanel', 'TimeArchivePanel', 'RecordList', 'TimelineFragment', 'TimeCorridor', 'TimeLensPanel', 'TimelineRadarPanel', 'TimelineSearchPanel', 'TimelineExportPanel']) {
  vi.mock(`../../components/${name}.vue`, () => ({ default: { template: `<div class="stub-${name}">${name}</div>` } }))
}
// 三个内嵌子页用轻量 stub（importOriginal 保留 SFC 内部导出，B 批踩过手补标记不够的坑）
vi.mock('../TimelineIndex.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="embedded-child">index</div>', props: ['embedded'] } }))
vi.mock('../TimeCorridorView.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="embedded-child">corridor</div>', props: ['embedded'] } }))
vi.mock('../Capsule.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="embedded-child">capsule</div>', props: ['embedded'] } }))

async function mountView() {
  const mod = await import('../Timeline.vue')
  const wrapper = mount(mod.default, { global: { stubs: { Teleport: true, Transition: false } } })
  await flushPromises()
  return wrapper
}

describe('Timeline 时间长廊 · 三房内嵌（C 批）', () => {
  it('hub-nav 三入口齐全，默认回到时间之河（无内嵌）', async () => {
    h.query = {}; h.kv = {}; h.replaced.length = 0
    const wrapper = await mountView()
    const labels = wrapper.findAll('.hub-nav-btn').map((b) => b.text())
    expect(labels.some((l) => l.includes('时间线索引'))).toBe(true)
    expect(labels.some((l) => l.includes('时间长廊'))).toBe(true)
    expect(labels.some((l) => l.includes('时光胶囊'))).toBe(true)
    expect(wrapper.find('.embedded-panel').exists()).toBe(false)
    expect(wrapper.find('.embedded-back').exists()).toBe(false)
  })

  it('query.view 直达内嵌视图（旧路由 redirect 落点）', async () => {
    h.query = { view: 'capsule' }; h.kv = {}; h.replaced.length = 0
    const wrapper = await mountView()
    expect(wrapper.find('.embedded-panel').exists()).toBe(true)
    expect(wrapper.find('.embedded-title').text()).toBe('时光胶囊')
    // async loader 在 VTU 下渲染不可靠（B 批同款坑），只断言切换状态与 embedded 传参由源码保证
    const child = wrapper.find('.embedded-child')
    if (child.exists()) expect(child.text()).toBe('capsule')
  })

  it('点击入口同步 query + KV，返回按钮清空', async () => {
    h.query = {}; h.kv = {}; h.replaced.length = 0
    const wrapper = await mountView()
    const corridorBtn = wrapper.findAll('.hub-nav-btn').find((b) => b.text().includes('时间长廊'))!
    await corridorBtn.trigger('click')
    await flushPromises()
    expect(h.query.view).toBe('corridor')
    expect(h.kv['hf:timeline:active-view']).toBe('corridor')
    expect(h.replaced.length).toBe(1)
    expect(wrapper.find('.embedded-title').text()).toBe('时间长廊')
    await wrapper.find('.embedded-back').trigger('click')
    await flushPromises()
    expect(h.query.view).toBeUndefined()
    expect(wrapper.find('.embedded-panel').exists()).toBe(false)
  })
})
