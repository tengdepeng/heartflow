// ================================================================
// T3-A 迁移与回放纯函数层 · 迁移侧独立证伪测试（QA / 与实现不同源）
// ================================================================
// 目标：设计能推翻实现的对抗用例，而不是重述 migration.test.ts 的正向断言。
// 角度：A 真实 KV 往返与控制组 / B 去重与跳过计数口径 / C dormant 映射 /
//       D 白名单与事件溯源 / E 纯函数性。
// 约束：不修改实现、不提交；不使用 Array.prototype.at（宿主 lib 为 ES2020）。
// ================================================================

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Goal } from '../../goal/types'
import { addNode } from '../graph-mutations'
import {
  createEmptyGraph,
  DERIVABLE_EDGE_KINDS,
  EDGE_KINDS,
  NODE_KINDS,
  type GoalNode,
  type GraphEvent,
  type MotivationGraphData,
} from '../types'

const T0 = '2026-01-01T00:00:00.000Z'
const T1 = '2026-02-01T00:00:00.000Z'

type MigrationApi = typeof import('../migration')
type KvApi = typeof import('../../../engine/storage/kv')
type GraphStoreApi = typeof import('../../../engine/storage/motivation-graph')
type CoreApi = typeof import('../../../engine/storage/core')

interface Harness {
  api: MigrationApi
  kv: KvApi
  graphStore: GraphStoreApi
  core: CoreApi
  rawStore: () => Record<string, string>
}

let pureApiPromise: Promise<MigrationApi> | null = null
function pureMigration(): Promise<MigrationApi> {
  if (!pureApiPromise) pureApiPromise = import('../migration')
  return pureApiPromise
}

/** 独立内存 localStorage：让真实 kv / motivation-graph 归一化逻辑参与测试。 */
function createStorageStub(): Record<string, string> {
  const store: Record<string, string> = {}
  const stub = {
    store,
    getItem: (key: string) => (key in store ? store[key] : null),
    setItem: (key: string, value: string) => {
      store[key] = String(value)
    },
    removeItem: (key: string) => {
      delete store[key]
    },
    clear: () => {
      for (const key of Object.keys(store)) delete store[key]
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
    get length() {
      return Object.keys(store).length
    },
  }
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = stub as unknown as Storage
  return store
}

const nativeLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage

async function freshHarness(): Promise<Harness> {
  const store = createStorageStub()
  vi.resetModules()
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  const kv = await import('../../../engine/storage/kv')
  const graphStore = await import('../../../engine/storage/motivation-graph')
  const api = await import('../migration')
  return { api, kv, graphStore, core, rawStore: () => store }
}

afterEach(() => {
  ;(globalThis as unknown as { localStorage?: Storage }).localStorage = nativeLocalStorage
  vi.resetModules()
})

function makeGoal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    title: `目标-${id}`,
    description: '',
    tier: 'plan',
    parentId: undefined,
    status: 'growing',
    domain: 'growth',
    order: 0,
    createdAt: T0,
    updatedAt: T1,
    anchorCount: 0,
    anchorDone: 0,
    ...overrides,
  }
}

function chain(): Goal[] {
  return [
    makeGoal('v1', { tier: 'vision', title: '愿景' }),
    makeGoal('t1', { tier: 'target', parentId: 'v1' }),
    makeGoal('p1', { tier: 'plan', parentId: 't1' }),
  ]
}

function goalNode(id: string, sourceGoalId?: string): GoalNode {
  return {
    id,
    kind: 'goal',
    title: id,
    createdAt: T0,
    updatedAt: T0,
    ...(sourceGoalId === undefined ? {} : { sourceGoalId }),
  }
}

function snapshot(graph: MotivationGraphData): string {
  return JSON.stringify(graph)
}

// ----------------------------------------------------------------
// A. 备份 / 回滚的 IO 边界（真实 KV，不 mock 归一化）
// ----------------------------------------------------------------

