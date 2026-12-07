// ================================================================
// 边级流量 edgeFlows · 独立证伪套件（QA 回归资产）
// ================================================================
// 独立性：自建 xorshift32 PRNG + 显式路径枚举 oracle（与实现的 Kahn 队列不同源），
// 以及不复用已提交测试的图构造器与断言算式。目标是证伪，不是复述。

import { describe, it, expect } from 'vitest'
import { nourishment, recentInvestmentDeltas } from '../metrics'
import { propagateInvestment, type PropagationResult } from '../propagation'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type GraphEdge,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

type GraphInput = Pick<MotivationGraphData, 'nodes' | 'edges'>
const TS = '2026-01-01T00:00:00.000Z'
const NOW = new Date('2026-06-15T00:00:00.000Z')
const AT = '2026-06-10T00:00:00.000Z'

const qaNode = (id: string): MotivationNode => ({
  id, kind: 'goal', title: id, createdAt: TS, updatedAt: TS,
})
let seq = 0
const qaEdge = (
  from: string, to: string, weight?: number, kind: GraphEdge['kind'] = 'support',
): GraphEdge => {
  const e: GraphEdge = { id: `qa${(seq += 1)}`, from, to, kind, createdAt: TS }
  if (weight !== undefined) e.weight = weight
  return e
}
const qaGraph = (ids: string[], edges: GraphEdge[]): GraphInput => ({
  nodes: ids.map(qaNode), edges,
})

const qaRef = (id: string, amount: number): ActionRefNode => ({
  id, kind: 'action_ref', title: id, createdAt: AT, updatedAt: AT,
  ref: { source: 'manual', recordId: id, occurredAt: AT, amount, unit: 'min' },
})
const qaAsp = (id: string, weight = 0.5): AspirationNode => ({
  id, kind: 'aspiration', title: id, weight, createdAt: AT, updatedAt: AT,
})
const qaFull = (nodes: MotivationNode[], edges: GraphEdge[]): MotivationGraphData => {
  const g = createEmptyGraph()
  g.nodes = nodes
  g.edges = edges
  g.topologyVersion = 77
  return g
}

/** 有效权重（独立实现） */
const ew = (e: GraphEdge): number =>
  e.weight != null && Number.isFinite(e.weight) && e.weight > 0 ? e.weight : 1

/** xorshift32 PRNG（与实现方 LCG 不同源） */
function rng32(seed: number): () => number {
  let s = seed >>> 0 || 0x1234567
  return () => {
    s ^= s << 13; s >>>= 0
    s ^= s >>> 17
    s ^= s << 5; s >>>= 0
    return s / 4294967296
  }
}

// ----------------------------------------------------------------
// 独立 edgeFlows oracle：DAG 上按「到达质量 × 该边份额」逐边计算。
// arrival[v] = Σ_{所有 source→v 路径} Π 路径上各边份额，用显式栈枚举路径。
// edgeFlow[e] = amount × arrival[from(e)] × (w_e / Σ_{from(e) 出边} w)
// ----------------------------------------------------------------
function oracleEdgeFlows(g: GraphInput, source: string, amount: number): Record<string, number> {
  const ids = new Set(g.nodes.map((n) => n.id))
  // 逐「边」建邻接并按权重归一化（重边各占一份）
  const adjW = new Map<string, Array<{ id: string; to: string; w: number; fraction: number }>>()
  for (const id of ids) adjW.set(id, [])
  for (const e of g.edges) {
    if (e.kind !== 'support' && e.kind !== 'support_migrated') continue
    if (!ids.has(e.from) || !ids.has(e.to)) continue
    adjW.get(e.from)?.push({ id: e.id, to: e.to, w: ew(e), fraction: 0 })
  }
  for (const [, outs] of adjW) {
    let sum = 0
    for (const o of outs) sum += o.w
    for (const o of outs) o.fraction = o.w / sum
  }

  const arrival: Record<string, number> = Object.create(null) as Record<string, number>
  arrival[source] = 1
  interface Frame { id: string; next: number; product: number }
  const stack: Frame[] = [{ id: source, next: 0, product: 1 }]
  while (stack.length > 0) {
    const top = stack[stack.length - 1]
    const outs = adjW.get(top.id) ?? []
    if (top.next >= outs.length) { stack.pop(); continue }
    const o = outs[top.next]
    top.next += 1
    const product = top.product * o.fraction
    arrival[o.to] = (arrival[o.to] ?? 0) + product
    stack.push({ id: o.to, next: 0, product })
  }

  const flows: Record<string, number> = Object.create(null) as Record<string, number>
  for (const [from, outs] of adjW) {
    for (const o of outs) {
      flows[o.id] = amount * (arrival[from] ?? 0) * o.fraction
    }
  }
  return flows
}

