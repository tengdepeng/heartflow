// ============================================================
// 滋养度 · 入边真实流量回归（架构 §6.1 公式的边级口径）
// ============================================================
// 节点级总量不能按边权比例拆回，否则高权重空转边会让 Σw²/Σw 掩盖真实的
// 边流量分布；传导算法现在逐边输出 edgeFlows，本文件用独立算式锁定正确口径。

import { describe, it, expect } from 'vitest'
import { nourishment, recentInvestmentDeltas, tension } from '../metrics'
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

function migrated(id: string, from: string, to: string, weight?: number): GraphEdge {
  const edge: GraphEdge = { id, from, to, kind: 'support_migrated', createdAt: AT }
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

// ============================================================
// 同一上游多条重边 · 截断法失真回归（边级流量根治）
// ============================================================
// 截断法删除目标其余入边时，会连同一上游的其它出边一起删掉（它们同样 to=A），
// 于是每条重边都被当成上游全量投入。下面用独立分流算式锁定正确值。
describe('滋养度 · 同上游重边不失真', () => {
  it('w=0.01 / 1 重边：raw≈0.990198 / high（截断法曾得 0.505 / mid）', () => {
    const graph = makeGraph(
      [ref('u', 1), asp('A')],
      [link('e1', 'u', 'A', 0.01), link('e2', 'u', 'A', 1)],
    )
    // 独立算式：u 的归一投入按 0.01 : 1 分流，各边再乘自身权重
    const expected = (0.01 / 1.01) * 0.01 + (1 / 1.01) * 1
    expect(expected).toBeCloseTo(0.99019801980198, 9)
    const result = nourishment(graph, 'A', undefined, NOW)
    expect(result.raw).toBeCloseTo(expected, 9)
    expect(result.band).toBe('high')
  })

  it('w=1 / 3 重边：raw=2.5（截断法曾得 2.0），且边流量各自守恒', () => {
    const graph = makeGraph(
      [ref('u', 1), asp('A')],
      [link('e1', 'u', 'A', 1), link('e2', 'u', 'A', 3)],
    )
    const expected = (1 / 4) * 1 + (3 / 4) * 3
    expect(expected).toBe(2.5)
    const basis = recentInvestmentDeltas(graph, NOW)
    expect(basis.edgeFlows?.e1).toBeCloseTo(1 / 4, 9)
    expect(basis.edgeFlows?.e2).toBeCloseTo(3 / 4, 9)
    expect((basis.edgeFlows?.e1 ?? 0) + (basis.edgeFlows?.e2 ?? 0)).toBeCloseTo(1, 9)
    expect(nourishment(graph, 'A', undefined, NOW).raw).toBeCloseTo(2.5, 9)
  })

  it('support + support_migrated 混合重边 w=1 / 3：raw=2.5', () => {
    const graph = makeGraph(
      [ref('u', 1), asp('A')],
      [link('e1', 'u', 'A', 1), migrated('e2', 'u', 'A', 3)],
    )
    const expected = (1 / 4) * 1 + (3 / 4) * 3
    expect(expected).toBe(2.5)
    const result = nourishment(graph, 'A', undefined, NOW)
    expect(result.raw).toBeCloseTo(2.5, 9)
    expect(result.band).toBe('high')
  })

  it('显式 propagationResult(maxDepth=0) 无边流量：回退口径仍为 2.5', () => {
    const graph = makeGraph(
      [ref('u', 1), asp('A')],
      [link('e1', 'u', 'A', 1), link('e2', 'u', 'A', 3)],
    )
    const stopped = propagateInvestment(graph, 'u', 1, { maxDepth: 0 })
    expect(stopped.deltas.u).toBeCloseTo(1, 9)
    expect(stopped.edgeFlows).toEqual({})
    // 回退独立算式：u 的 delta=1 按 1:3 份额分摊后各乘自身权重
    const expected = (1 / 4) * 1 + (3 / 4) * 3
    expect(nourishment(graph, 'A', stopped, NOW).raw).toBeCloseTo(expected, 9)
  })

  it('单入边行为不变：边流量等于注入量，raw = 注入 × 边权', () => {
    const graph = makeGraph([ref('u', 1), asp('A')], [link('solo', 'u', 'A', 2)])
    const propagated = propagateInvestment(graph, 'u', 1)
    expect(propagated.edgeFlows?.solo).toBeCloseTo(1, 9)
    expect(nourishment(graph, 'A', undefined, NOW).raw).toBeCloseTo(2, 9)
    expect(nourishment(graph, 'A', propagated, NOW).raw).toBeCloseTo(2, 9)
  })

  it('撕裂用节点级收到量：重边不改变份额，raw 与单入边对照图一致', () => {
    const nodes = [ref('u1', 1), ref('u2', 1), asp('A'), asp('B')]
    const heavy = makeGraph(
      nodes,
      [link('h1', 'u1', 'A', 0.01), link('h2', 'u1', 'A', 1), link('s2', 'u2', 'B', 1)],
    )
    const control = makeGraph(
      nodes,
      [link('s1', 'u1', 'A', 1), link('s2', 'u2', 'B', 1)],
    )
    // 两条重边仍把 u1 的全部 0.5 送到 A；不按边权乘，故份额仍为 0.5 / 0.5
    expect(tension(heavy, NOW).raw).toBeCloseTo(0, 9)
    expect(tension(heavy, NOW).band).toBe('balanced')
    expect(tension(heavy, NOW).raw).toBeCloseTo(tension(control, NOW).raw ?? 0, 9)
  })
})
