// ================================================================
// 单一查询层测试：四视图同源 / 推导边不落库 / 指标唯一出口 / 稀疏隐藏
// ================================================================

import { describe, it, expect } from 'vitest'
import { createMotivationQuery, isSparseGraph } from '../query'
import { fragility, isAspirationDormant, nourishment, tension } from '../metrics'
import {
  createEmptyGraph,
  DERIVABLE_EDGE_KINDS,
  type ActionRefNode,
  type AspirationNode,
  type ExternalNode,
  type GraphEdge,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const stamp = (day: string): string => `${day}T00:00:00.000Z`

function node(id: string, kind: MotivationNode['kind'], extra: Partial<MotivationNode> = {}): MotivationNode {
  const base = {
    id,
    kind,
    title: id,
    createdAt: stamp('2026-01-01'),
    updatedAt: stamp('2026-02-25'),
  }
  return { ...base, ...extra } as MotivationNode
}

function edge(id: string, from: string, to: string, kind: GraphEdge['kind'] = 'support', weight?: number): GraphEdge {
  const result: GraphEdge = { id, from, to, kind, createdAt: stamp('2026-02-25') }
  if (weight !== undefined) result.weight = weight
  return result
}

function denseGraph(): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.topologyVersion = 12
  const nodes: MotivationNode[] = [
    node('a1', 'aspiration', { weight: 0.7 }),
    node('a2', 'aspiration', { weight: 0.3 }),
    node('g1', 'goal'),
    node('g2', 'goal'),
    node('x1', 'external', { controllability: 'uncontrollable', alternatives: 'none', concentration: 0.8, role: 'obstacle' }),
    node('ref1', 'action_ref', { ref: { source: 'manual', recordId: 'r1', occurredAt: stamp('2026-02-24'), amount: 1, unit: 'count' } }),
    node('ref2', 'action_ref', { ref: { source: 'manual', recordId: 'r2', occurredAt: stamp('2026-02-24'), amount: 1, unit: 'count' } }),
    node('t1', 'tradeoff', { conflictEdgeId: 'c1', favoredNodeId: 'a1' }),
    node('a3', 'aspiration', { weight: 0.4 }),
    node('a4', 'aspiration', { weight: 0.4 }),
    node('g3', 'goal'),
  ]
  const edges: GraphEdge[] = [
    edge('s1', 'g1', 'a1'),
    edge('s2', 'g2', 'a2'),
    edge('s3', 'ref1', 'g1'),
    edge('s4', 'ref2', 'g1'),
    edge('s5', 'ref2', 'g2'),
    edge('s6', 'g1', 'g2'),
    edge('c1', 'a1', 'a2', 'conflict'),
    edge('x1e', 'x1', 'g1', 'calibrate'),
    edge('s7', 'g3', 'a3'),
    edge('s8', 'g3', 'a4'),
  ]
  graph.nodes = nodes
  graph.edges = edges
  return graph
}

describe('MotivationQuery · 四视图同源', () => {
  it('改一条边后四视图投影同步变化', () => {
    const before = denseGraph()
    const changed: MotivationGraphData = {
      ...before,
      edges: before.edges.map((e) => (e.id === 's3' ? { ...e, weight: 9 } : e)),
    }
    const changedQuery = createMotivationQuery(changed, NOW)
    const views = [
      changedQuery.valueView(),
      changedQuery.planView(),
      changedQuery.growthView(),
      changedQuery.conflictView(),
    ]
    for (const view of views) {
      expect(view.edges.find((e) => e.id === 's3')?.weight).toBe(9)
      expect(view.edges).toHaveLength(changed.edges.length)
      expect(view.topologyVersion).toBe(12)
    }
    const beforeGrowth = createMotivationQuery(before, NOW).growthView()
    const afterGrowth = changedQuery.growthView()
    expect(afterGrowth.metrics.find((n) => n.id === 'g1')?.metric.raw).not.toEqual(
      beforeGrowth.metrics.find((n) => n.id === 'g1')?.metric.raw,
    )
    expect(changedQuery.planView().chains.find((c) => c.aspirationId === 'a1')?.edges.some((e) => e.id === 's3')).toBe(true)
    expect(changedQuery.conflictView().conflicts[0]?.edge.kind).toBe('conflict')
  })

  it('投影返回的是副本，视图改动不影响原图', () => {
    const graph = denseGraph()
    const query = createMotivationQuery(graph, NOW)
    const view = query.valueView()
    view.edges[0].weight = -1
    view.nodes[0].title = 'mutated'
    expect(graph.edges[0].weight).toBeUndefined()
    expect(graph.nodes[0].title).toBe('a1')
  })
})

