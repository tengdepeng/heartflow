// ============================================================
// 动机图谱 · 守恒传导算法（R1，一票否决项）
// ============================================================
// 设计来源：规划文档/动机图谱-增量架构设计-2026-12-07.md §4
//
// 核心思想：把图谱看作流量网络。沿 support / support_migrated 出边
// 分摊投入，汇聚节点先「求和」再「一次性分流」，因此同一节点经多条
// 路径汇入时不会被重复放大；DAG 下流入总量恒等于注入量。
//
// 零依赖纯函数：只做类型导入，不 import store / vue / 组件，无循环依赖。
// 不新增 barrel 导出，消费方一律深路径导入。

import type { GraphEdge, MotivationGraphData } from './types'

/** 投入通道白名单：只有这两类边承载投入流（calibrate/conflict/replace 不算） */
const SUPPORT_KINDS: ReadonlySet<GraphEdge['kind']> = new Set<GraphEdge['kind']>([
  'support',
  'support_migrated',
])

/** 传导结果：deltas 只列 delta > 0 的节点（终点 / 被环截断的节点） */
export interface PropagationResult {
  /** 每个节点的净投入增量（仅列出 delta > 0 的节点） */
  deltas: Record<string, number>
  /** 注入总量（断言守恒用）；amount 非正或非有限时为 0 */
  injected: number
  /** 实际全网增量（Σdeltas）；正常 DAG 下 ≈ injected */
  totalDistributed: number
  /**
   * 每条 support / support_migrated 出边实际承载的流量（key = 边 id）。
   * 可选：旧契约与手工构造的结果可能没有；传导未经过任何边时为空对象。
   * 同一节点的多条重边各自记录份额，因此不会被合并成节点级总量。
   */
  edgeFlows?: Record<string, number>
}

/**
 * 边权重兜底：未填 / 0 / 负数 / 非有限值一律归位为 1（拍板 R1）。
 * 有限值检查防止 Infinity 参与 `w / Σw` 产生 NaN。
 */
function effectiveWeight(edge: GraphEdge): number {
  const weight = edge.weight
  return weight != null && Number.isFinite(weight) && weight > 0 ? weight : 1
}

/**
 * 沿 support 边守恒分摊投入。
 *
 * 实现要点：
 * 1. 先 BFS 求出从 source 可达的节点及深度（天然防环：已访问节点不再入队）；
 * 2. 在「可达子图 + 深度上限」上用 Kahn 拓扑序做单次流传播：
 *    每个节点在所有入边份额到齐后才分流一次，杜绝多路径双重计数；
 * 3. 无 support 出边的节点（叶子 / 深度边界）为终点，delta 落在其自身；
 * 4. 环上节点不会被拓扑序处理，其已收到的入边份额只结算一次（不无限循环）。
 *
 * @param graph 只需 nodes / edges 的图谱切片，纯只读
 * @param sourceNodeId 注入源节点 id
 * @param amount 注入量（正数；非正或非有限值直接返回空结果）
 * @param opts.maxDepth 最大传播深度；0 = 只落在源节点；缺省 = 不限深
 */
