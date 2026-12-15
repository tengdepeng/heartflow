// ============================================================
// MirrorSelf 几何球层（OrbShell）测试
//
// 产品口径（2026-12）：默认幕僚载体是「林晓满」立绘（.ms-persona），不再默认渲染玻璃球；
// 只有当用户在幕僚设置里选了几何形态（form !== 'orb'）或导入自定义载体图时才回落到
// OrbShell。所以球层断言必须显式把 carrier 钉成几何形态，否则断言的对象在默认态根本不存在。
// 这里通过 mock useCompanionCarrier 固定形态，避免与默认立绘态互相污染。
// ============================================================
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, computed } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: {}, query: {}, name: '', path: '', meta: {} }),
}))

const mockCurrentBubble = vi.fn()
vi.mock('../../resonance/bridges/advisor', () => ({
  useAdvisor: () => ({
    onTap: vi.fn(),
    currentBubble: mockCurrentBubble(),
    getQuickStats: () => ({ focusCount: 0, pendingAnchors: 0, emotionCount: 0, noteCount: 0 }),
    getAllDingyinProgress: () => ({
      focus_complete: { current: 0, next: 5, progress: 0 },
      emotion_logged: { current: 0, next: 10, progress: 0 },
      note_created: { current: 0, next: 5, progress: 0 },
    }),
    advisors: [],
  }),
}))

// 钉成「几何形态 + 无自定义载体图」→ personaMode 为 false，渲染 OrbShell
vi.mock('../companion/use-companion-carrier', () => ({
  useCompanionCarrier: () => ({
    companion: ref(null),
    carrierImage: ref(null),
    form: ref('diamond'),
    carrierVisual: computed(() => null),
    orbStyle: computed(() => ({})),
    displayName: '林晓满',
  }),
}))

const mountedWrappers: ReturnType<typeof mount>[] = []

async function getWrapper() {
  const { default: MirrorSelf } = await import('../MirrorSelf.vue')
  const w = mount(MirrorSelf)
  mountedWrappers.push(w)
  return w
}

describe('MirrorSelf 几何球层', () => {
  setActivePinia(createPinia())

  beforeEach(() => {
    vi.clearAllMocks()
    mockCurrentBubble.mockReturnValue(null)
  })

  afterEach(() => {
    for (const w of mountedWrappers) w.unmount()
    mountedWrappers.length = 0
  })

  it('几何形态下渲染 ms-orb 与名称标签（无立绘图）', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.ms-orb').exists()).toBe(true)
    expect(wrapper.find('.ms-persona').exists()).toBe(false)
    expect(wrapper.find('.ms-name').text()).toBe('林晓满')
  })

  it('净透琉璃层齐备：aura / glow / caustic / spec / sheen / rim', async () => {
    const wrapper = await getWrapper()
    for (const sel of ['.ms-aura', '.ms-glow', '.ms-caustic', '.ms-spec', '.ms-orb-sheen', '.ms-rim']) {
      expect(wrapper.find(`.ms-orb ${sel}`).exists()).toBe(true)
    }
  })

  it('有气泡时 orb 添加 active 类', async () => {
    mockCurrentBubble.mockReturnValue('测试')
    const wrapper = await getWrapper()
    expect(wrapper.find('.ms-orb').classes()).toContain('active')
  })

  it('无气泡时 orb 无 active 类', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.ms-orb').classes()).not.toContain('active')
  })
})