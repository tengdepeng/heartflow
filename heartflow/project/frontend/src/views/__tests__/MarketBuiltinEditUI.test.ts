// ============================================================
// 两市场「编辑内置项」视图接线测试（绕开并发 RoomLayout/useRoomNavigation 挂载坑）
// 用 stub 替换 RoomLayout，仅验证：开关默认关→无编辑入口；开启→入口出现；
// 编辑表单保存走 store API；恢复默认按钮仅在有覆盖时出现。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

// —— mock 状态（vi.hoisted 保证工厂内可见）——
const state = vi.hoisted(() => ({
  tplEditOn: false,
  tplHasOverride: false,
  styleEditOn: false,
  styleHasOverride: false,
  tplUpdate: vi.fn((..._a: any[]) => true),
  tplReset: vi.fn((..._a: any[]) => true),
  tplSetEnabled: vi.fn((v: boolean) => { (state as any).tplEditOn = v }),
  styleUpdate: vi.fn((..._a: any[]) => true),
  styleReset: vi.fn((..._a: any[]) => true),
  styleSetEnabled: vi.fn((v: boolean) => { (state as any).styleEditOn = v }),
}))

beforeEach(() => {
  state.tplEditOn = false
  state.tplHasOverride = false
  state.styleEditOn = false
  state.styleHasOverride = false
  vi.clearAllMocks()
})

const builtinRoomTpl = {
  id: 'room-minimal-study', name: '极简书房', description: '专注空间', author: '心流工坊',
  version: '1.2.0', type: 'room', tags: ['专注'], createdAt: '',
  data: { layout: 'single-center', background: 'warm-wood', presetScene: 'mountain-cloud', widgets: ['timer', 'notes'] },
}
const builtinPack = {
  id: 'warm-amber', name: '暖琥珀', version: '1.0.0',
  theme: { mode: 'dark', colors: { accent: '#d4a574', bgPrimary: '#0d0b09', bgSecondary: '#1a1510', textPrimary: '#e8d5c0', textSecondary: '#a09080', border: 'rgba(255,255,255,0.06)' } },
  fonts: { display: 'Inter', body: 'Inter', mono: 'monospace' },
  animations: { breathingSpeed: 1.3, particleDensity: 0.8 },
}

// —— mock storage / composables / RoomLayout ——
vi.mock('../../engine/storage', () => ({
  storage: { getKV: (_k: string, d: any) => d, setKV: vi.fn(), getConfig: () => ({}), setConfig: vi.fn() },
}))
vi.mock('../../modules/template/types', () => ({
  exportTemplate: vi.fn(), downloadTemplate: vi.fn(), importTemplate: vi.fn(),
}))
vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceRef: { value: null }, entranceClass: { value: '' } }),
}))
vi.mock('../../modules/share/share-local', () => ({ isShareLocalOnly: () => true }))
// 视图用 storeToRefs 解构 store；直接回传，保持 mock store 的普通数组可访问
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => store,
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

// 用 stub 替换 RoomLayout：渲染默认插槽，避开 useRoomNavigation route.path 依赖
const RoomLayoutStub = defineComponent({
  name: 'RoomLayout',
  props: ['title', 'kicker', 'subtitle'],
  setup(_props, { slots }) {
    return () => h('div', { class: 'room-layout-stub' }, [
      h('div', { class: 'rh-title' }, _props.title),
      slots.meta?.(),
      slots.default?.(),
    ])
  },
})

// —— TemplateMarket：mock useTemplateStore ——
vi.mock('../../modules/template', () => ({
  useTemplateStore: () => ({
    roomTemplates: [builtinRoomTpl],
    advisorTemplates: [],
    searchQuery: '',
    isBuiltin: () => true,
    isBuiltinEditEnabled: () => state.tplEditOn,
    setBuiltinEditEnabled: (v: boolean) => state.tplSetEnabled(v),
    updateBuiltinTemplate: (...a: any[]) => state.tplUpdate(...a),
    resetBuiltinTemplate: (...a: any[]) => state.tplReset(...a),
    hasOverride: () => state.tplHasOverride,
    createTemplate: vi.fn(), removeTemplate: vi.fn(), applyTemplate: vi.fn(),
    importShareFormat: vi.fn(),
  }),
  useTemplateMarket: () => ({ load: vi.fn(), applyAdvisor: vi.fn() }),
}))
vi.mock('../../resonance/bridges/style', () => ({
  useStyle: () => ({
    packs: [builtinPack],
    activeId: 'other-pack',
    importPack: vi.fn(),
    activate: vi.fn(),
    exportPack: vi.fn(),
    isBuiltinEditEnabled: () => state.styleEditOn,
    setBuiltinEditEnabled: (v: boolean) => state.styleSetEnabled(v),
    updateBuiltinPack: (...a: any[]) => state.styleUpdate(...a),
    resetBuiltinPack: (...a: any[]) => state.styleReset(...a),
    hasPackOverride: () => state.styleHasOverride,
    isBuiltinPack: () => true,
  }),
}))

