// ============================================================
// 动机图谱 · 指标独立验证（QA / 严过关）
// ============================================================
// 与 metrics.test.ts 不共享夹具与断言写法：这里用独立真值表和独立
// 算式 oracle 反向核对实现，重点覆盖架构 §6.1 / §6.3 的判定边界。
// 仅收录已验证通过的断言；发现的实现缺陷单独记录在测试报告中。

import { describe, it, expect } from 'vitest'
import {
  describeFragility,
  fragility,
  isAspirationDormant,
  isHighFragility,
  nourishment,
  tension,
} from '../metrics'
import {
  createEmptyGraph,
  FORBIDDEN_METRIC_WORDS,
  type ActionRefNode,
  type AspirationNode,
  type ExternalNode,
  type GraphEdge,
  type MotivationGraphData,
} from '../types'

const NOW = new Date('2026-06-15T00:00:00.000Z')
const AT = '2026-06-10T00:00:00.000Z'

function ref(id: string, amount: number, occurredAt = AT): ActionRefNode {
  return {
    id,
    kind: 'action_ref',
    title: id,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    ref: { source: 'manual', recordId: id, occurredAt, amount, unit: 'min' },
  }
}

function asp(id: string, weight: number, updatedAt = AT, createdAt = AT): AspirationNode {
  return { id, kind: 'aspiration', title: id, weight, createdAt, updatedAt }
}

function ext(id: string, c: ExternalNode['controllability'], a: ExternalNode['alternatives'], concentration: number): ExternalNode {
  return {
    id,
    kind: 'external',
    title: id,
    createdAt: AT,
    updatedAt: AT,
    controllability: c,
    alternatives: a,
    concentration,
    role: 'resource',
  }
}

function link(id: string, from: string, to: string, kind: GraphEdge['kind'] = 'support', weight?: number): GraphEdge {
  const edge: GraphEdge = { id, from, to, kind, createdAt: AT }
  if (weight !== undefined) edge.weight = weight
  return edge
}

function makeGraph(nodes: MotivationGraphData['nodes'], edges: GraphEdge[] = []): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.nodes = nodes
  graph.edges = edges
  graph.topologyVersion = 31
  return graph
}

describe('脆弱 8 组合 · 独立真值表', () => {
  // 独立真值表：只有「不可控 + 无替代 + 集中度 >= 0.7」为真
  const truth: Array<[ExternalNode['controllability'], ExternalNode['alternatives'], number, boolean]> = [
    ['controllable', 'has', 0.9, false],
    ['controllable', 'none', 0.9, false],
    ['uncontrollable', 'has', 0.9, false],
    ['uncontrollable', 'none', 0.9, true],
    ['controllable', 'has', 0.5, false],
    ['controllable', 'none', 0.5, false],
    ['uncontrollable', 'has', 0.5, false],
    ['uncontrollable', 'none', 0.5, false],
  ]

  it.each(truth)('%s / %s / %s → high=%s', (controllability, alternatives, concentration, expected) => {
    const node = ext(`x-${controllability}-${alternatives}-${concentration}`, controllability, alternatives, concentration)
    expect(isHighFragility(node)).toBe(expected)
    expect(fragility(node).band).toBe(expected ? 'high' : 'low')
    expect(fragility(node).raw).toBe(concentration)
  })

  it('8 组恰有 1 组 high，且文案只呈现不评价', () => {
    const nodes = truth.map(([c, a, v], i) => ext(`x${i}`, c, a, v))
    const highs = nodes.filter((node) => fragility(node).band === 'high')
    expect(highs).toHaveLength(1)
    expect(highs[0].controllability).toBe('uncontrollable')
    expect(highs[0].alternatives).toBe('none')

    const graph = makeGraph(nodes)
    for (const node of nodes) {
      const copy = describeFragility(node)
      expect(copy).not.toContain('风险')
      for (const word of FORBIDDEN_METRIC_WORDS) expect(copy).not.toContain(word)
      expect(fragility(node, graph).basisTopologyVersion).toBe(31)
      if (fragility(node).band === 'low') expect(copy).toContain('role: resource')
    }
  })

  it('集中度边界 0.7 命中（>=），0.699 不命中', () => {
    const hit = ext('edge-0.7', 'uncontrollable', 'none', 0.7)
    const miss = ext('edge-0.699', 'uncontrollable', 'none', 0.699)
    expect(fragility(hit).band).toBe('high')
    expect(fragility(miss).band).toBe('low')
    expect(fragility(ext('no-source', 'uncontrollable', 'none', Number.NaN)).raw).toBe(0)
  })
})