describe('A · 真实 KV 往返', () => {
  it('A1 setKV(KEY, JSON.stringify(graph)) 后 rollback 能逐字段恢复原图并清键', async () => {
    const h = await freshHarness()
    const original = createEmptyGraph()
    original.topologyVersion = 7
    original.nodes.push(goalNode('seed'))
    original.events.push({
      seq: 1,
      at: T0,
      type: 'node_add',
      payload: { id: 'seed' },
      topologyVersion: 3,
    })
    h.graphStore.setGraph(original)
    h.kv.setKV(h.api.MIGRATION_BACKUP_KEY, JSON.stringify(original))
    expect(h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, null)).toBe(JSON.stringify(original))

    const migrated = h.api.migrateGoalsToGraph(chain(), original)
    h.graphStore.setGraph(migrated.graph)
    await h.core.flushStorage()
    expect(h.graphStore.getGraph()).toEqual(migrated.graph)

    const rolled = h.api.rollbackMigration()
    expect(rolled.restored).toBe(true)
    expect(rolled.graph).toEqual(original)
    expect(h.graphStore.getGraph()).toEqual(original)
    expect(h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, null)).toBeNull()

    await h.core.flushStorage()
    const persisted = JSON.parse(h.rawStore()['heartflow:storage']) as {
      kvStore: Record<string, unknown>
      motivationGraph: unknown
    }
    expect(persisted.kvStore).not.toHaveProperty(h.api.MIGRATION_BACKUP_KEY)
    expect(persisted.motivationGraph).toEqual(original)
  })

  it('A2 控制组：getKV(KEY, []) 吞掉字符串备份，null 默认值才拿到它', async () => {
    const h = await freshHarness()
    const graph = createEmptyGraph()
    graph.topologyVersion = 4
    h.kv.setKV(h.api.MIGRATION_BACKUP_KEY, JSON.stringify(graph))

    // 若实现把 readBackup 的默认值改回 []，这里会先失败，随后 rollback 也拿不到备份。
    expect(h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, [])).toEqual([])
    expect(typeof h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, null)).toBe('string')
    expect(h.api.rollbackMigration()).toEqual({ graph, restored: true })
  })

  it('A3 脏备份四类形态：损坏 JSON / 空对象 / JSON null / 形状不全，均不崩且 restored=false', async () => {
    const malformedShape = JSON.stringify({
      nodes: [],
      edges: [],
      events: [],
      snapshots: [],
      topologyVersion: '7',
      dormancyDays: 90,
    })
    const payloads: Array<[string, string]> = [
      ['损坏 JSON', '{'],
      ['空对象', '{}'],
      ['JSON null', 'null'],
      ['版本号类型错', malformedShape],
    ]
    for (const [label, payload] of payloads) {
      const h = await freshHarness()
      const current = createEmptyGraph()
      current.topologyVersion = 11
      current.nodes.push(goalNode(label))
      h.graphStore.setGraph(current)
      h.kv.setKV(h.api.MIGRATION_BACKUP_KEY, payload)

      let rolled: { graph: MotivationGraphData; restored: boolean } | undefined
      expect(() => {
        rolled = h.api.rollbackMigration()
      }, label).not.toThrow()
      expect(rolled?.restored, label).toBe(false)
      expect(rolled?.graph, label).toEqual(current)
      expect(h.graphStore.getGraph(), label).toEqual(current)
      // 脏备份不被静默丢弃：读不出来时不做破坏性清理。
      expect(h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, null), label).toBe(payload)
    }
  })

  it('A4 备份幂等：第二次备份不覆盖首次回滚点（即使图已被再次写入）', async () => {
    const h = await freshHarness()
    const original = createEmptyGraph()
    original.topologyVersion = 5
    original.nodes.push(goalNode('seed', 'legacy'))
    h.graphStore.setGraph(original)

    h.api.backupBeforeMigration(original)
    const firstBackup = h.kv.getKV<string>(h.api.MIGRATION_BACKUP_KEY, '')
    expect(JSON.parse(firstBackup)).toEqual(original)

    const migrated = h.api.migrateGoalsToGraph(chain(), original)
    const later = addNode(migrated.graph, goalNode('manual-later'))
    h.api.backupBeforeMigration(later)

    expect(h.kv.getKV<string>(h.api.MIGRATION_BACKUP_KEY, '')).toBe(firstBackup)
    h.graphStore.setGraph(later)
    expect(h.api.rollbackMigration().graph).toEqual(original)
  })

  it('A5 备份是 JSON 深拷贝：备份后原地改图不会污染回滚点', async () => {
    const h = await freshHarness()
    const original = createEmptyGraph()
    h.api.backupBeforeMigration(original)

    original.nodes.push(goalNode('added-after-backup'))
    original.topologyVersion = 99
    h.graphStore.setGraph(original)

    const rolled = h.api.rollbackMigration()
    expect(rolled.restored).toBe(true)
    expect(rolled.graph.nodes).toHaveLength(0)
    expect(rolled.graph.topologyVersion).toBe(0)
  })

  it('A6 回滚后备份键清除，二次回滚 restored=false 且图不变', async () => {
    const h = await freshHarness()
    const original = createEmptyGraph()
    original.topologyVersion = 2
    h.graphStore.setGraph(original)
    h.api.backupBeforeMigration(original)

    expect(h.api.rollbackMigration().restored).toBe(true)
    expect(h.kv.getKV<unknown>(h.api.MIGRATION_BACKUP_KEY, null)).toBeNull()

    const second = h.api.rollbackMigration()
    expect(second).toEqual({ graph: original, restored: false })
  })
})

