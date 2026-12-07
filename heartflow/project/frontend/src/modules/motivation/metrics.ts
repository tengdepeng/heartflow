// ============================================================
// 动机图谱 · 三指标纯函数（滋养 / 撕裂 / 脆弱）
// ============================================================
// 设计来源：架构 §6.1 / §6.3；R2（指标只做事实陈述，不产出行动）。
//
// 零依赖约束：仅 import 同模块 types.ts / propagation.ts，不碰 store / vue / 组件。
// 不新增 barrel 导出，消费方一律深路径导入。
// 文案禁用词见 types.ts 的 FORBIDDEN_METRIC_WORDS；本文件所有字符串均经门禁扫描。

import { propagateInvestment, type PropagationResult } from './propagation'
import {
  DEFAULT_DORMANCY_DAYS,
  type ActionRefNode,
  type AspirationNode,
  type ExternalNode,
  type GraphEdge,
  type MetricResult,
  type MotivationGraphData,
} from './types'

const DAY_MS = 24 * 60 * 60 * 1000

/** 冲突惩罚默认值：每未解决冲突扣 15%，下限保底 40%（上限 0.6） */
export const DEFAULT_CONFLICT_PENALTY = 0.15
export const MAX_CONFLICT_PENALTY = 0.6

/** 滋养 band 分档（归一化到注入总量后的比例） */
export const NOURISHMENT_MID_THRESHOLD = 0.25
export const NOURISHMENT_HIGH_THRESHOLD = 0.6

/** 撕裂 band 分档：平均绝对偏离 >= 0.18 视为倾斜；>= 0.12 且 >=2 条活跃冲突亦视为倾斜 */
export const TENSION_TILT_THRESHOLD = 0.18
export const TENSION_CONFLICT_ASSIST_THRESHOLD = 0.12

/** 近期投入窗口（天，架构 §6.3） */
export const INVESTMENT_WINDOW_DAYS = 30

/** 脆弱高判定的集中度下限（8 组合中唯一命中条件） */
export const FRAGILITY_CONCENTRATION_THRESHOLD = 0.7

/** 承载投入流的边（与 propagation.ts 的通道白名单一致） */
const SUPPORT_KINDS: ReadonlySet<GraphEdge['kind']> = new Set<GraphEdge['kind']>([
  'support',
  'support_migrated',
])

function parseTime(value: string): number {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function effectiveWeight(edge: GraphEdge): number {
  const weight = edge.weight
  return weight != null && Number.isFinite(weight) && weight > 0 ? weight : 1
}

function isSupportEdge(edge: GraphEdge): boolean {
  return SUPPORT_KINDS.has(edge.kind)
}

/** 沿 support 入边回溯祖先集合（防环：已访问节点不再入队） */
function supportAncestors(graph: MotivationGraphData, nodeId: string): Set<string> {
  const ancestors = new Set<string>()
  const queue: string[] = [nodeId]
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]
    for (const edge of graph.edges) {
      if (!isSupportEdge(edge) || edge.to !== current) continue
      if (ancestors.has(edge.from) || edge.from === nodeId) continue
      ancestors.add(edge.from)
      queue.push(edge.from)
    }
  }
  return ancestors
}

/** 未失效的行动引用（stale 源已删不参与统计） */
function allActionRefs(graph: MotivationGraphData): ActionRefNode[] {
  return graph.nodes.filter((node): node is ActionRefNode => node.kind === 'action_ref' && !node.stale)
}

/** 近 N 天内的行动引用；无有效时间的不计入近期 */
function recentActionRefs(graph: MotivationGraphData, now: Date): ActionRefNode[] {
  const nowMs = now.getTime()
  return allActionRefs(graph).filter((node) => {
    const at = parseTime(node.ref.occurredAt)
    if (at <= 0) return false
    const ageDays = (nowMs - at) / DAY_MS
    return ageDays <= INVESTMENT_WINDOW_DAYS && ageDays >= -1
  })
}

/** 最近一次活动：可达行动引用的最大 occurredAt，无引用则退回节点自身更新时间 */
function lastActivityOf(
  graph: MotivationGraphData,
  node: AspirationNode,
  ancestorIds: Set<string>,
): number {
  let latest = parseTime(node.updatedAt)
  const created = parseTime(node.createdAt)
  if (created > latest) latest = created
  for (const ref of allActionRefs(graph)) {
    if (!ancestorIds.has(ref.id)) continue
    const at = parseTime(ref.ref.occurredAt)
    if (at > latest) latest = at
  }
  return latest
}

