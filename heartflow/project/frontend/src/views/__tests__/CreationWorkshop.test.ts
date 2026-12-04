// B 批造物工坊：八工具合一，tab 懒加载 / query 直达 / KV 持久化 / embedded 下传
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

const h = vi.hoisted(() => ({ query: {} as Record<string, string>, replaced: [] as any[] }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: h.query, path: '/creation' }),
  useRouter: () => ({ replace: (to: any) => { h.replaced.push(to); h.query = to.query } }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div class="stub-layout"><slot name="meta" /><slot /></div>' },
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceClass: {}, entranceRef: ref(null) }),
}))

// 八个懒加载子页以轻量 stub 替代，避免加载 7900 行真实视图
vi.mock('../StyleMarket.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">style</div>', props: ['embedded'] } }))
vi.mock('../TemplateMarket.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">template</div>', props: ['embedded'] } }))
vi.mock('../CarrierEditor.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">carrier</div>', props: ['embedded'] } }))
vi.mock('../ComponentMarket.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">component</div>', props: ['embedded'] } }))
vi.mock('../PluginMarket.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">plugin</div>', props: ['embedded'] } }))
vi.mock('../AppSpace.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">app-space</div>', props: ['embedded'] } }))
vi.mock('../SpaceCustomizer.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">space</div>', props: ['embedded'] } }))
vi.mock('../DecorationWorkshop.vue', async (importOriginal) => ({ ...(await importOriginal<any>()), default: { template: '<div class="stub-panel">decoration</div>', props: ['embedded'] } }))

async function mountView(kvStore: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  // reset 后重新导入 core：与被测组件共享同一 _schemaCache 实例
  const core = await import('../../engine/storage/core')
  const mod = await import('../CreationWorkshop.vue')
  const wrapper = mount(mod.default)
  await flushPromises()
  return { wrapper, storageMock, core }
}

describe('CreationWorkshop 造物工坊', () => {
  it('八分区 tab 齐全，默认落在主题风格', async () => {
    h.query = {}
    const { wrapper } = await mountView()
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs).toHaveLength(8)
    expect(tabs.map((t) => t.text())).toEqual([
      '🎨主题风格', '📐房间模板', '🛠载体', '🧩组件',
      '⛓插件', '🗂应用空间', '🧭空间布局', '🏛装修',
    ])
    expect(tabs[0].attributes('aria-selected')).toBe('true')
  })

  it('query.tab 直达指定子页（旧重定向书签落点）', async () => {
    h.query = { tab: 'carrier-editor' }
    const { wrapper } = await mountView()
    const on = wrapper.findAll('[role="tab"]').filter((t) => t.attributes('aria-selected') === 'true')
    expect(on).toHaveLength(1)
    expect(on[0].text()).toContain('载体')
  })

  it('KV 记忆上次子页，缺省时不覆盖', async () => {
    h.query = {}
    const { wrapper } = await mountView({ 'hf:creation:active-tab': 'plugin-market' })
    const on = wrapper.findAll('[role="tab"]').filter((t) => t.attributes('aria-selected') === 'true')
    expect(on[0].text()).toContain('插件')
  })

  it('切换 tab 同步 query 并持久化', async () => {
    h.query = {}
    h.replaced.length = 0
    const { wrapper, storageMock, core } = await mountView()
    const tabs = wrapper.findAll('[role="tab"]')
    await tabs[4].trigger('click')
    await flushPromises()
    expect(h.query.tab).toBe('plugin-market')
    expect(h.replaced.length).toBe(1)
    await core.flushStorage()
    const persisted = JSON.parse(storageMock.getItem('heartflow:storage')!).kvStore
    expect(persisted['hf:creation:active-tab']).toBe('plugin-market')
  })
})
