// ================================================================
// 守恒传导 · 独立验证（QA 严过关，与工程师测试不同源）
// ================================================================
// 本文件不修改、不复用工程师的随机图生成器与断言逻辑：
//   - PRNG 用 xorshift32（工程师用 LCG）
//   - 图生成器自建「分层 DAG + 跨层跳边 + 重边 + 孤立节点 + 非法权重」
//   - 参考算法用「显式路径枚举 × 边份额连乘」（工程师实现是 Kahn 流传播）
// 用途：独立证明正确性或证伪。

import { describe, it, expect } from 'vitest'
import { propagateInvestment } from '../propagation'
import type { GraphEdge, MotivationGraphData, MotivationNode } from '../types'

type GraphInput = Pick<MotivationGraphData, 'nodes' | 'edges'>

const TS = '2026-01-01T00:00:00.000Z'

const makeNode = (id: string): MotivationNode => ({
  id,
  kind: 'goal',
  title: id,
  createdAt: TS,
  updatedAt: TS,
})

let edgeSeq = 0
const makeEdge = (
  from: string,
  to: string,
  weight?: number,
  kind: GraphEdge['kind'] = 'support',
): GraphEdge => {
  const result: GraphEdge = {
    id: `independent-e${(edgeSeq += 1)}`,
    from,
    to,
    kind,
    createdAt: TS,
  }
  if (weight !== undefined) result.weight = weight
  return result
}

const makeGraph = (ids: string[], edges: GraphEdge[]): GraphInput => ({
  nodes: ids.map(makeNode),
  edges,
})

/** xorshift32：与工程师的 LCG 完全不同源 */
function createRng(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9
  return () => {
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state / 4294967296
  }
}

// ----------------------------------------------------------------
// 独立参考算法：显式路径枚举
//   p(v) = Σ_{所有 source→v 路径 P} Π_{e∈P} (w_e / Σ_{e' out of from(e)} w_e')
//   delta(v) = amount × p(v)，仅对叶子（无 support 出边）成立。
// 与 Kahn 入度队列无任何共享逻辑。
// ----------------------------------------------------------------
interface RefOut {
  to: string
  weight: number
  fraction: number
}

function referenceDeltas(graph: GraphInput, source: string, amount: number): Record<string, number> {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const effective = (w: number | undefined): number =>
    w != null && Number.isFinite(w) && w > 0 ? w : 1

  const adjacency = new Map<string, RefOut[]>()
  for (const id of ids) adjacency.set(id, [])
  for (const e of graph.edges) {
    if (e.kind !== 'support' && e.kind !== 'support_migrated') continue
    if (!ids.has(e.from) || !ids.has(e.to)) continue
    const outs = adjacency.get(e.from)
    if (outs) outs.push({ to: e.to, weight: effective(e.weight), fraction: 0 })
  }

  // 归一化每个节点的出边份额
  for (const outs of adjacency.values()) {
    let sum = 0
    for (const o of outs) sum += o.weight
    for (const o of outs) o.fraction = o.weight / sum
  }

  // 迭代式 DFS 枚举全部路径（仅用于 DAG；成环图不用本 oracle）
  const arrival: Record<string, number> = Object.create(null) as Record<string, number>
  arrival[source] = 1 // 空路径
  interface Frame {
    id: string
    next: number
    product: number
  }
  const stack: Frame[] = [{ id: source, next: 0, product: 1 }]
  while (stack.length > 0) {
    const top = stack[stack.length - 1]
    const outs = adjacency.get(top.id) ?? []
    if (top.next >= outs.length) {
      stack.pop()
      continue
    }
    const out = outs[top.next]
    top.next += 1
    const product = top.product * out.fraction
    arrival[out.to] = (arrival[out.to] ?? 0) + product
    stack.push({ id: out.to, next: 0, product })
  }

  const deltas: Record<string, number> = Object.create(null) as Record<string, number>
  for (const [id, outs] of adjacency) {
    if (outs.length === 0) {
      const delta = (arrival[id] ?? 0) * amount
      if (delta > 0) deltas[id] = delta
    }
  }
  return deltas
}

