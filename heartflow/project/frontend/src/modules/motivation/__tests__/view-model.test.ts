// ============================================================
// 四视图只读 UI 的数据契约测试
// 不测 Vue 渲染：证明 UI 消费的四个投影 + 回放摘要均真实可消费。
// ============================================================

import { describe, expect, it } from 'vitest'
import { createMotivationQuery } from '../query'
import { buildReplaySlices } from '../replay'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type GoalNode,
  type GraphEdge,
  type MotivationGraphData,
} from '../types'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const STAMP = '2026-02-25T00:00:00.000Z'

function aspiration(id: string, title: string): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title,
    weight: 0.6,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

function goal(id: string, title: string): GoalNode {
  return { id, kind: 'goal', title, createdAt: STAMP, updatedAt: STAMP }
}

function actionRef(id: string, title: string): ActionRefNode {
  return {
    id,
    kind: 'action_ref',
    title,
    createdAt: STAMP,
    updatedAt: STAMP,
    ref: {
      source: 'manual',
      recordId: id,
      occurredAt: STAMP,
      amount: 2,
      unit: 'min',
    },
  }
}

function support(id: string, from: string, to: string): GraphEdge {
  return { id, from, to, kind: 'support', createdAt: STAMP }
}

/** 1 志向 + 1 目标 + 1 行动引用，两条 support 组成完整链 */
function oneChainGraph(): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.topologyVersion = 3
  graph.nodes = [
    aspiration('a1', '写字的志向'),
    goal('g1', '每天写一段'),
    actionRef('r1', '写作 2 分钟'),
  ]
  graph.edges = [support('s1', 'r1', 'g1'), support('s2', 'g1', 'a1')]
  graph.events = [
    { seq: 1, at: STAMP, type: 'node_add', payload: {}, topologyVersion: 3 },
    { seq: 2, at: STAMP, type: 'node_add', payload: {}, topologyVersion: 3 },
    { seq: 3, at: STAMP, type: 'node_add', payload: {}, topologyVersion: 3 },
    { seq: 4, at: STAMP, type: 'weight_calibrate', payload: {}, topologyVersion: 3 },
  ]
  return graph
}

describe('UI 消费契约 · 四视图投影', () => {
  it('小图含 1 志向 + 1 目标 + 1 行动时四视图都有可呈现数据，且稀疏标记为 false', () => {
    const graph = oneChainGraph()
    const query = createMotivationQuery(graph, NOW)

    const value = query.valueView()
    expect(value.aspirations.map((node) => node.id)).toEqual(['a1'])
    expect(value.aspirationPairs).toEqual([])
    expect(value.statisticsVisible).toBe(false)

    const plan = query.planView()
    expect(plan.chains).toHaveLength(1)
    expect(plan.chains[0].aspirationId).toBe('a1')
    expect(plan.chains[0].goals.map((node) => node.id)).toEqual(['g1'])
    expect(plan.chains[0].actions.map((node) => node.id)).toEqual(['r1'])
    expect(plan.chains[0].actions[0].ref.unit).toBe('min')
    expect(plan.chains[0].actions[0].ref.amount).toBe(2)
    expect(plan.ungroundedAspirations).toEqual([])

    const growth = query.growthView()
    expect(growth.metrics).toHaveLength(3)
    expect(growth.metrics.map((item) => item.id)).toEqual(['a1', 'g1', 'r1'])
    expect(growth.metrics[1].metric.basisTopologyVersion).toBe(3)

    const conflict = query.conflictView()
    expect(conflict.conflicts).toEqual([])
    expect(conflict.potentialConflicts).toEqual([])
    expect(conflict.tension.band).toBeTypeOf('string')

    for (const view of [value, plan, growth, conflict]) {
      expect(view.statisticsVisible).toBe(false)
      expect(view.topologyVersion).toBe(3)
      expect(view.nodes).toHaveLength(3)
    }
  })

  it('节点与 support 边达到阈值后，四视图的 statisticsVisible 同时为真', () => {
    const graph = oneChainGraph()
    const extraGoals = ['g2', 'g3', 'g4', 'g5', 'g6']
    graph.nodes = [...graph.nodes, ...extraGoals.map((id) => goal(id, id))]
    graph.edges = [
      ...graph.edges,
      ...extraGoals.map((id, index) => support(`s${index + 3}`, id, 'a1')),
    ]
    expect(graph.nodes).toHaveLength(8)
    expect(graph.edges.length).toBe(7)

    const query = createMotivationQuery(graph, NOW)
    const views = [
      query.valueView(),
      query.planView(),
      query.growthView(),
      query.conflictView(),
    ]
    for (const view of views) expect(view.statisticsVisible).toBe(true)

    expect(query.growthView().metrics).toHaveLength(8)
    for (const item of query.growthView().metrics) {
      expect(item.metric.band).toBeTypeOf('string')
      expect(item.title.length).toBeGreaterThan(0)
    }
  })
})

describe('UI 消费契约 · 回放与推导', () => {
  it('buildReplaySlices 返回非空切片，摘要与拓扑版本可直接呈现', () => {
    const slices = buildReplaySlices(oneChainGraph())
    expect(slices.length).toBeGreaterThan(0)
    const current = slices[slices.length - 1]
    expect(current.topologyVersion).toBe(3)
    expect(current.summary).toContain('新增 3')
    expect(current.summary).toContain('校准 1')

    const emptySlices = buildReplaySlices(createEmptyGraph())
    expect(emptySlices).toHaveLength(1)
    expect(emptySlices[0].summary).toContain('暂无记录')
  })

  it('悬空志向与推导的潜在张力可按字段直接渲染，推导边不落库', () => {
    const graph = oneChainGraph()
    graph.nodes = [
      ...graph.nodes,
      aspiration('a2', '第二个志向'),
      aspiration('a3', '暂无目标的志向'),
      goal('g2', '共享目标'),
    ]
    graph.edges = [
      ...graph.edges,
      support('s3', 'g2', 'a1'),
      support('s4', 'g2', 'a2'),
    ]
    const query = createMotivationQuery(graph, NOW)

    expect(query.planView().ungroundedAspirations.map((node) => node.id)).toEqual(['a3'])
    expect(query.planView().chains.find((chain) => chain.aspirationId === 'a2')?.goals[0].id).toBe('g2')

    const derived = query.conflictView().potentialConflicts
    expect(derived).toHaveLength(1)
    expect(derived[0].kind).toBe('potential_conflict')
    expect(derived[0].derived).toBe(true)
    expect(derived[0].createdAt).toBe('')
    expect(derived[0].from).toBe('a1')
    expect(derived[0].to).toBe('a2')
    expect(derived[0].sourceEdgeIds).toContain('g2')
    expect(graph.edges.some((edge) => (edge.kind as string) === 'potential_conflict')).toBe(false)
  })
})
