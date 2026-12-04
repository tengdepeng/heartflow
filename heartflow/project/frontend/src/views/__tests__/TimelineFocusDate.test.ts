// ============================================================
// Timeline · ?date= 跨房定位测试（结晶阁 → 时间线回跳）
// 隔离 mock，验证日期 query 触发高亮；无 query 时零行为变化
// ============================================================
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const mockQuery = ref<Record<string, string>>({})

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ query: mockQuery.value }),
}))

vi.mock('../../composables/useViewEntrance', () => ({
  useViewEntrance: () => ({ entranceRef: ref(null), entranceClass: ref('') }),
}))

vi.mock('../../engine/storage', () => ({
  trackStorage: () => {},
  storageVersion: ref(1),
  storage: {
    getSessions: () => [],
    getCrystals: () => [{
      id: 'c1', sessionId: 's1', color: '#fff', intensity: 0.8,
      createdAt: '2026-12-01T10:00:00.000Z', shape: 'sphere', tags: [], insight: null,
    }],
    getNotes: () => [],
    getEmotions: () => [],
    getAnchors: () => [],
    getKV: (_k: string, def: any) => def,
    setKV: vi.fn(),
  },
}))

async function getWrapper() {
  vi.resetModules()
  const { default: Timeline } = await import('../Timeline.vue')
  return mount(Timeline, { attachTo: document.body })
}

describe('Timeline ?date= 跨房定位', () => {
  it('无 query 时不进入回放模式（零行为变化）', async () => {
    mockQuery.value = {}
    const w = await getWrapper()
    expect(w.find('.replay-controls').exists()).toBe(false)
  })

  it('带合法 ?date 时进入回放并高亮该日', async () => {
    mockQuery.value = { date: '2026-12-01' }
    const w = await getWrapper()
    // 回放条出现即证明 startReplay 被调用；日期定位到传入的 date
    expect(w.find('.replay-bar').exists()).toBe(true)
    expect(w.find('.replay-date').text()).toBe('2026-12-01')
  })

  it('非法日期格式被忽略，不进入回放', async () => {
    mockQuery.value = { date: 'not-a-date' }
    const w = await getWrapper()
    expect(w.find('.replay-controls').exists()).toBe(false)
  })
})