// ----------------------------------------------------------------
// B. 迁移幂等 / 去重 / 跳过计数对抗面
// ----------------------------------------------------------------

describe('B · 去重与跳过口径', () => {
  it('B1 二次迁移零副作用：整图逐字节不变（事件 seq/payload 与快照也一致）', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const goals = chain()
    const first = migrateGoalsToGraph(goals, createEmptyGraph())
    const before = snapshot(first.graph)

    const second = migrateGoalsToGraph(goals, first.graph)
    expect(second.nodesAdded).toBe(0)
    expect(second.edgesAdded).toBe(0)
    expect(second.skipped).toBe(goals.length)
    expect(snapshot(second.graph)).toBe(before)
    expect(second.graph).toEqual(first.graph)
    expect(second.graph.events).toEqual(first.graph.events)
    expect(second.graph.snapshots).toEqual(first.graph.snapshots)
    expect(second.graph.topologyVersion).toBe(first.graph.topologyVersion)
  })

  it('B2 重复 id 两条不同标题：只收首条，标题与 sourceGoalId 都指向首条', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const goals = [
      makeGoal('dup', { title: '首条' }),
      makeGoal('dup', { title: '次条' }),
    ]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())

    expect(result.nodesAdded).toBe(1)
    expect(result.skipped).toBe(1)
    expect(result.graph.nodes).toHaveLength(1)
    expect(result.graph.nodes[0]).toMatchObject({
      id: 'goal_migrated:dup',
      title: '首条',
      sourceGoalId: 'dup',
    })
  })

  it('B3 逆序链 + 分叉：每条边 from=子/to=父，边数等于拓扑 bump 数', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    // 父在数组中出现于子之后，验证去重集合先全量构建再建边。
    const goals = [
      makeGoal('leaf-b', { parentId: 'root' }),
      makeGoal('leaf-a', { parentId: 'root' }),
      makeGoal('mid', { parentId: 'root' }),
      makeGoal('leaf-a2', { parentId: 'mid' }),
      makeGoal('root'),
    ]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())
    const expectedEdges = [
      ['goal_migrated:leaf-b', 'goal_migrated:root'],
      ['goal_migrated:leaf-a', 'goal_migrated:root'],
      ['goal_migrated:mid', 'goal_migrated:root'],
      ['goal_migrated:leaf-a2', 'goal_migrated:mid'],
    ]

    expect(result.nodesAdded).toBe(5)
    expect(result.edgesAdded).toBe(4)
    expect(result.skipped).toBe(0)
    expect(result.graph.edges.map((edge) => [edge.from, edge.to])).toEqual(expectedEdges)
    expect(result.graph.edges.every((edge) => edge.kind === 'support_migrated')).toBe(true)
    expect(result.graph.edges.every((edge) => edge.pendingConfirm === true)).toBe(true)
    expect(result.graph.topologyVersion).toBe(4)
    expect(result.graph.events.map((event) => event.type)).toEqual([
      'node_add', 'node_add', 'node_add', 'node_add', 'node_add',
      'edge_add', 'edge_add', 'edge_add', 'edge_add',
    ])
  })

  it('B4 脏 Goal id 矩阵：null / undefined / 空串 / 纯空格 / 数字 / null 元素全部跳过', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const dirty = [
      makeGoal(''),
      makeGoal('   '),
      { ...makeGoal('dummy'), id: null },
      { ...makeGoal('dummy'), id: undefined },
      { ...makeGoal('dummy'), id: 42 },
      null,
    ] as unknown as Goal[]
    const goals = [...dirty, makeGoal('ok')]

    let result: ReturnType<typeof migrateGoalsToGraph> | undefined
    expect(() => {
      result = migrateGoalsToGraph(goals, createEmptyGraph())
    }).not.toThrow()
    expect(result?.nodesAdded).toBe(1)
    expect(result?.edgesAdded).toBe(0)
    expect(result?.skipped).toBe(dirty.length)
    expect(result?.graph.nodes.map((node) => node.id)).toEqual(['goal_migrated:ok'])
    expect(result?.graph.events).toHaveLength(1)
  })

  it('B5 脏 parentId 矩阵：空串/纯空格/undefined 视为根，其余类型各计一次跳过', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const goals = [
      makeGoal('g0', { parentId: undefined }),
      makeGoal('g1', { parentId: '' }),
      makeGoal('g2', { parentId: '   ' }),
      makeGoal('g3', { parentId: null as unknown as string }),
      makeGoal('g4', { parentId: 123 as unknown as string }),
      makeGoal('g5', { parentId: {} as unknown as string }),
      makeGoal('g6', { parentId: true as unknown as string }),
    ] as unknown as Goal[]

    const result = migrateGoalsToGraph(goals, createEmptyGraph())
    expect(result.nodesAdded).toBe(7)
    expect(result.edgesAdded).toBe(0)
    // g3/g4/g5/g6 为非法父 id；空白 parentId 属根节点形态，不计跳过。
    expect(result.skipped).toBe(4)
    expect(result.graph.topologyVersion).toBe(0)
    expect(result.graph.events.filter((event) => event.type === 'edge_add')).toHaveLength(0)
  })

  it('B6 自环 / 不存在的父 / 指向被跳过的无效 Goal：均无边且 skipped 精确', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const goals = [
      makeGoal('self', { parentId: 'self' }),
      makeGoal('ghost-child', { parentId: 'not-in-batch' }),
      makeGoal('blank-child', { parentId: '   ' }),
      makeGoal('   '),
      makeGoal('valid'),
    ]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())

    expect(result.nodesAdded).toBe(4)
    expect(result.edgesAdded).toBe(0)
    // 空 id 1 + 自环 1 + 父缺失 1；空白 parentId 按根处理。
    expect(result.skipped).toBe(3)
    expect(result.graph.edges).toHaveLength(0)
    expect(result.graph.topologyVersion).toBe(0)
  })

  it('B7 图中已有手工节点：sourceGoalId 命中或 id 命中都跳过，不新增事件', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const graph = createEmptyGraph()
    graph.nodes.push(goalNode('manual-node', 'g1'))
    graph.nodes.push({
      id: 'goal_migrated:g2',
      kind: 'aspiration',
      title: '占用 id',
      weight: 0.5,
      createdAt: T0,
      updatedAt: T0,
    })
    const before = snapshot(graph)

    const result = migrateGoalsToGraph(
      [makeGoal('g1'), makeGoal('g2'), makeGoal('g3')],
      graph,
    )
    expect(result.nodesAdded).toBe(1)
    expect(result.skipped).toBe(2)
    expect(result.graph.nodes.map((node) => node.id)).toEqual([
      'manual-node',
      'goal_migrated:g2',
      'goal_migrated:g3',
    ])
    expect(snapshot(graph)).toBe(before)
    expect(result.graph.events).toHaveLength(1)
  })

  it('B8 同 from/to/kind 的旧边已存在：即使端点节点尚不存在也不建重复边', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const graph = createEmptyGraph()
    graph.edges.push({
      id: 'pre-existing',
      from: 'goal_migrated:child',
      to: 'goal_migrated:parent',
      kind: 'support_migrated',
      pendingConfirm: true,
      createdAt: T0,
    })
    const eventCount = graph.events.length

    const result = migrateGoalsToGraph(
      [makeGoal('child', { parentId: 'parent' }), makeGoal('parent')],
      graph,
    )
    expect(result.nodesAdded).toBe(2)
    expect(result.edgesAdded).toBe(0)
    expect(result.skipped).toBe(1)
    expect(result.graph.edges).toHaveLength(1)
    expect(result.graph.edges[0].id).toBe('pre-existing')
    expect(result.graph.events).toHaveLength(eventCount + 2)
    expect(result.graph.topologyVersion).toBe(0)
  })

  it('B9 同端点但 kind 不同的旧边不算迁移边重复；不生成 conflict / calibrate / 推导边', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const graph = createEmptyGraph()
    graph.edges.push({
      id: 'stale-support',
      from: 'goal_migrated:b',
      to: 'goal_migrated:a',
      kind: 'support',
      createdAt: T0,
    })

    const result = migrateGoalsToGraph([makeGoal('a'), makeGoal('b', { parentId: 'a' })], graph)
    expect(result.nodesAdded).toBe(2)
    expect(result.edgesAdded).toBe(1)
    expect(result.skipped).toBe(0)
    expect(result.graph.edges.map((edge) => edge.kind)).toEqual(['support', 'support_migrated'])
    expect(result.graph.edges[1]).toMatchObject({
      from: 'goal_migrated:b',
      to: 'goal_migrated:a',
      pendingConfirm: true,
    })
    expect(result.graph.topologyVersion).toBe(1)
  })

  it('B10 入参不被修改：goals 与 graph 深度快照逐字节相同', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const graph = createEmptyGraph()
    graph.nodes.push(goalNode('pre', 'legacy'))
    const goals = [makeGoal('a', { parentId: 'ghost' }), makeGoal('b', { status: 'dormant' })]
    const goalsBefore = JSON.stringify(goals)
    const graphBefore = snapshot(graph)

    migrateGoalsToGraph(goals, graph)
    expect(JSON.stringify(goals)).toBe(goalsBefore)
    expect(snapshot(graph)).toBe(graphBefore)
  })
})