/** 自建分层 DAG：菱形汇聚 / 钻石链 / 多层分叉再汇聚 / 长链+分支 / 孤立节点 */
function makeLayeredDag(rng: () => number, serial: number): GraphInput {
  const layerCount = 2 + Math.floor(rng() * 4) // 2..5 层
  const layers: string[][] = []
  const ids: string[] = []
  for (let layer = 0; layer < layerCount; layer += 1) {
    const size = layer === 0 ? 1 : 1 + Math.floor(rng() * 3)
    const row: string[] = []
    for (let k = 0; k < size; k += 1) {
      const id = `q${serial}_${layer}_${k}`
      row.push(id)
      ids.push(id)
    }
    layers.push(row)
  }
  // 孤立节点混入
  const isolated = Math.floor(rng() * 3)
  for (let i = 0; i < isolated; i += 1) ids.push(`q${serial}_iso${i}`)

  const edges: GraphEdge[] = []
  for (let layer = 0; layer < layerCount - 1; layer += 1) {
    for (const from of layers[layer]) {
      const targets: string[] = []
      // 主层边 + 跨层跳边（制造不同 BFS 深度的汇聚）
      for (let distance = 1; distance <= 2 && layer + distance < layerCount; distance += 1) {
        for (const to of layers[layer + distance]) {
          if (rng() < (distance === 1 ? 0.75 : 0.4)) targets.push(to)
        }
      }
      if (targets.length === 0 && rng() < 0.9) {
        const row = layers[layer + 1]
        targets.push(row[Math.floor(rng() * row.length)])
      }
      for (const to of targets) {
        const roll = rng()
        let weight: number | undefined
        if (roll < 0.2) weight = undefined // 未填 → 1
        else if (roll < 0.3) weight = 0 // 0 → 1
        else if (roll < 0.38) weight = -rng() * 7 // 负 → 1
        else if (roll < 0.44) weight = Number.NaN // NaN → 1
        else if (roll < 0.5) weight = Number.POSITIVE_INFINITY // Infinity → 1
        else weight = 0.05 + rng() * 9
        edges.push(makeEdge(from, to, weight))
        // 重边
        if (rng() < 0.1) edges.push(makeEdge(from, to, weight))
      }
    }
  }
  // 非 support 边混入（两个算法都必须忽略）
  if (rng() < 0.6) {
    edges.push(makeEdge(layers[0][0], ids[ids.length - 1], 999, 'conflict'))
  }
  return makeGraph(ids, edges)
}

// ================================================================
// 1. 独立 oracle 交叉验证（核心）
// ================================================================
describe('独立 oracle 交叉验证 · 路径枚举 vs Kahn 流传播', () => {
  it('360 组自建 DAG：逐节点 delta 误差 ≤ 1e-9，且守恒', () => {
    const rng = createRng(0x1a2b3c4d)
    const runs = 360
    let maxError = 0
    let comparedNodes = 0

    for (let run = 0; run < runs; run += 1) {
      const graph = makeLayeredDag(rng, run)
      const source = `q${run}_0_0`
      const amount = [1, 7.3, 0.001][run % 3]

      const actual = propagateInvestment(graph, source, amount)
      const expected = referenceDeltas(graph, source, amount)

      const keys = new Set([...Object.keys(actual.deltas), ...Object.keys(expected)])
      for (const key of keys) {
        const got = actual.deltas[key] ?? 0
        const want = expected[key] ?? 0
        const error = Math.abs(got - want)
        if (error > maxError) maxError = error
        comparedNodes += 1
        expect(
          error,
          `run=${run} node=${key} source=${source} amount=${amount} expected=${want} actual=${got}`,
        ).toBeLessThanOrEqual(1e-9)
      }

      expect(actual.injected, `run=${run} injected`).toBe(amount)
      expect(
        Math.abs(actual.totalDistributed - amount),
        `run=${run} totalDistributed=${actual.totalDistributed} amount=${amount}`,
      ).toBeLessThanOrEqual(1e-9)

      const sum = Object.values(actual.deltas).reduce((acc, value) => acc + value, 0)
      expect(Math.abs(sum - actual.totalDistributed), `run=${run} Σdeltas`).toBeLessThanOrEqual(1e-12)
    }

    // eslint-disable-next-line no-console
    console.log(`[independent-oracle] runs=${runs} comparedNodes=${comparedNodes} maxError=${maxError}`)
    expect(comparedNodes).toBeGreaterThan(360)
    expect(maxError).toBeLessThanOrEqual(1e-9)
  })
})