describe('MotivationQuery · 推导边零落库', () => {
  it('四种推导边只返回计算结果，graph.edges 长度不变', () => {
    const graph = denseGraph()
    const query = createMotivationQuery(graph, NOW)
    const before = graph.edges.length
    for (const kind of DERIVABLE_EDGE_KINDS) {
      const derived = query.derive(kind)
      expect(graph.edges).toHaveLength(before)
      expect(graph.edges.some((e) => (e.kind as string) === kind)).toBe(false)
      for (const item of derived) {
        expect(item.kind).toBe(kind)
        expect(item.derived).toBe(true)
        expect(item.id.startsWith(`derive:${kind}:`)).toBe(true)
        expect(item.createdAt).toBe('')
      }
    }
    expect(query.derive('indirect_support').length).toBeGreaterThan(0)
    expect(query.derive('potential_conflict').length).toBe(1)
    expect(query.derive('risk').length).toBeGreaterThan(0)
    expect(query.derive('fragility').length).toBeGreaterThan(0)
  })
})

describe('MotivationQuery · 指标唯一出口与稀疏隐藏', () => {
  it('metrics 与纯函数结果一致，成长视图复用同一指标', () => {
    const graph = denseGraph()
    const query = createMotivationQuery(graph, NOW)
    expect(query.metrics('g1')).toEqual(nourishment(graph, 'g1', undefined, NOW))
    const external = graph.nodes.find((n) => n.id === 'x1') as ExternalNode
    expect(query.metrics('x1')).toEqual(fragility(external, graph))
    expect(query.metrics('g1')).toEqual(query.growthView().metrics.find((n) => n.id === 'g1')?.metric)
    expect(query.conflictView().tension).toEqual(tension(graph, NOW))
    expect(() => query.metrics('missing')).toThrow()
  })

  it('沉寂志向从 metrics 取 dormant，且被排除在撕裂分母外', () => {
    const graph = denseGraph()
    const dormant: AspirationNode = {
      id: 'dormant',
      kind: 'aspiration',
      title: 'dormant',
      weight: 0.99,
      createdAt: stamp('2025-01-01'),
      updatedAt: stamp('2025-01-01'),
    }
    graph.nodes = [...graph.nodes, dormant]
    const query = createMotivationQuery(graph, NOW)
    expect(isAspirationDormant(graph, 'dormant', NOW)).toBe(true)
    expect(query.metrics('dormant')).toEqual({ band: 'dormant', basisTopologyVersion: 12 })
  })

  it('稀疏图隐藏统计但清单照常返回', () => {
    const sparse = createEmptyGraph()
    sparse.nodes = [
      node('a1', 'aspiration', { weight: 0.5 }),
      node('g1', 'goal'),
      node('r1', 'action_ref', { ref: { source: 'manual', recordId: 'r1', occurredAt: stamp('2026-02-24'), amount: 1, unit: 'count' } }),
    ] as ActionRefNode[] | MotivationNode[]
    sparse.edges = [edge('s1', 'r1', 'g1'), edge('s2', 'g1', 'a1')]
    expect(isSparseGraph(sparse)).toBe(true)

    const query = createMotivationQuery(sparse, NOW)
    for (const view of [query.valueView(), query.planView(), query.growthView(), query.conflictView()]) {
      expect(view.statisticsVisible).toBe(false)
      expect(view.edges).toHaveLength(2)
      expect(view.nodes).toHaveLength(3)
    }
    expect(query.planView().chains).toHaveLength(1)
    expect(createMotivationQuery(denseGraph(), NOW).valueView().statisticsVisible).toBe(true)
  })
})