// ----------------------------------------------------------------
// C. dormant 状态映射
// ----------------------------------------------------------------

describe('C · dormant 映射', () => {
  it('C1 全状态矩阵：仅 dormant 落字段，其余字段键不存在；原 Goal 状态不被改写', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const statuses = ['seed', 'sprout', 'growing', 'bloom', 'dormant'] as const
    const goals = statuses.map((status, index) => makeGoal(`s${index}`, { status }))
    const before = JSON.stringify(goals)

    const result = migrateGoalsToGraph(goals, createEmptyGraph())
    const nodes = result.graph.nodes as GoalNode[]
    expect(nodes).toHaveLength(statuses.length)
    expect(nodes[4].migratedFromStatus).toBe('dormant')
    for (let i = 0; i < 4; i += 1) {
      expect(Object.prototype.hasOwnProperty.call(nodes[i], 'migratedFromStatus')).toBe(false)
      expect(nodes[i].migratedFromStatus).toBeUndefined()
    }
    expect(JSON.stringify(goals)).toBe(before)
  })

  it('C2 同一 id 首次为非 dormant、重复条为 dormant：以首条为准', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const result = migrateGoalsToGraph([
      makeGoal('x', { status: 'growing' }),
      makeGoal('x', { status: 'dormant' }),
    ], createEmptyGraph())

    expect(result.nodesAdded).toBe(1)
    expect(result.graph.nodes).toHaveLength(1)
    expect((result.graph.nodes[0] as GoalNode).migratedFromStatus).toBeUndefined()
  })
})

// ----------------------------------------------------------------
// D. 白名单 / 事件溯源
// ----------------------------------------------------------------

describe('D · 白名单与事件', () => {
  it('D1 生成的节点/边 kind 在白名单内，且推导边一种都不落库', async () => {
    const { migrateGoalsToGraph } = await pureMigration()
    const result = migrateGoalsToGraph(chain(), createEmptyGraph())

    for (const node of result.graph.nodes) {
      expect(NODE_KINDS).toContain(node.kind)
    }
    for (const edge of result.graph.edges) {
      expect(EDGE_KINDS).toContain(edge.kind)
      expect(DERIVABLE_EDGE_KINDS).not.toContain(edge.kind)
    }
    const types: GraphEvent['type'][] = result.graph.events.map((event) => event.type)
    expect(types.every((type) => type === 'node_add' || type === 'edge_add')).toBe(true)
  })
})