/**
 * 志向是否沉寂（R11）。阈值优先取节点覆盖值，其次图谱全局 dormancyDays，最后 90 天。
 * 沉寂志向不进入撕裂分母；查询层对其 band 返回 'dormant'。
 */
export function isAspirationDormant(
  graph: MotivationGraphData,
  nodeId: string,
  now: Date = new Date(),
): boolean {
  const node = graph.nodes.find((candidate) => candidate.id === nodeId)
  if (!node || node.kind !== 'aspiration') return false
  const override = node.dormancyDaysOverride
  const days =
    override != null && Number.isFinite(override) && override >= 0
      ? override
      : Number.isFinite(graph.dormancyDays) && graph.dormancyDays >= 0
        ? graph.dormancyDays
        : DEFAULT_DORMANCY_DAYS
  const last = lastActivityOf(graph, node, supportAncestors(graph, nodeId))
  return now.getTime() - last > days * DAY_MS
}

/** 未解决的冲突边数：两侧任一命中即计入，已有 tradeoff 记录的边视为已标注 */
function unresolvedConflictCount(graph: MotivationGraphData, nodeId: string): number {
  const annotated = new Set(
    graph.nodes
      .filter((node) => node.kind === 'tradeoff')
      .map((node) => (node.kind === 'tradeoff' ? node.conflictEdgeId : '')),
  )
  return graph.edges.filter(
    (edge) =>
      edge.kind === 'conflict' &&
      (edge.from === nodeId || edge.to === nodeId) &&
      !annotated.has(edge.id),
  ).length
}

/** 近期投入按行动数等权注入并守恒传导；总量归一为 1，便于 band 跨图比较 */
export function recentInvestmentDeltas(
  graph: MotivationGraphData,
  now: Date = new Date(),
): PropagationResult {
  const refs = recentActionRefs(graph, now)
  const empty: PropagationResult = {
    deltas: Object.create(null) as Record<string, number>,
    injected: 0,
    totalDistributed: 0,
  }
  if (refs.length === 0) return empty

  const deltas: Record<string, number> = Object.create(null) as Record<string, number>
  const amountOf = (ref: ActionRefNode): number => {
    const amount = ref.ref.amount
    return Number.isFinite(amount) && amount > 0 ? amount : 1
  }
  let totalAmount = 0
  for (const ref of refs) totalAmount += amountOf(ref)
  if (totalAmount <= 0) return empty

  let totalDistributed = 0
  for (const ref of refs) {
    const result = propagateInvestment(graph, ref.id, amountOf(ref) / totalAmount)
    for (const [id, delta] of Object.entries(result.deltas)) {
      deltas[id] = (deltas[id] ?? 0) + delta
    }
    totalDistributed += result.totalDistributed
  }
  return { deltas, injected: 1, totalDistributed }
}

/** 某节点实际收到的投入：中间节点先截断其出边，使其成为传导终点 */
function receivedInvestment(graph: MotivationGraphData, nodeId: string, now: Date): number {
  const terminal = recentInvestmentDeltas(graph, now).deltas[nodeId] ?? 0
  if (terminal > 0) return terminal
  const truncated: MotivationGraphData = {
    ...graph,
    edges: graph.edges.filter((edge) => edge.from !== nodeId),
  }
  return recentInvestmentDeltas(truncated, now).deltas[nodeId] ?? 0
}

/**
 * 逐 support 入边的真实流量：在「只保留当前入边」的截断图上重跑近期守恒传导。
 *
 * 守恒传导按节点出边权重分摊、入边先求和，因此删掉目标的其它入边不会改变
 * 当前入边来源子图的分摊行为；目标此时只有一条入边且自身为汇点，其 delta
 * 即为经该边流入的量。单入边时截断图与原图等价，流量口径保持不变。
 */
function inboundEdgeFlows(
  graph: MotivationGraphData,
  nodeId: string,
  inbound: GraphEdge[],
  now: Date,
): number[] {
  if (inbound.length === 0) return []
  if (inbound.length === 1) {
    return [receivedInvestment(graph, nodeId, now)]
  }
  return inbound.map((edge) => {
    const truncated: MotivationGraphData = {
      ...graph,
      edges: graph.edges.filter(
        (candidate) =>
          candidate === edge ||
          ((!isSupportEdge(candidate) || candidate.to !== nodeId) && candidate.from !== nodeId),
      ),
    }
    return recentInvestmentDeltas(truncated, now).deltas[nodeId] ?? 0
  })
}

