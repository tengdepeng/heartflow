// ================================================================
// 迁移与回滚：Goal 单父树 → 动机图谱（架构 §7.1 / 测试矩阵 §8.2）
// ================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

/** 模拟 KV 与图谱仓储；每个测试前清空，避免污染真实 schema。 */
const storageState = vi.hoisted(() => ({
  kv: new Map<string, unknown>(),
  graph: null as unknown,
}))

vi.mock('../../../engine/storage/kv', () => ({
  getKV: (key: string, defaultValue: unknown) =>
    storageState.kv.has(key) ? storageState.kv.get(key) : defaultValue,
  setKV: (key: string, value: unknown) => {
    storageState.kv.set(key, value)
  },
  removeKV: (key: string) => {
    storageState.kv.delete(key)
  },
}))

vi.mock('../../../engine/storage/motivation-graph', () => ({
  getGraph: () =>
    (storageState.graph ?? {
      nodes: [],
      edges: [],
      events: [],
      snapshots: [],
      topologyVersion: 0,
      dormancyDays: 90,
    }) as MotivationGraphData,
  setGraph: (graph: MotivationGraphData) => {
    storageState.graph = graph
  },
}))

import type { Goal } from '../../goal/types'
import { addNode } from '../graph-mutations'
import {
  backupBeforeMigration,
  MIGRATION_BACKUP_KEY,
  migrateGoalsToGraph,
  rollbackMigration,
} from '../migration'
import {
  createEmptyGraph,
  EDGE_KINDS,
  NODE_KINDS,
  type GoalNode,
  type MotivationGraphData,
} from '../types'

const T0 = '2026-01-01T00:00:00.000Z'
const T1 = '2026-01-02T00:00:00.000Z'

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

beforeEach(() => {
  storageState.kv.clear()
  storageState.graph = null
})

describe('migrateGoalsToGraph', () => {
  it('三层级 Goal 链 → 3 个 GoalNode + 2 条待确认迁移支撑边', () => {
    const original = createEmptyGraph()
    const goals = chain()
    const result = migrateGoalsToGraph(goals, original)

    expect(result.nodesAdded).toBe(3)
    expect(result.edgesAdded).toBe(2)
    expect(result.skipped).toBe(0)
    expect(original.nodes.length).toBe(0)
    expect(goals.map((goal) => goal.id)).toEqual(['v1', 't1', 'p1'])

    expect(result.graph.nodes.map((node) => node.id)).toEqual([
      'goal_migrated:v1',
      'goal_migrated:t1',
      'goal_migrated:p1',
    ])
    expect(result.graph.nodes.every((node) => node.kind === 'goal')).toBe(true)
    expect(result.graph.edges).toHaveLength(2)
    expect(result.graph.edges[0]).toMatchObject({
      from: 'goal_migrated:t1',
      to: 'goal_migrated:v1',
      kind: 'support_migrated',
      pendingConfirm: true,
    })
    expect(result.graph.edges[1]).toMatchObject({
      from: 'goal_migrated:p1',
      to: 'goal_migrated:t1',
      kind: 'support_migrated',
      pendingConfirm: true,
    })
    // addNode 不 bump 拓扑；两条 addEdge 各 bump 一次。
    expect(result.graph.topologyVersion).toBe(2)
    expect(result.graph.events).toHaveLength(5)
  })

  it('幂等：第二次迁移零新增，不追加事件、不 bump 拓扑', () => {
    const goals = chain()
    const first = migrateGoalsToGraph(goals, createEmptyGraph())
    const second = migrateGoalsToGraph(goals, first.graph)

    expect(second.nodesAdded).toBe(0)
    expect(second.edgesAdded).toBe(0)
    // 三条重复 Goal 各计 1 次跳过；整条已跳过时不再重复计它的边。
    expect(second.skipped).toBe(3)
    expect(second.graph.nodes).toHaveLength(first.graph.nodes.length)
    expect(second.graph.edges).toHaveLength(first.graph.edges.length)
    expect(second.graph.events).toHaveLength(first.graph.events.length)
    expect(second.graph.topologyVersion).toBe(first.graph.topologyVersion)
  })

  it('dormant 状态写入历史标记，原 goals 数组不被修改', () => {
    const goals = [makeGoal('d1', { status: 'dormant' }), makeGoal('g1')]
    const before = JSON.parse(JSON.stringify(goals)) as Goal[]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())

    const dormant = result.graph.nodes.find((n) => n.id === 'goal_migrated:d1') as GoalNode
    const normal = result.graph.nodes.find((n) => n.id === 'goal_migrated:g1') as GoalNode
    expect(dormant.migratedFromStatus).toBe('dormant')
    expect(normal.migratedFromStatus).toBeUndefined()
    expect(goals).toEqual(before)
  })

  it('多父：两个 plan 指向同一 target → 2 条支撑边，无 conflict / calibrate', () => {
    const goals = [
      makeGoal('t', { tier: 'target' }),
      makeGoal('p1', { parentId: 't' }),
      makeGoal('p2', { parentId: 't' }),
    ]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())

    expect(result.edgesAdded).toBe(2)
    expect(result.graph.edges.map((edge) => edge.to)).toEqual([
      'goal_migrated:t',
      'goal_migrated:t',
    ])
    expect(result.graph.edges.every((edge) => edge.kind === 'support_migrated')).toBe(true)
    expect(result.graph.edges.some((edge) => edge.kind === 'conflict' || edge.kind === 'calibrate')).toBe(false)
  })

  it('父 Goal 不在本批 → 跳过该边，不崩', () => {
    const result = migrateGoalsToGraph([makeGoal('p', { parentId: 'ghost' })], createEmptyGraph())

    expect(result.nodesAdded).toBe(1)
    expect(result.edgesAdded).toBe(0)
    expect(result.skipped).toBe(1)
    expect(result.graph.edges).toHaveLength(0)
  })

  it('脏数据：空 id / 自环 / 重复 id 去重且不崩', () => {
    const goals = [
      makeGoal(''),
      makeGoal('a', { parentId: 'a' }),
      makeGoal('a', { parentId: 'b' }),
      makeGoal('b'),
    ]
    const result = migrateGoalsToGraph(goals, createEmptyGraph())

    expect(result.nodesAdded).toBe(2)
    expect(result.edgesAdded).toBe(0)
    expect(result.skipped).toBe(3)
    expect(result.graph.nodes.map((node) => node.id)).toEqual([
      'goal_migrated:a',
      'goal_migrated:b',
    ])
    const sources = result.graph.nodes
      .filter((node): node is GoalNode => node.kind === 'goal')
      .map((node) => node.sourceGoalId)
    expect(new Set(sources).size).toBe(2)
  })
})

