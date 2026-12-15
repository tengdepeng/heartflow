// ============================================================
// QA 独立验证（严过关）· 剩余项 T01–T05 边界 / 跨房一致性补测
// 说明：工程师用例多用薄 mock；本文件用真实 storage + Pinia 复验关键
//       边界（仪式不动数值 / 备注跨月 / recordInteraction 回读 / AC6 跨房一致）。
//       不改产品代码，仅新增测试。
// ============================================================
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { storage } from '@/engine/storage'
import { useAdvisorStore } from '@/stores/advisor'
import { getLocalDateKey } from '@/utils/time'
import type { AdvisorProfile } from '@/types'
import StarMapView from '@/views/StarMapView.vue'
import { useKnowledgeBridge } from '@/modules/knowledge/knowledge-bridge'
import { useKnowledgeTower } from '@/modules/knowledge/knowledge-tower'
import type { KNode } from '@/modules/knowledge/knowledge-tower'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))

const NODES_KEY = 'hf:knowledge'
const RELATIONS_KEY = 'hf:knowledge_relations'

function makeProfile(id: string, overrides: Partial<AdvisorProfile> = {}): AdvisorProfile {
  return {
    id,
    name: id,
    role: 'scholar',
    personality: 'steady',
    state: 'awake',
    affinity: 10,
    level: 1,
    totalInteractions: 2,
    createdAt: new Date().toISOString(),
    lastActiveAt: null,
    unlocked: true,
    ...overrides,
  }
}

function resetStorage(): void {
  const memoryStorage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memoryStorage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memoryStorage.set(k, String(v))
      },
      removeItem: (k: string) => {
        memoryStorage.delete(k)
      },
      clear: () => memoryStorage.clear(),
      key: (i: number) => Array.from(memoryStorage.keys())[i] ?? null,
      get length() {
        return memoryStorage.size
      },
    },
    configurable: true,
    writable: true,
  })
  storage.clear()
}

describe('QA 独立验证 · 好感写闭环（真实 store，非薄 mock）', () => {
  beforeEach(() => {
    resetStorage()
    setActivePinia(createPinia())
    storage.setConfig({
      ...storage.getConfig(),
      advisorEnabled: true,
      advisor: {
        ...storage.getConfig().advisor,
        affinityMax: 100,
        affinityIncrements: { ...storage.getConfig().advisor.affinityIncrements, interact: 1 },
      },
    })
  })

  it('仪式动作 witness(id,"ritual") 仅写 witnessLog，affinity / totalInteractions 不变', () => {
    // Arrange
    storage.setAdvisors([makeProfile('qa-1', { affinity: 42, totalInteractions: 7 })])
    const store = useAdvisorStore()
    store.refreshAdvisors()

    // Act
    store.witness('qa-1', 'ritual')

    // Assert（storage 回读）
    const persisted = storage.getAdvisors().find((a) => a.id === 'qa-1')!
    expect(persisted.affinity).toBe(42)
    expect(persisted.totalInteractions).toBe(7)
    expect(persisted.witnessLog?.some((w) => w.eventType === 'ritual')).toBe(true)
    expect(persisted.witnessLog?.every((w) => !('text' in w))).toBe(true)
  })

  it('recordInteraction 写后 getAdvisors() 回读一致，且 interactionCount +1', () => {
    storage.setAdvisors([makeProfile('qa-1', { affinity: 10, totalInteractions: 2 })])
    const store = useAdvisorStore()
    store.refreshAdvisors()

    expect(store.recordInteraction('qa-1')).toBe(true)
    const persisted = storage.getAdvisors().find((a) => a.id === 'qa-1')!
    expect(persisted.affinity).toBe(11)
    expect(persisted.totalInteractions).toBe(3)
    expect(store.affinityMap.get('qa-1')).toBe(11)
    expect(store.interactionCountMap.get('qa-1')).toBe(3)
  })

  it('本月备注持久化到 AdvisorProfile，重新建 store 仍能回读；旧月数据保留', () => {
    storage.setAdvisors([makeProfile('qa-1')])
    const store = useAdvisorStore()
    store.refreshAdvisors()
    const month = getLocalDateKey().slice(0, 7)
    const note = { month, text: 'QA 独立验证备注', updatedAt: new Date().toISOString() }

    expect(store.updateAdvisorProfile('qa-1', { monthlyNote: note })).toBe(true)

    // 模拟重新挂载：新 Pinia store 从 storage 回读
    setActivePinia(createPinia())
    const remounted = useAdvisorStore()
    remounted.refreshAdvisors()
    expect(remounted.advisors.find((a) => a.id === 'qa-1')?.monthlyNote?.text).toBe('QA 独立验证备注')

    // 旧月数据保留在 storage（仅不显示，由视图层 noteFor 过滤）
    storage.setAdvisors([
      makeProfile('qa-1', {
        monthlyNote: { month: '1999-01', text: '旧月保留', updatedAt: new Date().toISOString() },
      }),
    ])
    expect(storage.getAdvisors().find((a) => a.id === 'qa-1')?.monthlyNote?.text).toBe('旧月保留')
  })
})