/**
 * Σ(inbound delta × edge weight)：先把节点级总流入按逐边真实流量分摊，再乘边权。
 * 不能直接用上游节点 delta 乘边权，因为上游 delta 是其收到的总量而非本边流量。
 * 单入边时分摊比例为 1，退化为 received × weight。
 */
function weightedInboundFlow(
  graph: MotivationGraphData,
  nodeId: string,
  inbound: GraphEdge[],
  received: number,
  now: Date,
): number {
  if (!(received > 0) || inbound.length === 0) return 0
  const flows = inboundEdgeFlows(graph, nodeId, inbound, now)
  let flowTotal = 0
  for (const flow of flows) flowTotal += flow
  if (flowTotal > 0) {
    let weighted = 0
    for (let i = 0; i < inbound.length; i += 1) {
      weighted += received * (flows[i] / flowTotal) * effectiveWeight(inbound[i])
    }
    return weighted
  }
  // 图内无可复现的近期流量（例如显式结果来自另一时点/另一图谱）：沿用按边权分摊口径
  let totalWeight = 0
  for (const edge of inbound) totalWeight += effectiveWeight(edge)
  if (!(totalWeight > 0)) return 0
  let weighted = 0
  for (const edge of inbound) {
    const weight = effectiveWeight(edge)
    weighted += received * (weight / totalWeight) * weight
  }
  return weighted
}

/**
 * 传导停在入边上游节点时（如显式传入 maxDepth=0 的结果），上游 delta 是节点级总量，
 * 需按该节点全部 support 出边的权重份额分摊到当前入边，避免每条出边重复计同一个总量。
 */
function upstreamEdgeFlow(
  edge: GraphEdge,
  graph: MotivationGraphData,
  deltas: Record<string, number>,
): number {
  const delta = deltas[edge.from] ?? 0
  if (!(delta > 0)) return 0
  const outgoing = graph.edges.filter(
    (candidate) => isSupportEdge(candidate) && candidate.from === edge.from,
  )
  if (outgoing.length <= 1) return delta
  let totalWeight = 0
  for (const candidate of outgoing) totalWeight += effectiveWeight(candidate)
  if (!(totalWeight > 0)) return 0
  return delta * (effectiveWeight(edge) / totalWeight)
}

/**
 * 滋养度：Σ(inbound delta × edge weight) × (1 − conflictPenalty × 未解决冲突数)。
 * 惩罚系数上限 0.6，避免持续低分；冲突边按两端计数，因此互拉的两个志向各自受损。
 *
 * 未传 propagationResult 时，以近 30 天行动引用为源自行调用守恒传导（总量=1），
 * 入边 delta 取逐边截断传导得到的真实流量。
 * 传入 propagationResult 时，其节点级 delta 作为总流入与分母口径；入边之间的
 * 流量分布仍由图内近期传导按同一口径给出并按总流入归一，不重复计数。
 * raw 为原始加权投入；band 以 raw / 注入总量 分档。
 */
export function nourishment(
  graph: MotivationGraphData,
  nodeId: string,
  propagationResult?: PropagationResult,
  now: Date = new Date(),
): MetricResult {
  const basisTopologyVersion = graph.topologyVersion
  if (!graph.nodes.some((node) => node.id === nodeId)) {
    return { band: 'low', basisTopologyVersion, raw: 0 }
  }

  let deltas: Record<string, number>
  let injected: number
  if (propagationResult != null) {
    deltas = propagationResult.deltas
    injected = Math.max(propagationResult.injected, propagationResult.totalDistributed, 0)
  } else {
    const result = recentInvestmentDeltas(graph, now)
    deltas = result.deltas
    injected = result.injected
  }

  const inbound = graph.edges.filter((edge) => isSupportEdge(edge) && edge.to === nodeId)
  let weightedInflow = 0
  let received = deltas[nodeId] ?? 0
  if (propagationResult == null && !(received > 0)) {
    // 中间节点不会成为传导终点：截断其出边再算一次，得到真实流入量
    received = receivedInvestment(graph, nodeId, now)
  }
  if (received > 0) {
    weightedInflow = weightedInboundFlow(graph, nodeId, inbound, received, now)
  } else {
    // 传导停在入边上游节点：按上游节点的出边份额分摊后再乘边权
    for (const edge of inbound) {
      weightedInflow += upstreamEdgeFlow(edge, graph, deltas) * effectiveWeight(edge)
    }
  }

  const penalty = Math.min(
    MAX_CONFLICT_PENALTY,
    DEFAULT_CONFLICT_PENALTY * unresolvedConflictCount(graph, nodeId),
  )
  const raw = weightedInflow * (1 - penalty)
  const normalized = Number.isFinite(injected) && injected > 0 ? raw / injected : 0
  const band =
    normalized >= NOURISHMENT_HIGH_THRESHOLD
      ? 'high'
      : normalized >= NOURISHMENT_MID_THRESHOLD
        ? 'mid'
        : 'low'
  return { band, basisTopologyVersion, raw }
}

