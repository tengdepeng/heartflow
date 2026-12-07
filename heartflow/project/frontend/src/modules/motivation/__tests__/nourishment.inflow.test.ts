// ============================================================
// 滋养度 · 入边真实流量回归（架构 §6.1 公式的边级口径）
// ============================================================
// 守恒传导只给节点级总量；不能按边权比例拆回，否则高权重空转边会
// 让 Σw²/Σw 掩盖真实的边流量分布。本文件用独立算式锁定正确口径。

import { describe, it, expect } from 'vitest'
import { nourishment, recentInvestmentDeltas } from '../metrics'
import { propagateInvestment } from '../propagation'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type GraphEdge,
  type MotivationGraphData,
} from '../types'

const NOW = new Date('2026-06-15T00:00:00.000Z')
const AT = '2026-06-10T00:00:00.000Z'

function ref(id: string, amount: number): ActionRefNode {
  return {
    id,
    kind: 'action_ref',
    title: id,
    createdAt: AT,
    updatedAt: AT,
    ref: { source: 'manual', recordId: id, occurredAt: AT, amount, unit: 'min' },
  }
}

function asp(id: string): AspirationNode {
  return { id, kind: 'aspiration', title: id, weight: 0.5, createdAt: AT, updatedAt: AT }
}

function link(id: string, from: string, to: string, weight?: number): GraphEdge {
  const edge: GraphEdge = { id, from, to, kind: 'support', createdAt: AT }
  if (weight !== undefined) edge.weight = weight
  return edge
}

function makeGraph(nodes: MotivationGraphData['nodes'], edges: GraphEdge[]): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.nodes = nodes
  graph.edges = edges
  graph.topologyVersion = 41
  return graph
}

describe('滋养度 · 逐边真实流量', () => {
  it('高权重空转边不抬高 band：amount 1 / 0.001，权重 0.01 / 1', () => {
    const graph = makeGraph(
      [ref('a1', 1), ref('a2', 0.001), asp('A')],
      [link('e1', 'a1', 'A', 0.01), link('e2', 'a2', 'A', 1)],
    )
    // 注入归一：a1 ≈ 0.999001，a2 ≈ 0.000999，均沿唯一出边流入 A
    const expected = (1 / 1.001) * 0.01 + (0.001 / 1.001) * 1
    const result = nourishment(graph, 'A', undefined, NOW)
    expect(expected).toBeCloseTo(0.010989010989, 9)
    expect(result.raw).toBeCloseTo(expected, 9)
    expect(result.band).toBe('low')
    expect(result.basisTopologyVersion).toBe(41)
  })

  it('第二组对照：amount 1 / 9，权重 1 / 3 → 2.8（而非 2.5）', () => {
    const graph = makeGraph(
      [ref('a1', 1), ref('a2', 9), asp('A')],
      [link('e1', 'a1', 'A', 1), link('e2', 'a2', 'A', 3)],
    )
    const result = nourishment(graph, 'A', undefined, NOW)
    expect(result.raw).toBeCloseTo(0.1 * 1 + 0.9 * 3, 9)
    expect(result.raw).toBeCloseTo(2.8, 9)
  })

  it('单入边口径不变：raw = 收到投入 × 边权', () => {
    const graph = makeGraph([ref('r1', 7), asp('A')], [link('e1', 'r1', 'A', 2)])
    expect(nourishment(graph, 'A', undefined, NOW).raw).toBeCloseTo(2, 9)
  })

  it('显式传入同一传导结果时不双重计数，与直接调用一致', () => {
    const graph = makeGraph(
      [ref('a1', 1), ref('a2', 9), ref('a3', 1), asp('A'), asp('B')],
      [link('e1', 'a1', 'A', 1), link('e2', 'a2', 'A', 3), link('e3', 'a3', 'B', 3)],
    )
    const basis = recentInvestmentDeltas(graph, NOW)
    const supplied = nourishment(graph, 'A', basis, NOW)
    const direct = nourishment(graph, 'A', undefined, NOW)
    expect(supplied).toEqual(direct)
    expect(supplied.raw).toBeCloseTo((1 / 11) * 1 + (9 / 11) * 3, 9)
  })

  it('传导停在入边上游时按上游出边份额分摊，不重复计总量', () => {
    const graph = makeGraph(
      [ref('a1', 1), asp('A'), asp('B')],
      [link('e1', 'a1', 'A', 1), link('e2', 'a1', 'B', 3)],
    )
    const stopped = propagateInvestment(graph, 'a1', 1, { maxDepth: 0 })
    expect(stopped.deltas.a1).toBeCloseTo(1, 9)
    expect(nourishment(graph, 'A', stopped, NOW).raw).toBeCloseTo(0.25, 9)
    expect(nourishment(graph, 'B', stopped, NOW).raw).toBeCloseTo(0.75 * 3, 9)
  })

  it('上游多出边 + 目标多入边时，节点级总量仍按真实入边流量分摊', () => {
    const graph = makeGraph(
      [ref('r1', 1), ref('r2', 1), ref('r3', 1), asp('A'), asp('B')],
      [
        link('e1', 'r1', 'A', 1),
        link('e2', 'r2', 'A', 1),
        link('e3', 'r2', 'B', 1),
        link('e4', 'r3', 'B', 1),
      ],
    )
    // r1 的 1/3 全给 A；r2 的 1/3 对半分给 A/B；r3 的 1/3 全给 B
    expect(nourishment(graph, 'A', undefined, NOW).raw).toBeCloseTo(1 / 3 + 1 / 6, 9)
    expect(nourishment(graph, 'B', undefined, NOW).raw).toBeCloseTo(1 / 6 + 1 / 3, 9)
  })
})