export function propagateInvestment(
  graph: Pick<MotivationGraphData, 'nodes' | 'edges'>,
  sourceNodeId: string,
  amount: number,
  opts?: { maxDepth?: number },
): PropagationResult {
  const empty: PropagationResult = { deltas: Object.create(null) as Record<string, number>, injected: 0, totalDistributed: 0 }
  if (!Number.isFinite(amount) || amount <= 0) return empty

  const nodeIds = new Set<string>(graph.nodes.map((node) => node.id))
  if (!nodeIds.has(sourceNodeId)) {
    empty.injected = amount
    return empty
  }

  const requestedDepth = opts?.maxDepth
  const depthLimit =
    requestedDepth != null && Number.isFinite(requestedDepth) && requestedDepth >= 0
      ? Math.floor(requestedDepth)
      : Number.POSITIVE_INFINITY

  // 支持边索引：忽略悬空端点（端点不在 nodes 中的边不参与传导）
  const supportOut = new Map<string, GraphEdge[]>()
  for (const edge of graph.edges) {
    if (!SUPPORT_KINDS.has(edge.kind)) continue
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue
    const list = supportOut.get(edge.from) ?? []
    list.push(edge)
    supportOut.set(edge.from, list)
  }

  // BFS：可达集合 + 最短深度。visited 保证成环图不会无限展开。
  const reachable = new Set<string>([sourceNodeId])
  const depthById = new Map<string, number>([[sourceNodeId, 0]])
  const bfsQueue: string[] = [sourceNodeId]
  for (let head = 0; head < bfsQueue.length; head += 1) {
    const current = bfsQueue[head]
    const depth = depthById.get(current) ?? 0
    if (depth >= depthLimit) continue
    for (const edge of supportOut.get(current) ?? []) {
      if (reachable.has(edge.to)) continue
      reachable.add(edge.to)
      depthById.set(edge.to, depth + 1)
      bfsQueue.push(edge.to)
    }
  }

  // 可达子图上的有效出边 + 入度（重边各算一条，份额自然叠加）
  const activeOut = new Map<string, GraphEdge[]>()
  const inDegree = new Map<string, number>()
  for (const id of reachable) inDegree.set(id, 0)
  for (const id of reachable) {
    if ((depthById.get(id) ?? 0) >= depthLimit) continue
    const edges = (supportOut.get(id) ?? []).filter((edge) => reachable.has(edge.to))
    if (edges.length > 0) activeOut.set(id, edges)
    for (const edge of edges) {
      inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1)
    }
  }

  // Kahn 拓扑传播：节点入度归零才出队，保证「所有入边份额到齐后只分流一次」
  const inflow = new Map<string, number>([[sourceNodeId, amount]])
  const processed = new Set<string>()
  const deltas: Record<string, number> = Object.create(null) as Record<string, number>
  // 逐边真实流量：Kahn 分流时每条出边的 share 即该边承载的流量；重边各记各的，
  // 不依赖节点级 delta 反推（后者无法区分同一上游的多条重边）。
  const edgeFlows: Record<string, number> = Object.create(null) as Record<string, number>
  const ready: string[] = []
  for (const id of reachable) {
    if ((inDegree.get(id) ?? 0) === 0) ready.push(id)
  }

  const addDelta = (id: string, value: number): void => {
    if (!Number.isFinite(value) || value <= 0) return
    deltas[id] = (deltas[id] ?? 0) + value
  }

  for (let head = 0; head < ready.length; head += 1) {
    const current = ready[head]
    processed.add(current)
    const incoming = inflow.get(current) ?? 0
    const outgoing = activeOut.get(current)

    // 叶子（或深度边界）：投入落在本节点
    if (outgoing == null || outgoing.length === 0) {
      addDelta(current, incoming)
      continue
    }

    // 先按最大权重归一化再算份额：避免「先乘权重再除权重和」在两条路径上溢出
    // （① 权重和 Σw 溢出为 Infinity ⇒ share=0；② incoming*w 中间乘积溢出为 Infinity）。
    // effectiveWeight 保证每个权重有限且 > 0，故 maxW 有限且 > 0，norm 每个 ∈ (0,1]，
    // normSum ≤ 出边数（有限且 ≥ 1），incoming*norm[i] ≤ incoming（不溢出）。数学结果与原来等价。
    const weights = outgoing.map((edge) => effectiveWeight(edge))
    const maxW = Math.max(...weights)
    const norm = weights.map((weight) => weight / maxW)
    let normSum = 0
    for (const ratio of norm) normSum += ratio
    for (let i = 0; i < outgoing.length; i += 1) {
      const edge = outgoing[i]
      const share = (incoming * norm[i]) / normSum
      edgeFlows[edge.id] = (edgeFlows[edge.id] ?? 0) + share
      inflow.set(edge.to, (inflow.get(edge.to) ?? 0) + share)
      const remaining = (inDegree.get(edge.to) ?? 0) - 1
      inDegree.set(edge.to, remaining)
      if (remaining === 0) ready.push(edge.to)
    }
  }

  // 环截断：拓扑序无法处理的节点，其已收到的入边份额只结算一次（不重复放大）。
  for (const id of reachable) {
    if (processed.has(id)) continue
    addDelta(id, inflow.get(id) ?? 0)
  }

  let totalDistributed = 0
  for (const value of Object.values(deltas)) totalDistributed += value
  return { deltas, injected: amount, totalDistributed, edgeFlows }
}