/** 自建分层 DAG：跨层跳边 + 重边 + 非法权重 + 非 support 边 */
function qaDag(rnd: () => number, serial: number): GraphInput {
  const layers: string[][] = []
  const ids: string[] = []
  const layerCount = 2 + Math.floor(rnd() * 3) // 2..4 层
  for (let L = 0; L < layerCount; L += 1) {
    const size = L === 0 ? 1 : 1 + Math.floor(rnd() * 2) // 每层 1..2
    const row: string[] = []
    for (let k = 0; k < size; k += 1) {
      const id = `z${serial}_${L}_${k}`
      row.push(id); ids.push(id)
    }
    layers.push(row)
  }
  const edges: GraphEdge[] = []
  for (let L = 0; L < layerCount - 1; L += 1) {
    for (const from of layers[L]) {
      for (let d = 1; d <= 2 && L + d < layerCount; d += 1) {
        for (const to of layers[L + d]) {
          if (rnd() >= (d === 1 ? 0.65 : 0.3)) continue
          const roll = rnd()
          let w: number | undefined
          if (roll < 0.2) w = undefined
          else if (roll < 0.3) w = 0
          else if (roll < 0.38) w = -rnd() * 5
          else if (roll < 0.44) w = Number.NaN
          else if (roll < 0.5) w = Number.POSITIVE_INFINITY
          else w = 0.05 + rnd() * 7
          edges.push(qaEdge(from, to, w))
          if (rnd() < 0.18) edges.push(qaEdge(from, to, w)) // 重边
        }
      }
    }
  }
  if (rnd() < 0.5) edges.push(qaEdge(layers[0][0], ids[ids.length - 1], 999, 'conflict'))
  return qaGraph(ids, edges)
}

/** 通用不变量：edgeFlows 无幽灵键 / 无非有限值 / 守恒 */
/** injections: 每个注入源的注入量；单源场景可直接传 number（默认注入到 nodes[0]） */
function assertFlowSanity(
  g: GraphInput,
  r: PropagationResult,
  injections: Record<string, number> | number,
  label: string,
): void {
  const flows = r.edgeFlows ?? {}
  const inject =
    typeof injections === 'number'
      ? { [g.nodes[0]?.id ?? '']: injections }
      : injections
  const validIds = new Set(g.edges.map((e) => e.id))
  for (const [id, v] of Object.entries(flows)) {
    expect(validIds.has(id), `${label} 幽灵边 key=${id}`).toBe(true)
    expect(Number.isFinite(v), `${label} 非有限 flow key=${id}=${v}`).toBe(true)
    expect(v, `${label} 负 flow key=${id}`).toBeGreaterThanOrEqual(0)
  }
  // 每个 processed 的非叶节点：出流之和 == 入流（源用注入量计）
  const ids = new Set(g.nodes.map((n) => n.id))
  const outById = new Map<string, GraphEdge[]>()
  for (const e of g.edges) {
    if ((e.kind !== 'support' && e.kind !== 'support_migrated') || !ids.has(e.from) || !ids.has(e.to)) continue
    const list = outById.get(e.from) ?? []
    list.push(e); outById.set(e.from, list)
  }
  for (const nodeId of ids) {
    const outs = outById.get(nodeId) ?? []
    if (outs.length === 0) continue
    const outSum = outs.reduce((a, e) => a + (flows[e.id] ?? 0), 0)
    if (outSum <= 0) continue // 该节点未被 Kahn 处理（环截断/深度边界）
    const inSum = g.edges
      .filter((e) => e.to === nodeId && (e.kind === 'support' || e.kind === 'support_migrated'))
      .reduce((a, e) => a + (flows[e.id] ?? 0), 0)
    const inflow = inSum + (inject[nodeId] ?? 0)
    expect(Math.abs(outSum - inflow), `${label} 节点 ${nodeId} 流量不守恒 out=${outSum} in=${inflow}`)
      .toBeLessThanOrEqual(1e-9)
  }
}