describe('备份与回滚', () => {
  it('备份 → 迁移 → 回滚恢复原图并清除备份键；无备份不崩', () => {
    const original = createEmptyGraph()
    original.topologyVersion = 3
    const pre: GoalNode = { id: 'pre', kind: 'goal', title: '既有', createdAt: T0, updatedAt: T1 }
    original.nodes.push(pre)

    backupBeforeMigration(original)
    const stored = storageState.kv.get(MIGRATION_BACKUP_KEY)
    expect(typeof stored).toBe('string')
    expect(JSON.parse(stored as string)).toEqual(original)

    const migrated = migrateGoalsToGraph(chain(), original)
    expect(original.topologyVersion).toBe(3)
    expect(JSON.parse(stored as string)).toEqual(original)

    storageState.graph = migrated.graph
    const rolled = rollbackMigration()
    expect(rolled.restored).toBe(true)
    expect(rolled.graph).toEqual(original)
    expect(storageState.kv.has(MIGRATION_BACKUP_KEY)).toBe(false)
    expect(storageState.graph).toEqual(original)

    const none = rollbackMigration()
    expect(none.restored).toBe(false)
    expect(none.graph).toEqual(original)
  })

  it('已迁移图上重复备份不覆盖首次备份', () => {
    const original = createEmptyGraph()
    backupBeforeMigration(original)
    const firstBackup = storageState.kv.get(MIGRATION_BACKUP_KEY)

    const migrated = migrateGoalsToGraph(chain(), original)
    backupBeforeMigration(migrated.graph)
    expect(storageState.kv.get(MIGRATION_BACKUP_KEY)).toBe(firstBackup)
  })
})

describe('白名单与类型兼容', () => {
  it('迁移产出的节点 / 边 kind 均在白名单内', () => {
    const result = migrateGoalsToGraph(chain(), createEmptyGraph())

    for (const node of result.graph.nodes) expect(NODE_KINDS).toContain(node.kind)
    for (const edge of result.graph.edges) expect(EDGE_KINDS).toContain(edge.kind)
  })

  it('types.ts 新增可选字段不破坏既有 GoalNode 用法', () => {
    const plain: GoalNode = {
      id: 'plain',
      kind: 'goal',
      title: 'x',
      createdAt: T0,
      updatedAt: T1,
    }
    const graph = addNode(createEmptyGraph(), plain)
    expect(graph.nodes[0]).toEqual(plain)
  })
})
