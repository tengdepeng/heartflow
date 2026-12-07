// ================================================================
// 三指标纯函数测试：滋养 / 撕裂 / 脆弱（架构 §6.1 / §6.3）
// ================================================================

import { describe, it, expect } from 'vitest'
import {
  DEFAULT_CONFLICT_PENALTY,
  INVESTMENT_WINDOW_DAYS,
  TENSION_TILT_THRESHOLD,
  describeFragility,
  fragility,
  isAspirationDormant,
  isHighFragility,
  nourishment,
  recentInvestmentDeltas,
  tension,
} from '../metrics'
import { propagateInvestment } from '../propagation'
import {
  createEmptyGraph,
  FORBIDDEN_METRIC_WORDS,
  type ActionRefNode,
  type AspirationNode,
  type ExternalNode,
  type GraphEdge,
  type MotivationGraphData,
} from '../types'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const stamp = (day: string): string => `${day}T00:00:00.000Z`

function aspiration(id: string, weight = 0.5, updatedAt = stamp('2026-02-20')): AspirationNode {
  return { id, kind: 'aspiration', title: id, weight, createdAt: stamp('2025-01-01'), updatedAt }
}

function action(id: string, occurredAt = stamp('2026-02-20'), amount = 1): ActionRefNode {
  return {
    id,
    kind: 'action_ref',
    title: id,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    ref: { source: 'manual', recordId: id, occurredAt, amount, unit: 'count' },
  }
}

function edge(id: string, from: string, to: string, kind: GraphEdge['kind'] = 'support', weight?: number): GraphEdge {
  const result: GraphEdge = { id, from, to, kind, createdAt: stamp('2026-02-20') }
  if (weight !== undefined) result.weight = weight
  return result
}

function graphOf(nodes: MotivationGraphData['nodes'], edges: GraphEdge[]): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.nodes = nodes
  graph.edges = edges
  graph.topologyVersion = 7
  return graph
}

describe('nourishment · 滋养度', () => {
  it('沿 support 入边按边权聚合，并可复用外部传入的守恒传导结果', () => {
    const graph = graphOf(
      [action('a1'), aspiration('A')],
      [edge('e1', 'a1', 'A', 'support', 2)],
    )
    const viaPropagation = propagateInvestment(graph, 'a1', 1)
    const direct = nourishment(graph, 'A', undefined, NOW)
    const supplied = nourishment(graph, 'A', viaPropagation, NOW)
    expect(direct.raw).toBeCloseTo(2, 9)
    expect(supplied).toEqual(direct)
    expect(direct.band).toBe('high')
    expect(direct.basisTopologyVersion).toBe(7)
  })

  it('未解决冲突使互拉的两个志向各自受损，惩罚上限 0.6', () => {
    const nodes = [action('a1'), aspiration('A'), aspiration('B')]
    const links = [edge('e1', 'a1', 'A'), edge('e2', 'a1', 'B')]
    const clean = graphOf(nodes, links)
    const rawCleanA = nourishment(clean, 'A', undefined, NOW).raw ?? 0
    const rawCleanB = nourishment(clean, 'B', undefined, NOW).raw ?? 0

    const conflicting = graphOf(nodes, [...links, edge('c1', 'A', 'B', 'conflict')])
    const rawHitA = nourishment(conflicting, 'A', undefined, NOW).raw ?? 0
    const rawHitB = nourishment(conflicting, 'B', undefined, NOW).raw ?? 0
    expect(rawHitA).toBeCloseTo(rawCleanA * (1 - DEFAULT_CONFLICT_PENALTY), 9)
    expect(rawHitB).toBeCloseTo(rawCleanB * (1 - DEFAULT_CONFLICT_PENALTY), 9)

    const manyConflicts = graphOf(
      nodes,
      [...links, ...Array.from({ length: 12 }, (_, i) => edge(`c${i}`, 'A', 'B', 'conflict'))],
    )
    const capped = nourishment(manyConflicts, 'A', undefined, NOW).raw ?? 0
    expect(capped).toBeCloseTo(rawCleanA * (1 - 0.6), 9)
  })

  it('近 30 天之外的行动引用不进入注入', () => {
    const staleTime = stamp('2025-01-01')
    const graph = graphOf(
      [action('old', staleTime), aspiration('A')],
      [edge('e1', 'old', 'A')],
    )
    expect(recentInvestmentDeltas(graph, NOW).injected).toBe(0)
    expect(nourishment(graph, 'A', undefined, NOW).raw).toBe(0)
    expect(INVESTMENT_WINDOW_DAYS).toBe(30)
  })
})

