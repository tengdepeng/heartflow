// ============================================================
// 动机图谱 · 单一查询层独立验证（QA / 严过关）
// ============================================================
// 独立夹具：验证四视图是否真的共享同一快照、derive 是否零落库、
// metrics 是否复用纯函数而非重复实现。

import { describe, it, expect } from 'vitest'
import { createMotivationQuery, isSparseGraph } from '../query'
import { fragility, isAspirationDormant, nourishment, tension } from '../metrics'
import {
  createEmptyGraph,
  DERIVABLE_EDGE_KINDS,
  type AspirationNode,
  type ExternalNode,
  type GraphEdge,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

const NOW = new Date('2026-07-20T00:00:00.000Z')
const T = '2026-07-15T00:00:00.000Z'
const OLD = '2025-06-01T00:00:00.000Z'

function n(id: string, kind: MotivationNode['kind'], extra: Partial<MotivationNode> = {}): MotivationNode {
  return { id, kind, title: id, createdAt: T, updatedAt: T, ...extra } as MotivationNode
}
function e(id: string, from: string, to: string, kind: GraphEdge['kind'], weight?: number): GraphEdge {
  const edge: GraphEdge = { id, from, to, kind, createdAt: T }
  if (weight !== undefined) edge.weight = weight
  return edge
}

function build(version: number, supportWeight = 1): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.topologyVersion = version
  graph.nodes = [
    n('aspA', 'aspiration', { weight: 0.8 }),
    n('aspB', 'aspiration', { weight: 0.2 }),
    n('goal1', 'goal'),
    n('goal2', 'goal'),
    n('ref1', 'action_ref', { ref: { source: 'manual', recordId: 'rec1', occurredAt: T, amount: 2, unit: 'min' } }),
    n('ref2', 'action_ref', { ref: { source: 'manual', recordId: 'rec2', occurredAt: T, amount: 1, unit: 'min' } }),
    n('extX', 'external', { controllability: 'uncontrollable', alternatives: 'none', concentration: 0.93, role: 'obstacle' }),
    n('trade1', 'tradeoff', { conflictEdgeId: 'conf1', favoredNodeId: 'aspA' }),
  ]
  graph.edges = [
    e('sup1', 'ref1', 'goal1', 'support', supportWeight),
    e('sup2', 'ref2', 'goal1', 'support'),
    e('sup3', 'goal1', 'aspA', 'support'),
    e('sup4', 'goal2', 'aspB', 'support'),
    e('sup5', 'goal1', 'goal2', 'support'),
    e('conf1', 'aspA', 'aspB', 'conflict'),
    e('cal1', 'extX', 'goal1', 'calibrate'),
  ]
  return graph
}

describe('MotivationQuery · 快照同源', () => {
  it('边权与 topologyVersion 变化后，四视图的 edges 快照同步且彼此完全一致', () => {
    const before = createMotivationQuery(build(21, 1), NOW)
    const afterGraph = build(22, 5)
    const after = createMotivationQuery(afterGraph, NOW)
    const views = [after.valueView(), after.planView(), after.growthView(), after.conflictView()]

    for (const view of views) {
      expect(view.topologyVersion).toBe(22)
      expect(view.edges.find((item) => item.id === 'sup1')?.weight).toBe(5)
      expect(view.edges).toHaveLength(afterGraph.edges.length)
      expect(view.statisticsVisible).toBe(true)
    }
    // 四视图不能有各自缓存的不同快照
    for (const view of views.slice(1)) expect(view.edges).toEqual(views[0].edges)
    expect(before.valueView().edges.find((item) => item.id === 'sup1')?.weight).toBe(1)
    expect(before.valueView().topologyVersion).toBe(21)
  })

  it('投影是副本：改投影不污染入参，也不污染其他视图', () => {
    const graph = build(21)
    const query = createMotivationQuery(graph, NOW)
    const first = query.valueView()
    first.edges[0].weight = -99
    first.nodes[0].title = 'tampered'
    expect(graph.edges[0].weight).toBe(1)
    expect(graph.nodes[0].title).toBe('aspA')
    expect(query.conflictView().edges[0].weight).toBe(1)
  })
})