// ================================================================
// A. 重边复现转绿（必过，独立算式）
// ================================================================
describe('A · 重边复现转绿', () => {
  it('A1 同 u 重边 0.01/1 → raw≈0.990198 / high', () => {
    const g = qaFull([qaRef('u', 1), qaAsp('A')], [
      qaEdge('u', 'A', 0.01), qaEdge('u', 'A', 1),
    ])
    const expected = (0.01 / 1.01) * 0.01 + (1 / 1.01) * 1
    expect(expected).toBeCloseTo(0.9901980198019802, 9)
    const r = nourishment(g, 'A', undefined, NOW)
    expect(r.raw).toBeCloseTo(expected, 9)
    expect(r.band).toBe('high')
  })

  it('A2 同 u 重边 1/3 → raw=2.5', () => {
    const g = qaFull([qaRef('u', 1), qaAsp('A')], [
      qaEdge('u', 'A', 1), qaEdge('u', 'A', 3),
    ])
    expect(nourishment(g, 'A', undefined, NOW).raw).toBeCloseTo(2.5, 9)
  })

  it('A3 support + support_migrated 混合重边 1/3 → 2.5', () => {
    const g = qaFull([qaRef('u', 1), qaAsp('A')], [
      qaEdge('u', 'A', 1), qaEdge('u', 'A', 3, 'support_migrated'),
    ])
    expect(nourishment(g, 'A', undefined, NOW).raw).toBeCloseTo(2.5, 9)
  })

  it('A4 显式 maxDepth=0 回退 → 2.5 且 edgeFlows 为空', () => {
    const g = qaFull([qaRef('u', 1), qaAsp('A')], [
      qaEdge('u', 'A', 1), qaEdge('u', 'A', 3),
    ])
    const stopped = propagateInvestment(g, 'u', 1, { maxDepth: 0 })
    expect(stopped.edgeFlows).toEqual({})
    expect(nourishment(g, 'A', stopped, NOW).raw).toBeCloseTo(2.5, 9)
  })

  it('A5 单入边不变：注入 × 边权', () => {
    const g = qaFull([qaRef('u', 1), qaAsp('A')], [qaEdge('u', 'A', 2)])
    expect(nourishment(g, 'A', undefined, NOW).raw).toBeCloseTo(2, 9)
  })
})