async function mountTemplate() {
  vi.resetModules()
  const { default: TemplateMarket } = await import('../TemplateMarket.vue')
  return mount(TemplateMarket, {
    global: { stubs: { RoomLayout: RoomLayoutStub, EmptyState: true, Transition: true, Teleport: true } },
  })
}

describe('模板市场 · 编辑内置项视图接线', () => {
  it('开关默认关：无「允许编辑内置模板」勾选、内置卡无编辑入口', async () => {
    const w = await mountTemplate()
    const toggle = w.find('.tm-edit-toggle input')
    expect(toggle.exists()).toBe(true)
    expect(toggle.attributes('checked')).toBeUndefined()
    expect(w.findAll('button').some(b => b.text().trim() === '编辑')).toBe(false)
  })

  it('开启开关后调 setBuiltinEditEnabled(true)，内置卡出现编辑入口', async () => {
    const w = await mountTemplate()
    await w.find('.tm-edit-toggle input').setValue(true)
    expect(state.tplSetEnabled).toHaveBeenCalledWith(true)
    // 状态由 mock 更新，需重新挂载反映
    const w2 = await mountTemplate()
    expect(w2.findAll('button').some(b => b.text().trim() === '编辑')).toBe(true)
  })

  it('点编辑打开表单，保存走 updateBuiltinTemplate（白名单字段）', async () => {
    state.tplEditOn = true
    const w = await mountTemplate()
    await w.findAll('button').find(b => b.text().trim() === '编辑')!.trigger('click')
    expect(w.find('.tm-modal').exists()).toBe(true)
    await w.find('.tm-modal .tm-create-input').setValue('书房改名')
    await w.findAll('.tm-modal-foot button').find(b => b.text().includes('保存'))!.trigger('click')
    expect(state.tplUpdate).toHaveBeenCalled()
    const arg = (state.tplUpdate.mock.calls as any[][])[0][1]
    expect(arg.name).toBe('书房改名')
    expect(arg.data).toHaveProperty('layout')
  })

  it('有覆盖时显示「恢复默认」，点击走 resetBuiltinTemplate', async () => {
    state.tplEditOn = true
    state.tplHasOverride = true
    const w = await mountTemplate()
    const reset = w.findAll('button').find(b => b.text().trim() === '恢复默认')!
    expect(reset).toBeTruthy()
    await reset.trigger('click')
    expect(state.tplReset).toHaveBeenCalledWith('room-minimal-study')
  })
})

// —— StyleMarket：mock useStyle bridge ——
// 需在同一文件再测 StyleMarket，但 useTemplateStore mock 不影响它；用独立 describe + 动态 import。
describe('风格工坊 · 编辑内置项视图接线', () => {
  async function mountStyle() {
    vi.resetModules()
    const { default: StyleMarket } = await import('../StyleMarket.vue')
    return mount(StyleMarket, {
      global: { stubs: { RoomLayout: RoomLayoutStub, EmptyState: true, Transition: true, Teleport: true } },
    })
  }

  it('开关默认关：内置包无编辑入口', async () => {
    const w = await mountStyle()
    const toggle = w.find('.sm-edit-toggle input')
    expect(toggle.exists()).toBe(true)
    expect(toggle.attributes('checked')).toBeUndefined()
    expect(w.findAll('button').some(b => b.text().trim() === '编辑')).toBe(false)
  })

  it('开启后内置包出现编辑入口，保存走 updateBuiltinPack', async () => {
    state.styleEditOn = true
    const w = await mountStyle()
    const edit = w.findAll('button').find(b => b.text().trim() === '编辑')
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    expect(w.find('.sm-modal').exists()).toBe(true)
    await w.findAll('.sm-modal-foot button').find(b => b.text().includes('保存'))!.trigger('click')
    expect(state.styleUpdate).toHaveBeenCalled()
    const arg = (state.styleUpdate.mock.calls as any[][])[0][1]
    expect(arg).toHaveProperty('colors')
    expect(arg).toHaveProperty('breathingSpeed')
  })

  it('有覆盖时显示恢复默认，点击走 resetBuiltinPack', async () => {
    state.styleEditOn = true
    state.styleHasOverride = true
    const w = await mountStyle()
    const reset = w.findAll('button').find(b => b.text().trim() === '恢复默认')!
    expect(reset).toBeTruthy()
    await reset.trigger('click')
    expect(state.styleReset).toHaveBeenCalledWith('warm-amber')
  })
})