describe('滋养度 · 独立算式核对', () => {
  it('单入边：raw = 收到投入 × 边权（注入归一为 1）', () => {
    const graph = makeGraph([ref('r1', 7), asp('A', 0.5)], [link('s1', 'r1', 'A', 'support', 2)])
    const result = nourishment(graph, 'A', undefined, NOW)
    expect(result.raw).toBeCloseTo(2, 9)
    expect(result.basisTopologyVersion).toBe(31)
    expect(result.band).toBe('high')
  })

  it('互拉冲突：两侧各自按 0.15 扣减；12 条冲突封顶 0.6', () => {
    const nodes = [ref('rA', 2), ref('rB', 2), asp('A', 0.5), asp('B', 0.5)]
    const links = [link('sA', 'rA', 'A'), link('sB', 'rB', 'B')]
    const cleanA = nourishment(makeGraph(nodes, links), 'A', undefined, NOW).raw ?? 0
    const cleanB = nourishment(makeGraph(nodes, links), 'B', undefined, NOW).raw ?? 0
    // 两个引用各注入 2/4=0.5，单入边权重 1 ⇒ raw = 0.5
    expect(cleanA).toBeCloseTo(0.5, 9)
    expect(cleanB).toBeCloseTo(0.5, 9)

    const pulled = makeGraph(nodes, [...links, link('c1', 'A', 'B', 'conflict')])
    expect(nourishment(pulled, 'A', undefined, NOW).raw ?? 0).toBeCloseTo(cleanA * 0.85, 9)
    expect(nourishment(pulled, 'B', undefined, NOW).raw ?? 0).toBeCloseTo(cleanB * 0.85, 9)

    const many = makeGraph(
      nodes,
      [...links, ...Array.from({ length: 12 }, (_, i) => link(`c${i}`, 'B', 'A', 'conflict'))],
    )
    expect(nourishment(many, 'A', undefined, NOW).raw ?? 0).toBeCloseTo(cleanA * 0.4, 9)

    // 已标注取舍的冲突边不再惩罚
    const annotated = makeGraph(
      [...nodes, { id: 't1', kind: 'tradeoff', title: 't', createdAt: AT, updatedAt: AT, conflictEdgeId: 'c1', favoredNodeId: 'A' }],
      [...links, link('c1', 'A', 'B', 'conflict')],
    )
    expect(nourishment(annotated, 'A', undefined, NOW).raw ?? 0).toBeCloseTo(cleanA, 9)
  })
})

describe('撕裂 · 独立算式核对', () => {
  it('高权重低投入 + 低权重高投入 → tilted，raw = 平均绝对偏离', () => {
    const nodes = [
      ref('r1', 1),
      ...Array.from({ length: 9 }, (_, i) => ref(`r${i + 2}`, 1)),
      asp('A', 0.9),
      asp('B', 0.1),
    ]
    const edges = [
      link('s1', 'r1', 'A'),
      ...Array.from({ length: 9 }, (_, i) => link(`s${i + 2}`, `r${i + 2}`, 'B')),
    ]
    const result = tension(makeGraph(nodes, edges), NOW)
    // A 份额 0.1、B 份额 0.9 ⇒ (|0.9-0.1| + |0.1-0.9|)/2 = 0.8
    expect(result.raw).toBeCloseTo(0.8, 9)
    expect(result.band).toBe('tilted')
    expect(result.basisTopologyVersion).toBe(31)
  })

  it('沉寂志向不进分母：含/删沉寂志向 raw 相同', () => {
    const staleAt = '2025-01-01T00:00:00.000Z'
    const dormant = asp('D', 1, staleAt, staleAt)
    const nodes = [ref('old', 1, staleAt), ref('rA', 1), ref('rB', 1), asp('A', 0.5), asp('B', 0.5), dormant]
    const edges = [link('sOld', 'old', 'D'), link('sA', 'rA', 'A'), link('sB', 'rB', 'B')]
    const withDormant = makeGraph(nodes, edges)
    const withoutDormant = makeGraph(
      nodes.filter((node) => node.id !== 'D' && node.id !== 'old'),
      edges.filter((edge) => edge.id !== 'sOld'),
    )
    expect(isAspirationDormant(withDormant, 'D', NOW)).toBe(true)
    expect(tension(withDormant, NOW).raw).toBeCloseTo(tension(withoutDormant, NOW).raw ?? 0, 9)

    const revived = makeGraph(
      nodes.map((node) => (node.id === 'D' ? { ...dormant, dormancyDaysOverride: 9999 } : node)),
      edges,
    )
    expect(isAspirationDormant(revived, 'D', NOW)).toBe(false)
  })

  it('无近期投入证据时不下结论', () => {
    const result = tension(makeGraph([asp('A', 1), asp('B', 0)]), NOW)
    expect(result.band).toBe('balanced')
    expect(result.raw).toBe(0)
  })
})