// ================================================================
// B. edgeFlows 正确性证伪（核心）
// ================================================================
describe('B · edgeFlows 正确性证伪', () => {
  it('B1 400 组独立 DAG oracle：逐边 edgeFlows 误差 ≤ 1e-9 且守恒', () => {
    const rnd = rng32(0xC0FFEE)
    let maxErr = 0
    let compared = 0
    for (let run = 0; run < 400; run += 1) {
      const g = qaDag(rnd, run)
      const source = `z${run}_0_0`
      const amount = [1, 5.7, 0.003][run % 3]
      const actual = propagateInvestment(g, source, amount)
      const expected = oracleEdgeFlows(g, source, amount)
      const keys = new Set([...Object.keys(actual.edgeFlows ?? {}), ...Object.keys(expected)])
      for (const id of keys) {
        const got = actual.edgeFlows?.[id] ?? 0
        const want = expected[id] ?? 0
        const err = Math.abs(got - want)
        if (err > maxErr) maxErr = err
        compared += 1
        expect(err, `run=${run} edge=${id} got=${got} want=${want}`).toBeLessThanOrEqual(1e-9)
      }
      assertFlowSanity(g, actual, amount, `run=${run}`)
      expect(Math.abs(actual.totalDistributed - amount), `run=${run} 守恒`).toBeLessThanOrEqual(1e-9)
    }
    // eslint-disable-next-line no-console
    console.log(`[QA edgeFlows oracle] runs=400 comparedEdges=${compared} maxErr=${maxErr}`)
    expect(compared).toBeGreaterThan(400)
    expect(maxErr).toBeLessThanOrEqual(1e-9)
  })

  it('B2 环图 + 环内重边：份额 1:3、Σ入边=注入=deltas、无双重计数/幽灵边', () => {
    const e1 = qaEdge('S', 'X', 1)
    const e2 = qaEdge('S', 'X', 3)
    const xy = qaEdge('X', 'Y')
    const yz = qaEdge('Y', 'Z')
    const zx = qaEdge('Z', 'X')
    const xl = qaEdge('X', 'L')
    const g = qaGraph(['S', 'X', 'Y', 'Z', 'L'], [e1, e2, xy, yz, zx, xl])
    const r = propagateInvestment(g, 'S', 1)
    const f = r.edgeFlows ?? {}
    // 恰好两条重边有流量；份额 1:3
    expect(Object.keys(f).sort()).toEqual([e1.id, e2.id].sort())
    expect(f[e1.id]).toBeCloseTo(0.25, 12)
    expect(f[e2.id]).toBeCloseTo(0.75, 12)
    // Σ入 X = 注入 = X 的 delta = 总量（自洽）
    expect(f[e1.id] + f[e2.id]).toBeCloseTo(1, 12)
    expect(r.deltas.X).toBeCloseTo(1, 12)
    expect(r.totalDistributed).toBeCloseTo(1, 12)
    // 环内回边与出口边不应被记流量（X 未进 Kahn）
    expect(f[xy.id]).toBeUndefined()
    expect(f[yz.id]).toBeUndefined()
    expect(f[zx.id]).toBeUndefined()
    expect(f[xl.id]).toBeUndefined()
    assertFlowSanity(g, r, 1, 'cycle-heavy')
  })

  it('B3 A 的入边来自环内节点（且为重边）：不记流量、delta 与流量同为 0，不产生幽灵边', () => {
    // S->X(重边) ; X->Y ; Y->X ; Y->A(重边)。X、Y 在环内，A 由环内节点供给。
    const sx1 = qaEdge('S', 'X', 1)
    const sx2 = qaEdge('S', 'X', 3)
    const ya1 = qaEdge('Y', 'A', 1)
    const ya2 = qaEdge('Y', 'A', 3)
    const g = qaGraph(['S', 'X', 'Y', 'A'], [
      sx1, sx2, qaEdge('X', 'Y'), qaEdge('Y', 'X'), ya1, ya2,
    ])
    const r = propagateInvestment(g, 'S', 1)
    const f = r.edgeFlows ?? {}
    // 只有 S→X 的重边被记录；Y→A 一条都不记（Y 未进 Kahn）
    expect(Object.keys(f).sort()).toEqual([sx1.id, sx2.id].sort())
    expect(f[ya1.id]).toBeUndefined()
    expect(f[ya2.id]).toBeUndefined()
    expect(r.deltas.X).toBeCloseTo(1, 12)
    expect(r.deltas.A ?? 0).toBeCloseTo(0, 12)
    expect(r.totalDistributed).toBeCloseTo(1, 12)
    assertFlowSanity(g, r, 1, 'cycle-feeds-A')
  })

  it('B4 多路径汇聚 + 重边混合：a1/a2→G→A 重边 1:3，G 全量按 1:3 分', () => {
    const e1 = qaEdge('G', 'A', 1)
    const e2 = qaEdge('G', 'A', 3)
    const g = qaFull(
      [qaRef('a1', 1), qaRef('a2', 3), qaNode('G'), qaAsp('A')],
      [qaEdge('a1', 'G'), qaEdge('a2', 'G'), e1, e2],
    )
    const basis = recentInvestmentDeltas(g, NOW)
    const f = basis.edgeFlows ?? {}
    // a1 归一 0.25、a2 归一 0.75，全部汇入 G（各 1 条出边），G 得 1
    expect(f[e1.id]).toBeCloseTo(0.25, 12)
    expect(f[e2.id]).toBeCloseTo(0.75, 12)
    expect(f[e1.id] + f[e2.id]).toBeCloseTo(1, 12)
    expect(basis.deltas.A).toBeCloseTo(1, 12)
    expect(nourishment(g, 'A', undefined, NOW).raw).toBeCloseTo(2.5, 12)
    // 逐 ref 拆分再相加 == 聚合结果
    const one = propagateInvestment(g, 'a1', 0.25).edgeFlows ?? {}
    const two = propagateInvestment(g, 'a2', 0.75).edgeFlows ?? {}
    expect((one[e1.id] ?? 0) + (two[e1.id] ?? 0)).toBeCloseTo(f[e1.id], 12)
    expect((one[e2.id] ?? 0) + (two[e2.id] ?? 0)).toBeCloseTo(f[e2.id], 12)
    assertFlowSanity(g, basis, { a1: 0.25, a2: 0.75 }, 'multi-path-heavy')
  })

  it('B5 200 层深链中途重边：精度守恒 ≤1e-9', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `d${i}`)
    const edges: GraphEdge[] = []
    for (let i = 0; i < 199; i += 1) {
      if (i === 100) {
        edges.push(qaEdge('d100', 'd101', 1), qaEdge('d100', 'd101', 3))
      } else {
        edges.push(qaEdge(`d${i}`, `d${i + 1}`))
      }
    }
    const g = qaGraph(ids, edges)
    const r = propagateInvestment(g, 'd0', 3)
    const heavy = edges.filter((e) => e.from === 'd100' && e.to === 'd101')
    expect(heavy).toHaveLength(2)
    expect(r.edgeFlows?.[heavy[0].id]).toBeCloseTo(0.75, 9)
    expect(r.edgeFlows?.[heavy[1].id]).toBeCloseTo(2.25, 9)
    expect(r.deltas.d199).toBeCloseTo(3, 9)
    expect(Math.abs(r.totalDistributed - 3)).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(Object.values(r.edgeFlows ?? {}).reduce((a, b) => a + b, 0) - 3 * 199))
      .toBeLessThanOrEqual(1e-9)
    assertFlowSanity(g, r, 3, 'deep-chain-heavy')
  })

  it('B6 maxDepth 边界：截断恰在重边前一层 → A 入边无流量、回退 2.5；截在后一层 → 份额正确', () => {
    const e1 = qaEdge('u', 'G', 1)
    const e2 = qaEdge('u', 'G', 3)
    const ge1 = qaEdge('G', 'A', 1)
    const ge2 = qaEdge('G', 'A', 3)
    const g = qaFull(
      [qaRef('u', 1), qaNode('G'), qaAsp('A')],
      [e1, e2, ge1, ge2],
    )
    // 深度 1 只到 G：第一跳 u→G 重边被记录（0.25/0.75），第二跳 G→A 未过
    const cut = propagateInvestment(g, 'u', 1, { maxDepth: 1 })
    expect(Object.keys(cut.edgeFlows ?? {}).sort()).toEqual([e1.id, e2.id].sort())
    expect(cut.edgeFlows?.[e1.id]).toBeCloseTo(0.25, 12)
    expect(cut.edgeFlows?.[e2.id]).toBeCloseTo(0.75, 12)
    expect(cut.edgeFlows?.[ge1.id]).toBeUndefined()
    expect(cut.edgeFlows?.[ge2.id]).toBeUndefined()
    expect(cut.deltas.G).toBeCloseTo(1, 12)
    // A 的两条入边没有任何流量 → 回退按 G 的 delta 与 G 的全部 support 出边份额分摊
    expect(nourishment(g, 'A', cut, NOW).raw).toBeCloseTo(2.5, 12)
    // 深度 2 过 G→A：两条重边份额 1:3
    const full = propagateInvestment(g, 'u', 1, { maxDepth: 2 })
    expect(full.edgeFlows?.[ge1.id]).toBeCloseTo(0.25, 12)
    expect(full.edgeFlows?.[ge2.id]).toBeCloseTo(0.75, 12)
    expect(nourishment(g, 'A', full, NOW).raw).toBeCloseTo(2.5, 12)
    // 深度 0：完全不过边，edgeFlows 为空。注意回退只看「一跳上游」的 delta，
    // 本图 A 距源 2 跳、G 在 maxDepth=0 结果里 delta=0，故 raw=0。
    // 这是 fallback 既有的一次性分摊口径限制（生产路径用无限深 recentInvestmentDeltas，不会触发），
    // 非本次边级流量改动引入；此处仅记录事实，不判失败。
    const zero = propagateInvestment(g, 'u', 1, { maxDepth: 0 })
    expect(zero.edgeFlows).toEqual({})
    expect(nourishment(g, 'A', zero, NOW).raw).toBeCloseTo(0, 12)
  })

  it('B7 空图 / 悬空边 / 自环：无 NaN、无 Infinity、无幽灵边', () => {
    // 源不存在
    const missing = propagateInvestment(qaGraph([], []), 'ghost', 1)
    expect(missing.edgeFlows).toBeUndefined()
    expect(missing.totalDistributed).toBe(0)
    // 悬空边（to 不在 nodes）+ 非 support 边
    const dangling = qaEdge('s', 'not-a-node', 5)
    const conflict = qaEdge('s', 'a', 999, 'conflict')
    const ok = qaEdge('s', 'a', 1)
    const g = qaGraph(['s', 'a'], [dangling, conflict, ok])
    const r = propagateInvestment(g, 's', 1)
    expect(Object.keys(r.edgeFlows ?? {})).toEqual([ok.id])
    assertFlowSanity(g, r, 1, 'dangling')
    // 自环：不记流量（否则无限循环），delta 落自身
    const self = qaEdge('x', 'x')
    const loop = qaGraph(['x'], [self])
    const rl = propagateInvestment(loop, 'x', 1)
    expect(rl.edgeFlows).toEqual({})
    expect(rl.deltas.x).toBeCloseTo(1, 12)
    expect(Number.isFinite(rl.totalDistributed)).toBe(true)
    assertFlowSanity(loop, rl, 1, 'self-loop')
    // 源缺失但仍有边：edgeFlows 必须 undefined
    const g2 = qaGraph(['a', 'b'], [qaEdge('a', 'b')])
    expect(propagateInvestment(g2, 'missing', 2).edgeFlows).toBeUndefined()
  })

  it('B8 跨 ref 聚合：两 ref 共用同一条重边，按各自份额累加正确', () => {
    const e1 = qaEdge('G', 'A', 1)
    const e2 = qaEdge('G', 'A', 3)
    const stale = qaRef('rStale', 100)
    stale.stale = true
    const badTime = qaRef('rBad', 100)
    badTime.ref = { ...badTime.ref, occurredAt: 'not-a-date' }
    const g = qaFull(
      [qaRef('r1', 2), qaRef('r2', 6), stale, badTime, qaNode('G'), qaAsp('A')],
      [qaEdge('r1', 'G'), qaEdge('r2', 'G'), e1, e2],
    )
    const basis = recentInvestmentDeltas(g, NOW)
    const f = basis.edgeFlows ?? {}
    // r1:2/8=0.25, r2:6/8=0.75；stale/坏时间被排除
    expect(f[e1.id]).toBeCloseTo(0.25, 12)
    expect(f[e2.id]).toBeCloseTo(0.75, 12)
    expect(basis.injected).toBe(1)
    expect(basis.deltas.A).toBeCloseTo(1, 12)
    const one = propagateInvestment(g, 'r1', 0.25).edgeFlows ?? {}
    const two = propagateInvestment(g, 'r2', 0.75).edgeFlows ?? {}
    expect((one[e1.id] ?? 0) + (two[e1.id] ?? 0)).toBeCloseTo(f[e1.id], 12)
    expect((one[e2.id] ?? 0) + (two[e2.id] ?? 0)).toBeCloseTo(f[e2.id], 12)
    assertFlowSanity(g, basis, { r1: 0.25, r2: 0.75 }, 'cross-ref')
  })

  it('B9 1e308 溢出对抗：edgeFlows 仍有限且守恒', () => {
    const e1 = qaEdge('s', 'a', 1e308)
    const e2 = qaEdge('s', 'b', 1e308)
    const g = qaGraph(['s', 'a', 'b'], [e1, e2])
    const r = propagateInvestment(g, 's', 1)
    expect(r.edgeFlows?.[e1.id]).toBeCloseTo(0.5, 12)
    expect(r.edgeFlows?.[e2.id]).toBeCloseTo(0.5, 12)
    expect(r.totalDistributed).toBeCloseTo(1, 12)
    assertFlowSanity(g, r, 1, 'overflow')
  })
})