describe('tension · 撕裂', () => {
  it(' band 按偏离阈值切换，且只返回事实字段', () => {
    const nodes = [action('a1', stamp('2026-02-25'), 9), aspiration('A', 0.9), aspiration('B', 0.1)]
    const tiltedGraph = graphOf(nodes, [edge('e1', 'a1', 'A'), edge('e2', 'a1', 'B')])
    const tilted = tension(tiltedGraph, NOW)
    expect(tilted.raw).toBeCloseTo(0.4, 9)
    expect(tilted.band).toBe('tilted')
    expect(tilted.basisTopologyVersion).toBe(7)

    const extra = action('a2', stamp('2026-02-26'))
    const balancedGraph = graphOf(
      [...nodes, extra],
      [edge('e1', 'a1', 'A', 'support', 9), edge('e3', 'a2', 'B', 'support', 1)],
    )
    const balanced = tension(balancedGraph, NOW)
    expect(balanced.raw).toBeCloseTo(0, 9)
    expect(balanced.band).toBe('balanced')
    expect(TENSION_TILT_THRESHOLD).toBeGreaterThan(0)

    for (const result of [tilted, balanced]) {
      const keys = Object.keys(result)
      expect(keys.some((key) => /todo|reminder|suggestion/i.test(key))).toBe(false)
      for (const word of FORBIDDEN_METRIC_WORDS) {
        expect(JSON.stringify(result)).not.toContain(word)
      }
    }
  })

  it('沉寂志向不进入分母（含 dormancyDaysOverride）', () => {
    const oldRef = action('old', stamp('2025-10-01'))
    const activeRef = action('a1', stamp('2026-02-25'))
    const dormant = aspiration('D', 1, stamp('2025-10-01'))
    const nodes = [oldRef, activeRef, aspiration('A', 0.5), aspiration('B', 0.5), dormant]
    const links = [edge('old-e', 'old', 'D'), edge('e1', 'a1', 'A'), edge('e2', 'a1', 'B')]
    const withDormant = graphOf(nodes, links)
    const withoutDormant = graphOf(
      nodes.filter((node) => node.id !== 'D' && node.id !== 'old'),
      links.filter((link) => link.id !== 'old-e'),
    )
    expect(isAspirationDormant(withDormant, 'D', NOW)).toBe(true)
    expect(tension(withDormant, NOW).raw).toBeCloseTo(tension(withoutDormant, NOW).raw ?? 0, 9)

    const overridden = graphOf(
      nodes.map((node) =>
        node.id === 'D' ? { ...dormant, dormancyDaysOverride: 365 } : node,
      ),
      links,
    )
    expect(isAspirationDormant(overridden, 'D', NOW)).toBe(false)
  })

  it('无近期投入信号时不宣称倾斜', () => {
    const graph = graphOf([aspiration('A', 1)], [])
    const result = tension(graph, NOW)
    expect(result.band).toBe('balanced')
    expect(result.raw).toBe(0)
  })
})

describe('fragility · 脆弱', () => {
  it('8 组合全覆盖，仅 uncontrollable + none + concentration>=0.7 命中高', () => {
    const combos: ExternalNode[] = []
    for (const controllability of ['controllable', 'uncontrollable'] as const) {
      for (const alternatives of ['has', 'none'] as const) {
        for (const concentration of [0.5, 0.9]) {
          combos.push({
            id: `x-${controllability}-${alternatives}-${concentration}`,
            kind: 'external',
            title: '外部条件',
            createdAt: stamp('2026-01-01'),
            updatedAt: stamp('2026-02-20'),
            controllability,
            alternatives,
            concentration,
            role: 'resource',
          })
        }
      }
    }
    expect(combos).toHaveLength(8)
    const highs = combos.filter((node) => fragility(node).band === 'high')
    expect(highs).toHaveLength(1)
    expect(highs[0].controllability).toBe('uncontrollable')
    expect(highs[0].alternatives).toBe('none')
    expect(highs[0].concentration).toBeGreaterThanOrEqual(0.7)
    expect(isHighFragility(highs[0])).toBe(true)

    const graph = graphOf(combos, [])
    for (const node of combos) {
      expect(fragility(node, graph).basisTopologyVersion).toBe(7)
      expect(describeFragility(node)).not.toContain('风险')
      if (fragility(node).band === 'low') {
        expect(describeFragility(node)).toContain('resource')
      }
    }
  })
})
