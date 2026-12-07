// ============================================================
// storage/motivation-graph 领域模块 + T0 白名单/迁移门禁测试
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'

function createMockStorage() {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
  }
}

let mockLocalStorage: ReturnType<typeof createMockStorage>

async function freshModule() {
  mockLocalStorage = createMockStorage()
  ;(globalThis as any).localStorage = mockLocalStorage
  const core = await import('../core')
  core.invalidateCache()
  const store = await import('../motivation-graph')
  const types = await import('../../../modules/motivation/types')
  const mut = await import('../../../modules/motivation/graph-mutations')
  return { ...store, ...types, ...mut, migrate: core.migrate, hydrate: core.hydrate, SCHEMA_VERSION: core.SCHEMA_VERSION }
}

afterEach(() => { delete (globalThis as any).localStorage })

const aspiration = (id: string, weight = 0.5): any => ({
  id, kind: 'aspiration', title: '志向' + id, createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z', weight,
})

describe('storage/motivation-graph · 仓储', () => {
  it('getGraph 首次返回空图谱（含默认字段）', async () => {
    const { getGraph } = await freshModule()
    const g = getGraph()
    expect(g.nodes).toEqual([])
    expect(g.edges).toEqual([])
    expect(g.topologyVersion).toBe(0)
    expect(g.dormancyDays).toBe(90)
  })

  it('getGraph 返回新对象：就地 push 不污染缓存', async () => {
    const { getGraph, setGraph } = await freshModule()
    const g = getGraph()
    g.nodes.push(aspiration('a'))
    expect(getGraph().nodes).toEqual([])
    setGraph(g)
    expect(getGraph().nodes).toHaveLength(1)
  })

  it('setGraph 写入后重启可读回', async () => {
    const { getGraph, setGraph } = await freshModule()
    setGraph({ ...getGraph(), nodes: [aspiration('x', 0.8)] })
    expect((getGraph().nodes[0] as any).weight).toBe(0.8)
  })
})

describe('迁移兼容（存量数据无 motivationGraph 字段）', () => {
  it('hydrate 版本已匹配也会补齐 motivationGraph', async () => {
    const { hydrate, SCHEMA_VERSION } = await freshModule()
    const raw: any = { version: SCHEMA_VERSION, goals: [], kvStore: {} }
    const out = hydrate(raw)
    expect(out.motivationGraph).toBeDefined()
    expect(out.motivationGraph!.nodes).toEqual([])
    expect(out.motivationGraph!.dormancyDays).toBe(90)
  })

  it('migrate 补齐嵌套字段，脏值归一为空图谱', async () => {
    const { migrate } = await freshModule()
    const out = migrate({ version: 1, motivationGraph: 'bad' } as any)
    expect(Array.isArray(out.motivationGraph)).toBe(false)
    expect(out.motivationGraph!.nodes).toEqual([])
  })

  it('嵌套数组字段被写坏时各自归一，不牵连整个对象', async () => {
    const { hydrate, SCHEMA_VERSION } = await freshModule()
    const out = hydrate({ version: SCHEMA_VERSION, motivationGraph: { nodes: 'oops', edges: null, events: [], snapshots: [], topologyVersion: 3, dormancyDays: 120 } } as any)
    expect(out.motivationGraph!.nodes).toEqual([])
    expect(out.motivationGraph!.edges).toEqual([])
    expect(out.motivationGraph!.topologyVersion).toBe(3)
    expect(out.motivationGraph!.dormancyDays).toBe(120)
  })
})

describe('写入门禁（白名单 / 事件溯源 / 反思态）', () => {
  it('addNode 拒绝越界节点类型（R14）', async () => {
    const { createEmptyGraph, addNode } = await freshModule()
    expect(() => addNode(createEmptyGraph(), { id: 'x', kind: 'calendar_event', title: '越界', createdAt: '', updatedAt: '' } as any)).toThrow(/不允许的节点类型/)
  })

  it('addEdge 拒绝推导边落库（R9）', async () => {
    const { createEmptyGraph, addNode, addEdge } = await freshModule()
    let g = createEmptyGraph()
    g = addNode(g, aspiration('a'))
    g = addNode(g, aspiration('b'))
    expect(() => addEdge(g, { from: 'a', to: 'b', kind: 'risk' as any })).toThrow(/推导边不得落库/)
  })

  it('addNode/addEdge 产生事件，拓扑变更 bump version', async () => {
    const { createEmptyGraph, addNode, addEdge } = await freshModule()
    let g = createEmptyGraph()
    g = addNode(g, aspiration('a'))
    g = addNode(g, aspiration('b'))
    expect(g.events).toHaveLength(2)
    g = addEdge(g, { from: 'a', to: 'b', kind: 'support' })
    expect(g.topologyVersion).toBe(1)
    expect(g.events[g.events.length - 1].type).toBe('edge_add')
  })

  it('反思默认临时态；确认后才非临时；丢弃保留文本不建边', async () => {
    const { createEmptyGraph, addNode, confirmReflection, dismissReflection, pendingReflectionCount } = await freshModule()
    const reflection: any = {
      id: 'r1', kind: 'reflection', title: '迷茫', createdAt: '', updatedAt: '',
      text: '我怀疑这个目标', anchorNodeId: 'a', tentative: true,
    }
    let g = addNode(createEmptyGraph(), reflection)
    expect(pendingReflectionCount(g)).toBe(1)
    g = confirmReflection(g, 'r1')
    expect(pendingReflectionCount(g)).toBe(0)
    expect((g.nodes.find((n) => n.id === 'r1') as any).confirmedAt).toBeTruthy()

    let g2 = addNode(createEmptyGraph(), { ...reflection, id: 'r2' })
    g2 = dismissReflection(g2, 'r2')
    expect(pendingReflectionCount(g2)).toBe(0)
    expect(g2.nodes.find((n) => n.id === 'r2')).toBeDefined()
    expect(g2.edges).toHaveLength(0)
  })
})
