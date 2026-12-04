// ============================================================
// TemplateMarket 视图测试 - 模板市场
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

// ---- 模拟 storage ----
const mockStore: Record<string, any> = {}
const mockGetKV = vi.fn((_key: string, def: any) => mockStore[_key] ?? def)
const mockSetKV = vi.fn((key: string, val: any) => { mockStore[key] = val })

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (...args: any[]) => (mockGetKV as any)(...args),
    setKV: (...args: any[]) => (mockSetKV as any)(...args),
  },
}))

// ---- 模拟 vue-router：RoomLayout 的 useRoomNavigation 会读 route.path（并发改动引入）----
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/template-market' }),
  RouterLink: { template: '<a><slot /></a>' },
}))

// ---- 模拟 template types ----
vi.mock('../../modules/template/types', () => ({
  exportTemplate: vi.fn(),
  downloadTemplate: vi.fn(),
  importTemplate: vi.fn(),
  RoomTemplate: {},
}))

// ---- 模拟 pinia ----
// useTemplateStore 现为模板目录真源：mock 提供最小可用 store，保既有断言（极简书房等示例）
const mockRoomTpl = vi.hoisted(() => ({
  id: 'room-minimal-study', name: '极简书房', description: '', author: '心流工坊',
  version: '1.2.0', type: 'room', tags: [], data: {}, createdAt: '',
}))
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => store,
  defineStore: () => () => ({
    roomTemplates: [mockRoomTpl],
    advisorTemplates: [],
    searchQuery: '',
    isBuiltin: () => true,
    importShareFormat: vi.fn(),
    createTemplate: vi.fn(),
    removeTemplate: vi.fn(),
    applyTemplate: vi.fn(),
    // 本轮静态数据房编辑闭环新增 API
    isBuiltinEditEnabled: () => false,
    setBuiltinEditEnabled: vi.fn(),
    hasOverride: () => false,
    updateBuiltinTemplate: vi.fn(),
    resetBuiltinTemplate: vi.fn(),
  }),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

async function getWrapper() {
  const { default: TemplateMarket } = await import('../TemplateMarket.vue')
  return mount(TemplateMarket, {
    global: {
      stubs: {
        Teleport: true,
        Transition: true,
      },
    },
  })
}

describe('TemplateMarket 模板市场', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(mockStore).forEach(k => delete mockStore[k])
  })

  it('渲染标题', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('本地模板目录')
    expect(wrapper.text()).toContain('本地模板 · 导入与复用')
  })

  it('显示概览卡片', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('房间模板')
    expect(wrapper.text()).toContain('幕僚性格模板')
    expect(wrapper.text()).toContain('模板总数')
  })

  it('显示房间模板区域', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('房间模板')
    // 有示例模板数据，应显示"极简书房"
    expect(wrapper.text()).toContain('极简书房')
  })

  it('显示幕僚性格模板区域', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('幕僚性格模板')
  })

  it('显示模板的应用按钮', async () => {
    const wrapper = await getWrapper()
    const applyBtns = wrapper.findAll('.tm-template-btn')
    expect(applyBtns.length).toBeGreaterThan(0)
    expect(applyBtns[0].text()).toContain('应用')
  })

  it('显示导入模板区域', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('导入模板')
    expect(wrapper.text()).toContain('选择文件并导入')
  })

  it('本地目录管理：搜索框与新建模板入口存在', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('input[aria-label="搜索模板"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('+ 新建模板')
  })

  it('新建表单展开后有类型/名称/描述/标签与保存按钮', async () => {
    const wrapper = await getWrapper()
    await wrapper.findAll('button').find(b => b.text().includes('新建模板'))!.trigger('click')
    expect(wrapper.find('.tm-create-form').exists()).toBe(true)
    expect(wrapper.text()).toContain('保存到本地目录')
  })
})