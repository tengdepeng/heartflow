// ================================================================
// 守恒传导 · 属性测试 + 边界回归（R1，一票否决）
// ================================================================
// 不变量：对任意随机 DAG，注入 1 后 Σdelta == 1（容差 1e-9）。
// 随机种子固定，1000 组完全可复现；不依赖 fast-check 的 seed API。

import { describe, it, expect } from 'vitest'
import { propagateInvestment } from '../propagation'
import type { GraphEdge, MotivationGraphData, MotivationNode } from '../types'

type GraphInput = Pick<MotivationGraphData, 'nodes' | 'edges'>

const makeNode = (id: string): MotivationNode => ({
  id,
  kind: 'goal',
  title: id,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

let edgeSeq = 0
const makeEdge = (
  from: string,
  to: string,
  kind: GraphEdge['kind'] = 'support',
  weight?: number,
): GraphEdge => {
  const edge: GraphEdge = {
    id: `e${(edgeSeq += 1)}`,
    from,
    to,
    kind,
    createdAt: '2026-01-01T00:00:00.000Z',
  }
  if (weight !== undefined) edge.weight = weight
  return edge
}

const makeGraph = (ids: string[], edges: GraphEdge[]): GraphInput => ({
  nodes: ids.map(makeNode),
  edges,
})

/** 确定性线性同余 PRNG（固定种子 ⇒ 1000 组用例可复现） */
function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** 生成保证无环的随机图：边只从低索引指向高索引；出边 0–5；权重随机或缺失 */
function randomDag(rng: () => number): GraphInput {
  const count = 5 + Math.floor(rng() * 46) // 5–50 节点
  const ids = Array.from({ length: count }, (_, index) => `n${index}`)
  const edges: GraphEdge[] = []

  for (let i = 0; i < count; i += 1) {
    const degree = Math.floor(rng() * 6) // 0–5 条出边
    const candidates: number[] = []
    for (let j = i + 1; j < count; j += 1) candidates.push(j)

    for (let k = 0; k < degree && candidates.length > 0; k += 1) {
      const pick = Math.floor(rng() * candidates.length)
      const target = candidates[pick]
      candidates.splice(pick, 1)

      const roll = rng()
      let weight: number | undefined
      if (roll < 0.25) weight = undefined // 未填 → 1
      else if (roll < 0.35) weight = 0 // 0 → 1
      else if (roll < 0.45) weight = -rng() * 3 // 负 → 1
      else weight = 0.01 + rng() * 20 // 正常正权重
      edges.push(makeEdge(ids[i], ids[target], 'support', weight))
    }

    // 随机掺入非 support 边，验证它们绝不成为投入通道
    if (i + 1 < count && rng() < 0.3) {
      const offset = Math.floor(rng() * (count - i - 1))
      const kinds: GraphEdge['kind'][] = ['conflict', 'calibrate', 'replace']
      const kind = kinds[Math.floor(rng() * kinds.length)]
      edges.push(makeEdge(ids[i], ids[i + 1 + offset], kind))
    }
  }

  return makeGraph(ids, edges)
}

describe('propagateInvestment · 守恒属性（一票否决）', () => {
  it('1000 组固定种子随机 DAG：注入 1 ⇒ 全网增量守恒（1e-9）', () => {
    const rng = createRng(0x5eed1234)
    for (let run = 0; run < 1000; run += 1) {
      const graph = randomDag(rng)
      const source = `n${Math.floor(rng() * graph.nodes.length)}`
      const result = propagateInvestment(graph, source, 1)

      expect(result.injected, `第 ${run} 组：注入量`).toBe(1)
      expect(Number.isFinite(result.totalDistributed), `第 ${run} 组：总量非有限`).toBe(true)
      expect(Math.abs(result.totalDistributed - 1), `第 ${run} 组：守恒失败`).toBeLessThanOrEqual(1e-9)

      const values = Object.values(result.deltas)
      expect(values.every((delta) => Number.isFinite(delta) && delta > 0), `第 ${run} 组：delta 异常`).toBe(true)
      const deltaSum = values.reduce((sum, delta) => sum + delta, 0)
      expect(Math.abs(deltaSum - result.totalDistributed), `第 ${run} 组：Σdeltas 与总量不符`).toBeLessThanOrEqual(1e-12)
    }
  })
})

describe('propagateInvestment · 防双重计数回归', () => {
  it('一行动支撑 3 目标，其中 2 条路径汇入同一志向：只拿守恒份额', () => {
    const graph = makeGraph(
      ['act', 'g1', 'g2', 'g3', 'asp'],
      [
        makeEdge('act', 'g1'),
        makeEdge('act', 'g2'),
        makeEdge('act', 'g3'),
        makeEdge('g1', 'asp'),
        makeEdge('g2', 'asp'),
      ],
    )
    const result = propagateInvestment(graph, 'act', 1)

    expect(result.deltas.asp).toBeCloseTo(2 / 3, 12) // 不是 4/3（2 倍）
    expect(result.deltas.g3).toBeCloseTo(1 / 3, 12)
    expect(result.deltas.g1).toBeUndefined() // 中间节点不再重复计 delta
    expect(result.deltas.g2).toBeUndefined()
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('加权汇聚：入边份额按权重求和后仍守恒，不因多路径放大', () => {
    const graph = makeGraph(
      ['act', 'g1', 'g2', 'asp', 'leaf1', 'leaf2'],
      [
        makeEdge('act', 'g1', 'support', 1),
        makeEdge('act', 'g2', 'support', 1),
        makeEdge('g1', 'asp', 'support', 3),
        makeEdge('g1', 'leaf1', 'support', 1),
        makeEdge('g2', 'asp', 'support', 1),
        makeEdge('g2', 'leaf2', 'support', 3),
      ],
    )
    const result = propagateInvestment(graph, 'act', 1)
    // 0.5 × 3/4 + 0.5 × 1/4 = 0.5；两个叶子分别为 1/8 与 3/8
    expect(result.deltas.asp).toBeCloseTo(0.5, 12)
    expect(result.deltas.leaf1).toBeCloseTo(0.125, 12)
    expect(result.deltas.leaf2).toBeCloseTo(0.375, 12)
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })
})

describe('propagateInvestment · 边界用例', () => {
  it('空图：源节点不存在时安全返回，无 NaN', () => {
    const result = propagateInvestment(makeGraph([], []), 'missing', 1)
    expect(result.deltas).toEqual({})
    expect(result.totalDistributed).toBe(0)
    expect(Number.isNaN(result.totalDistributed)).toBe(false)
  })

  it('单节点：无异出边时投入落在自身', () => {
    const result = propagateInvestment(makeGraph(['solo'], []), 'solo', 7)
    expect(result.deltas.solo).toBeCloseTo(7, 12)
    expect(result.totalDistributed).toBeCloseTo(7, 12)
  })

  it('权重全未填 ⇒ 等价均分', () => {
    const graph = makeGraph(
      ['s', 'a', 'b', 'c'],
      [makeEdge('s', 'a'), makeEdge('s', 'b'), makeEdge('s', 'c')],
    )
    const result = propagateInvestment(graph, 's', 1)
    expect(result.deltas.a).toBeCloseTo(1 / 3, 12)
    expect(result.deltas.b).toBeCloseTo(1 / 3, 12)
    expect(result.deltas.c).toBeCloseTo(1 / 3, 12)
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('权重 0 / 负数归位为 1，与权重 1 等价均分', () => {
    const graph = makeGraph(
      ['s', 'a', 'b', 'c'],
      [
        makeEdge('s', 'a', 'support', 1),
        makeEdge('s', 'b', 'support', 0),
        makeEdge('s', 'c', 'support', -5),
      ],
    )
    const result = propagateInvestment(graph, 's', 3)
    expect(result.deltas.a).toBeCloseTo(1, 12)
    expect(result.deltas.b).toBeCloseTo(1, 12)
    expect(result.deltas.c).toBeCloseTo(1, 12)
    expect(result.totalDistributed).toBeCloseTo(3, 12)
  })

  it('重边：同一 from-to 两条 support 边各占一份权重', () => {
    const graph = makeGraph(['s', 't'], [makeEdge('s', 't'), makeEdge('s', 't')])
    const result = propagateInvestment(graph, 's', 1)
    expect(result.deltas.t).toBeCloseTo(1, 12)
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('环图：有限步内返回，无 NaN / Infinity，且不会爆炸', () => {
    const graph = makeGraph(
      ['a', 'b', 'c'],
      [makeEdge('a', 'b'), makeEdge('b', 'c'), makeEdge('c', 'b')],
    )
    const result = propagateInvestment(graph, 'a', 1)
    expect(Number.isFinite(result.totalDistributed)).toBe(true)
    expect(result.totalDistributed).toBeGreaterThan(0)
    expect(result.totalDistributed).toBeLessThanOrEqual(1 + 1e-9)
    for (const value of Object.values(result.deltas)) {
      expect(Number.isFinite(value)).toBe(true)
      expect(value).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it('自环：源指向自身时也能终止', () => {
    const result = propagateInvestment(makeGraph(['x'], [makeEdge('x', 'x')]), 'x', 1)
    expect(Number.isFinite(result.totalDistributed)).toBe(true)
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('只沿 support / support_migrated 传播，其他边不是投入通道', () => {
    const graph = makeGraph(
      ['s', 'sup', 'mig', 'conf', 'cal', 'rep'],
      [
        makeEdge('s', 'sup', 'support'),
        makeEdge('s', 'mig', 'support_migrated'),
        makeEdge('s', 'conf', 'conflict'),
        makeEdge('s', 'cal', 'calibrate'),
        makeEdge('s', 'rep', 'replace'),
      ],
    )
    const result = propagateInvestment(graph, 's', 1)
    expect(result.deltas.sup).toBeCloseTo(0.5, 12)
    expect(result.deltas.mig).toBeCloseTo(0.5, 12)
    expect(result.deltas.conf).toBeUndefined()
    expect(result.deltas.cal).toBeUndefined()
    expect(result.deltas.rep).toBeUndefined()
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('maxDepth=1：深度边界即终点，仍守恒', () => {
    const graph = makeGraph(
      ['s', 'a', 'b'],
      [makeEdge('s', 'a'), makeEdge('a', 'b')],
    )
    const result = propagateInvestment(graph, 's', 1, { maxDepth: 1 })
    expect(result.deltas.a).toBeCloseTo(1, 12)
    expect(result.deltas.b).toBeUndefined()
    expect(result.totalDistributed).toBeCloseTo(1, 12)
  })

  it('非正 / 非有限注入量：安全返回空结果', () => {
    const graph = makeGraph(['s', 'a'], [makeEdge('s', 'a')])
    for (const amount of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = propagateInvestment(graph, 's', amount)
      expect(result.deltas).toEqual({})
      expect(result.injected).toBe(0)
      expect(result.totalDistributed).toBe(0)
    }
  })
})