describe('MotivationQuery · 推导边零落库', () => {
  it('derive 前后 graph.edges 不变，四种 kind 全部 derived:true', () => {
    const graph = build(21)
    const query = createMotivationQuery(graph, NOW)
    const before = graph.edges.length
    const beforeIds = graph.edges.map((item) => item.id).sort()

    for (const kind of DERIVABLE_EDGE_KINDS) {
      const derived = query.derive(kind)
      expect(graph.edges).toHaveLength(before)
      expect(graph.edges.map((item) => item.id).sort()).toEqual(beforeIds)
      expect(graph.edges.some((item) => (item.kind as string) === kind)).toBe(false)
      for (const item of derived) {
        expect(item.derived).toBe(true)
        expect(item.kind).toBe(kind)
        expect(item.createdAt).toBe('')
        expect(item.id.startsWith(`derive:${kind}:`)).toBe(true)
      }
    }
    expect(query.derive('indirect_support').length).toBeGreaterThan(0)
    expect(query.derive('fragility').length).toBeGreaterThan(0)
  })

  it('conflictView 的潜在冲突边不写回图谱', () => {
    const graph = build(21)
    const query = createMotivationQuery(graph, NOW)
    const before = graph.edges.length
    const view = query.conflictView()
    expect(view.potentialConflicts).toEqual(query.derive('potential_conflict'))
    expect(graph.edges).toHaveLength(before)
  })
})

describe('MotivationQuery · 指标唯一出口', () => {
  it('沉寂志向返回 dormant；外部与志向指标与纯函数逐字段一致', () => {
    const graph = build(21)
    const dormant = n('dormantA', 'aspiration', { weight: 1, createdAt: OLD, updatedAt: OLD }) as AspirationNode
    graph.nodes.push(dormant)
    const query = createMotivationQuery(graph, NOW)

    expect(isAspirationDormant(graph, 'dormantA', NOW)).toBe(true)
    expect(query.metrics('dormantA').band).toBe('dormant')
    expect(query.metrics('dormantA').basisTopologyVersion).toBe(21)

    expect(query.metrics('goal1')).toEqual(nourishment(graph, 'goal1', undefined, NOW))
    expect(query.metrics('extX')).toEqual(fragility(graph.nodes.find((item) => item.id === 'extX') as ExternalNode, graph))
    expect(query.growthView().metrics.find((item) => item.id === 'goal1')?.metric).toEqual(query.metrics('goal1'))
    expect(query.conflictView().tension).toEqual(tension(graph, NOW))
    expect(() => query.metrics('not-exist')).toThrow()
  })

  it('稀疏图 statisticsVisible=false 但清单完整返回', () => {
    const sparse = createEmptyGraph()
    sparse.nodes = [
      n('aspA', 'aspiration', { weight: 0.5 }),
      n('goal1', 'goal'),
      n('ref1', 'action_ref', { ref: { source: 'manual', recordId: 'r', occurredAt: T, amount: 1, unit: 'min' } }),
    ]
    sparse.edges = [e('sup1', 'ref1', 'goal1', 'support'), e('sup3', 'goal1', 'aspA', 'support')]
    expect(isSparseGraph(sparse)).toBe(true)

    const query = createMotivationQuery(sparse, NOW)
    for (const view of [query.valueView(), query.planView(), query.growthView(), query.conflictView()]) {
      expect(view.statisticsVisible).toBe(false)
      expect(view.nodes).toHaveLength(3)
      expect(view.edges).toHaveLength(2)
    }
    expect(query.planView().chains).toHaveLength(1)
    expect(query.valueView().aspirations).toHaveLength(1)
    expect(query.growthView().metrics).toHaveLength(3)
  })
})