// ================================================================
// 2. 对抗用例（工程师测试盲区）
// ================================================================
describe('对抗用例 · 环 / 极端权重 / 深链 / 回指 source / null 原型', () => {
  it('DAG 多路径汇入环内汇聚点：有限、不双重放大、总量守恒', () => {
    // S→A, S→B, A→X, B→X（X 汇聚），X→Y→Z→X（环），X→L（出口叶子）
    const graph = makeGraph(
      ['S', 'A', 'B', 'X', 'Y', 'Z', 'L'],
      [
        makeEdge('S', 'A'),
        makeEdge('S', 'B'),
        makeEdge('A', 'X'),
        makeEdge('B', 'X'),
        makeEdge('X', 'Y'),
        makeEdge('Y', 'Z'),
        makeEdge('Z', 'X'),
        makeEdge('X', 'L'),
      ],
    )
    const result = propagateInvestment(graph, 'S', 1)
    // eslint-disable-next-line no-console
    console.log('[cycle-join] deltas=', JSON.stringify(result.deltas), 'total=', result.totalDistributed)
    expect(Number.isFinite(result.totalDistributed)).toBe(true)
    expect(Math.abs(result.totalDistributed - 1)).toBeLessThanOrEqual(1e-9)
    for (const value of Object.values(result.deltas)) {
      expect(Number.isFinite(value)).toBe(true)
      expect(value).toBeLessThanOrEqual(1 + 1e-9) // 无 2 倍放大
    }
    expect(result.deltas.X).toBeCloseTo(1, 12) // 两份入边份额在 X 一次性结算
    expect(result.deltas.L).toBeUndefined()
  })

  it('极端权重 1e12 / 1e-12 同节点出边：数值稳定、守恒', () => {
    const graph = makeGraph(
      ['s', 'a', 'b'],
      [makeEdge('s', 'a', 1e12), makeEdge('s', 'b', 1e-12)],
    )
    const result = propagateInvestment(graph, 's', 100)
    expect(Number.isFinite(result.deltas.a)).toBe(true)
    expect(Number.isFinite(result.deltas.b)).toBe(true)
    expect(result.deltas.a).toBeCloseTo(100, 9)
    expect(result.deltas.b).toBeGreaterThan(0)
    expect(Math.abs(result.totalDistributed - 100)).toBeLessThanOrEqual(1e-9)
  })

  it('200 层深链 + 第 50 层中途汇聚：无栈问题、精度守恒', () => {
    const ids = Array.from({ length: 200 }, (_, index) => `d${index}`)
    const edges: GraphEdge[] = []
    for (let i = 0; i < 199; i += 1) edges.push(makeEdge(`d${i}`, `d${i + 1}`))
    edges.push(makeEdge('d0', 'd50')) // 长链 + 直达分支在中途汇合
    const result = propagateInvestment(makeGraph(ids, edges), 'd0', 3)
    expect(Math.abs(result.totalDistributed - 3)).toBeLessThanOrEqual(1e-9)
    expect(result.deltas.d199).toBeCloseTo(3, 9)
    expect(Object.keys(result.deltas).length).toBe(1)
  })

  it('source 自身有入边（可达节点回指 source）：终止且守恒', () => {
    const graph = makeGraph(
      ['s', 'a', 'b'],
      [makeEdge('s', 'a'), makeEdge('a', 'b'), makeEdge('b', 's')],
    )
    const result = propagateInvestment(graph, 's', 2)
    expect(Number.isFinite(result.totalDistributed)).toBe(true)
    expect(Math.abs(result.totalDistributed - 2)).toBeLessThanOrEqual(1e-9)
    expect(result.deltas.s).toBeCloseTo(2, 12)
  })

  it('deltas 为 null 原型：JSON / spread 正常，但无 toString（互操作隐患留档）', () => {
    const result = propagateInvestment(makeGraph(['s', 'a'], [makeEdge('s', 'a')]), 's', 1)
    expect(Object.getPrototypeOf(result.deltas)).toBeNull()
    expect(JSON.stringify(result.deltas)).toBe('{"a":1}')
    expect({ ...result.deltas }).toEqual({ a: 1 })
    // 记录而非判失败：无原型对象没有 toString/valueOf，模板插值会抛 TypeError
    expect((result.deltas as Record<string, number> & { toString?: unknown }).toString).toBeUndefined()
    expect(() => `${result.deltas}`).toThrow(TypeError)
  })

  it('200 组随机 maxDepth（含环 + 汇聚 + 非整数深度）：守恒且不放大', () => {
    const rng = createRng(0x5a17c0de)
    const depths = [0, 1, 2, 3, 1.7, 10, Number.POSITIVE_INFINITY]
    for (let run = 0; run < 200; run += 1) {
      const serial = 1000 + run
      const graph = makeLayeredDag(rng, serial)
      const edges = [...graph.edges]
      const sourceNode = `q${serial}_0_0`
      // 一半用例追加回边，制造「DAG + 环」混合
      if (rng() < 0.5) {
        const last = graph.nodes[graph.nodes.length - 1]
        edges.push(makeEdge(last.id, sourceNode))
      }
      const maxDepth = depths[Math.floor(rng() * depths.length)]
      const result = propagateInvestment(
        { nodes: graph.nodes, edges },
        sourceNode,
        1,
        { maxDepth },
      )
      expect(Number.isFinite(result.totalDistributed), `run=${run} depth=${maxDepth} 非有限`).toBe(true)
      expect(Math.abs(result.totalDistributed - 1), `run=${run} depth=${maxDepth} total=${result.totalDistributed}`).toBeLessThanOrEqual(1e-9)
      for (const value of Object.values(result.deltas)) {
        expect(Number.isFinite(value)).toBe(true)
        expect(value).toBeLessThanOrEqual(1 + 1e-9)
      }
    }
  })

  // 回归守卫：两条有限权重 1e308 曾使 Σw = Infinity ⇒ 份额 = amount×w/Infinity = 0
  // ⇒ deltas 为空 ⇒ totalDistributed = 0 ≠ injected = 1（守恒契约违背，已由权重归一化修复）。
  // 保留极端值用例，防止后来人改回「先乘权重再除权重和」的写法重新引入溢出。
  it('回归守卫：Σw 浮点溢出（两条 1e308 权重边）仍守恒', () => {
    const graph = makeGraph(
      ['s', 'a', 'b'],
      [makeEdge('s', 'a', 1e308), makeEdge('s', 'b', 1e308)],
    )
    const result = propagateInvestment(graph, 's', 1)
    // eslint-disable-next-line no-console
    console.log(
      '[overflow-probe] deltas=',
      JSON.stringify(result.deltas),
      'injected=',
      result.injected,
      'totalDistributed=',
      result.totalDistributed,
    )
    expect(Number.isFinite(result.totalDistributed)).toBe(true)
    expect(Math.abs(result.totalDistributed - 1)).toBeLessThanOrEqual(1e-9)
  })
})