/**
 * 撕裂：活跃志向的 Σ|weight − normalizedInvestmentShare| / 活跃数（平均偏离）。
 * 活跃冲突边数只辅助 band 判定，raw 保持为纯偏离值。
 * 近期无投入信号时返回 balanced / raw=0（无证据不下结论）。
 * 沉寂志向不计入分母；只返回事实字段，无任何行动字段。
 */
export function tension(graph: MotivationGraphData, now: Date = new Date()): MetricResult {
  const basisTopologyVersion = graph.topologyVersion
  const active = graph.nodes.filter(
    (node): node is AspirationNode =>
      node.kind === 'aspiration' && !isAspirationDormant(graph, node.id, now),
  )
  if (active.length === 0) return { band: 'balanced', basisTopologyVersion, raw: 0 }

  const received = active.map((node) => receivedInvestment(graph, node.id, now))
  let totalOnActive = 0
  for (const value of received) totalOnActive += value
  if (totalOnActive <= 0) return { band: 'balanced', basisTopologyVersion, raw: 0 }

  let deviation = 0
  for (let i = 0; i < active.length; i += 1) {
    const share = received[i] / totalOnActive
    const weight = Number.isFinite(active[i].weight) ? active[i].weight : 0
    deviation += Math.abs(weight - share)
  }
  const raw = deviation / active.length

  const activeIds = new Set(active.map((node) => node.id))
  const activeConflicts = graph.edges.filter(
    (edge) =>
      edge.kind === 'conflict' && activeIds.has(edge.from) && activeIds.has(edge.to),
  ).length
  const band =
    raw >= TENSION_TILT_THRESHOLD ||
    (raw >= TENSION_CONFLICT_ASSIST_THRESHOLD && activeConflicts >= 2)
      ? 'tilted'
      : 'balanced'
  return { band, basisTopologyVersion, raw }
}

/** 高脆弱：不可控 ∧ 无替代 ∧ 集中度 >= 0.7（8 组合仅 1 命中） */
export function isHighFragility(node: ExternalNode): boolean {
  return (
    node.kind === 'external' &&
    node.controllability === 'uncontrollable' &&
    node.alternatives === 'none' &&
    Number.isFinite(node.concentration) &&
    node.concentration >= FRAGILITY_CONCENTRATION_THRESHOLD
  )
}

function topologyVersionOf(
  source: number | Pick<MotivationGraphData, 'topologyVersion'> | undefined,
): number {
  if (typeof source === 'number') return source
  if (source != null && Number.isFinite(source.topologyVersion)) return source.topologyVersion
  return 0
}

/**
 * 脆弱指标：只输出 band 与事实值；不带任何行动字段。
 * source 可传 graph 以对齐 basisTopologyVersion；单独调用默认 0。
 */
export function fragility(
  node: ExternalNode,
  source?: number | Pick<MotivationGraphData, 'topologyVersion'>,
): MetricResult {
  return {
    band: isHighFragility(node) ? 'high' : 'low',
    basisTopologyVersion: topologyVersionOf(source),
    raw: Number.isFinite(node.concentration) ? node.concentration : 0,
  }
}

/** 中性文案：始终标注角色；健康依赖以 role: resource 呈现，不出现趋向词 */
export function describeFragility(node: ExternalNode): string {
  const role = `role: ${node.role}`
  return isHighFragility(node)
    ? `${role} · 外部条件不可控、无替代且集中度高`
    : `${role} · 外部条件有替代或集中度低于阈值`
}