describe('QA 独立验证 · 星图跨房一致性（AC6，真实 storage）', () => {
  beforeEach(() => {
    resetStorage()
    push.mockClear()
    storage.setKV(NODES_KEY, [])
    storage.setKV(RELATIONS_KEY, [])
    useKnowledgeTower().load()
  })

  it('星图保存后 knowledge-bridge（经略阁/关系图谱真源）读到同一变更', async () => {
    // Arrange：真源结构 KNode
    const seed: KNode[] = [
      { id: 'qa-n1', title: '原名称', desc: '原描述', cat: 'concept', links: [] },
      { id: 'qa-n2', title: '专注', desc: '专注描述', cat: 'rule', links: [] },
    ]
    storage.setKV(NODES_KEY, seed)
    storage.setKV(RELATIONS_KEY, [])
    useKnowledgeTower().load()

    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')

    // Act：走 UI 编辑 + 保存
    await wrapper.find('[data-test="edit-title"]').setValue('QA 改名')
    await wrapper.find('[data-test="edit-cat"]').setValue('insight')
    await wrapper.find('[data-test="edit-tags"]').setValue('标签A, 标签B')
    await wrapper.find('[data-test="save-edit"]').trigger('click')
    await flushPromises()

    // Assert：经略阁/关系图谱的读路径（knowledge-bridge）与 hf:knowledge 一致
    const bridgeNodes = useKnowledgeBridge().getNodes()
    const viaBridge = bridgeNodes.find((n) => n.id === 'qa-n1')
    expect(viaBridge?.title).toBe('QA 改名')
    expect(viaBridge?.cat).toBe('insight')

    const persisted = storage.getKV<KNode[]>(NODES_KEY, [])
    expect(persisted.find((n) => n.id === 'qa-n1')).toMatchObject({
      title: 'QA 改名',
      cat: 'insight',
      links: ['标签A', '标签B'],
    })
    expect(useKnowledgeTower().nodes.value.find((n) => n.id === 'qa-n1')?.title).toBe('QA 改名')
    expect(storage.getKV(NODES_KEY, [])).toEqual(useKnowledgeTower().nodes.value)
  })

  it('星图删除后 knowledge-bridge 读不到该节点，关系级联清除', async () => {
    const seed: KNode[] = [
      { id: 'qa-n1', title: '待删', desc: 'd', cat: 'concept', links: [] },
      { id: 'qa-n2', title: '保留', desc: 'd', cat: 'rule', links: [] },
    ]
    storage.setKV(NODES_KEY, seed)
    storage.setKV(RELATIONS_KEY, [
      { id: 'qa-r1', sourceId: 'qa-n1', targetId: 'qa-n2', type: 'related', label: '', createdAt: '' },
    ])
    useKnowledgeTower().load()

    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')
    await wrapper.find('[data-test="delete-node"]').trigger('click')
    await wrapper.find('[data-test="confirm-delete"]').trigger('click')
    await flushPromises()

    const bridgeNodes = useKnowledgeBridge().getNodes()
    expect(bridgeNodes.some((n) => n.id === 'qa-n1')).toBe(false)
    expect(bridgeNodes.some((n) => n.id === 'qa-n2')).toBe(true)
    expect(useKnowledgeBridge().getRelations()).toHaveLength(0)
  })

  it('T9 双源守卫：星图保存/删除全链路 setKV 参数从不含 hf:knowledge_nodes', async () => {
    storage.setKV(NODES_KEY, [{ id: 'qa-n1', title: '守卫', desc: 'd', cat: 'concept', links: [] }])
    storage.setKV(RELATIONS_KEY, [])
    useKnowledgeTower().load()

    const setSpy = vi.spyOn(storage, 'setKV')
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')
    await wrapper.find('[data-test="edit-title"]').setValue('守卫·改')
    await wrapper.find('[data-test="save-edit"]').trigger('click')
    await wrapper.find('[data-test="delete-node"]').trigger('click')
    await wrapper.find('[data-test="confirm-delete"]').trigger('click')
    await flushPromises()

    expect(setSpy).toHaveBeenCalled()
    const keys = setSpy.mock.calls.map((call) => String(call[0]))
    expect(keys).toContain(NODES_KEY)
    expect(keys.every((key) => key !== 'hf:knowledge_nodes')).toBe(true)
    setSpy.mockRestore()
  })
})
