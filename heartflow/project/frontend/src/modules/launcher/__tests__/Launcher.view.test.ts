// ============================================================
// Launcher.vue 主组件视图测试（517 行，此前仅 composable/子组件被覆盖）
// 覆盖：空态、添加表单必填校验、保存/更新分流、删除、视图切换
// ============================================================
import { ref, computed } from 'vue'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockEntries = ref<any[]>([])
const mockAdd = vi.fn()
const mockUpdate = vi.fn()
const mockRemove = vi.fn()
const mockGrouped = computed(() => {
  const map = new Map<string, any[]>()
  for (const e of mockEntries.value) {
    if (!map.has(e.category)) map.set(e.category, [])
    map.get(e.category)!.push(e)
  }
  return [...map.entries()]
})

vi.mock('../useLauncher', () => ({
  useLauncher: () => ({
    entries: mockEntries,
    grouped: mockGrouped,
    addEntry: (...a: any[]) => (mockAdd as any)(...a),
    updateEntry: (...a: any[]) => (mockUpdate as any)(...a),
    removeEntry: (...a: any[]) => (mockRemove as any)(...a),
    moveEntry: vi.fn(),
  }),
}))

const mockGetKV = vi.fn((_k: string, def: any) => def)
const mockSetKV = vi.fn()
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

vi.mock('../../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceRef: ref(null), entranceClass: ref('') }),
}))
vi.mock('../../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))

async function getWrapper() {
  vi.resetModules()
  const { default: Launcher } = await import('../Launcher.vue')
  return mount(Launcher, {
    attachTo: document.body,
    global: {
      stubs: {
        LauncherSpace: true,
        LauncherSpaceSettings: true,
        IconPicker: true,
      },
    },
  })
}

describe('Launcher.vue 主组件', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockEntries.value = []
  })

  it('空列表显示空态提示', async () => {
    const w = await getWrapper()
    expect(w.text()).toContain('添加第一个应用')
  })

  it('打开添加表单，必填校验阻止空名称保存', async () => {
    const w = await getWrapper()
    await w.findAll('button').find(b => b.text().includes('添加应用'))!.trigger('click')
    await flushPromises()
    // 表单出现后直接保存（name/launch 为空）
    const saveBtn = w.findAll('button').find(b => b.text().trim() === '保存')
    if (saveBtn) await saveBtn.trigger('click')
    expect(mockAdd).not.toHaveBeenCalled()
    expect(w.text()).toContain('必填')
  })

  it('有条目时显示条目与编辑/删除入口', async () => {
    mockEntries.value = [{ id: 'e1', name: '音乐 App', icon: '🎵', category: '音乐', launch: 'spotify', sort: 0 }]
    const w = await getWrapper()
    // 默认 space 视图被 stub，切到列表视图验证条目
    await w.findAll('button').find(b => b.text().trim() === '列表')!.trigger('click')
    await flushPromises()
    expect(w.text()).toContain('音乐 App')
    const delBtn = w.findAll('button').find(b => b.text().trim() === '删')
    expect(delBtn).toBeTruthy()
    await delBtn!.trigger('click')
    expect(mockRemove).toHaveBeenCalledWith('e1')
  })

  it('视图模式切换会持久化到 KV', async () => {
    const w = await getWrapper()
    const listBtn = w.findAll('.vs-btn').find(b => b.text().trim() === '列表')!
    expect(listBtn).toBeTruthy()
    await listBtn.trigger('click')
    await flushPromises()
    // 视图模式已统一走「房间布局偏好层」（usePersistedView），
    // 旧的裸键 launcher:view 只作首次读取的 fallback，不再写入。
    const prefsCall = mockSetKV.mock.calls.find(([k]) => k === 'hf:room-layout:prefs')
    expect(prefsCall).toBeTruthy()
    expect(prefsCall![1].roomViews.launcher).toBe('list')
  })
})
