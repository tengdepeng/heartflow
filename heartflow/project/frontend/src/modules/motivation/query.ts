// ============================================================
// 动机图谱 · 单一查询层 MotivationQuery（R8 / R9 / R11）
// ============================================================
// 四视图投影、指标、推导边都只在此聚合；视图层不得自行遍历 graph.nodes / graph.edges。
// 推导边查询时投影，绝不落库；稀疏图隐藏统计但保留清单数据，由视图决定显示。
// 纯函数：不 import store / vue / 组件，不新增 barrel 导出。

import {
  describeFragility,
  fragility,
  isAspirationDormant,
  isHighFragility,
  nourishment,
  tension,
} from './metrics'
import {
  DEFAULT_DORMANCY_DAYS,
  type ActionRefNode,
  type AspirationNode,
  type DerivableEdgeKind,
  type ExternalNode,
  type GoalNode,
  type GraphEdge,
  type MetricResult,
  type MotivationGraphData,
  type MotivationNode,
  type TradeoffNode,
} from './types'

/** 稀疏阈值：节点数 < 8 或 support 边 < 5 时隐藏统计（R11） */
export const MIN_NODES_FOR_STATISTICS = 8
export const MIN_SUPPORT_EDGES_FOR_STATISTICS = 5

/** 查询时推导边形状：kind 为系统推导类型，derived=true 明示未持久化 */
export interface DerivedEdge extends Omit<GraphEdge, 'kind'> {
  kind: DerivableEdgeKind
  derived: true
  /** 产生该推导边的原始边 id（无原始边时为空数组） */
  sourceEdgeIds: string[]
}

/** 四视图共享的投影基底：同源边快照 + 稀疏标记，便于交叉断言一致 */
export interface ViewProjectionBase {
  topologyVersion: number
  /** 当前图的边快照（只读副本），四视图始终同源 */
  edges: GraphEdge[]
  /** 当前图的节点快照（只读副本） */
  nodes: MotivationNode[]
  /** false = 稀疏图，隐藏统计但清单仍可用 */
  statisticsVisible: boolean
}

/** 价值视图：顶层志向 + 志向之间的张力（冲突边） */
export interface ValueViewProjection extends ViewProjectionBase {
  aspirations: AspirationNode[]
  aspirationPairs: Array<{
    a: string
    b: string
    edge?: GraphEdge
    tension: MetricResult
  }>
}

/** 计划视图：志向 → 目标 → 行动链；允许志向悬空 */
export interface PlanViewProjection extends ViewProjectionBase {
  chains: Array<{
    aspirationId: string
    goals: GoalNode[]
    actions: ActionRefNode[]
    edges: GraphEdge[]
  }>
  ungroundedAspirations: AspirationNode[]
}

/** 成长视图：节点滋养度（结构自洽度，非独立积分） */
export interface GrowthViewProjection extends ViewProjectionBase {
  metrics: Array<{
    id: string
    title: string
    kind: MotivationNode['kind']
    metric: MetricResult
  }>
}

/** 冲突视图：冲突边 + 已标注取舍 + 图级撕裂 + 推导的潜在张力 */
export interface ConflictViewProjection extends ViewProjectionBase {
  conflicts: Array<{
    edge: GraphEdge
    from: string
    to: string
    tradeoff?: TradeoffNode
    annotated: boolean
  }>
  tradeoffs: TradeoffNode[]
  tension: MetricResult
  potentialConflicts: DerivedEdge[]
}

/** 单一查询层接口（架构 §6.4 的 5 个方法） */
export interface MotivationQuery {
  valueView(): ValueViewProjection
  planView(): PlanViewProjection
  growthView(): GrowthViewProjection
  conflictView(): ConflictViewProjection
  derive(kind: DerivableEdgeKind): DerivedEdge[]
  metrics(nodeId: string): MetricResult
}

const SUPPORT_KINDS: ReadonlySet<GraphEdge['kind']> = new Set<GraphEdge['kind']>([
  'support',
  'support_migrated',
])

function isSupport(edge: GraphEdge): boolean {
  return SUPPORT_KINDS.has(edge.kind)
}

function nodeMap(graph: MotivationGraphData): Map<string, MotivationNode> {
  return new Map(graph.nodes.map((node) => [node.id, node]))
}

/**
 * 稀疏判定：节点数不足或 support 边不足即隐藏统计视图。
 * 注意只影响 statisticsVisible，清单数据照常返回。
 */
export function isSparseGraph(graph: MotivationGraphData): boolean {
  const supportCount = graph.edges.filter(isSupport).length
  return graph.nodes.length < MIN_NODES_FOR_STATISTICS || supportCount < MIN_SUPPORT_EDGES_FOR_STATISTICS
}

/** 推导边统一构造器：createdAt 空串表示查询时投影、非持久化记录 */
function makeDerivedEdge(
  kind: DerivableEdgeKind,
  from: string,
  to: string,
  sourceEdgeIds: string[],
): DerivedEdge {
  return {
    id: `derive:${kind}:${from}:${to}`,
    from,
    to,
    kind,
    derived: true,
    sourceEdgeIds: [...sourceEdgeIds].sort(),
    createdAt: '',
  }
}

function sortDerived(edges: DerivedEdge[]): DerivedEdge[] {
  return edges.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * 创建查询层。now 在构造时捕获，保证同一查询实例内的沉寂/近期判定一致；
 * 测试可注入固定时间。graph 只读：所有投影均返回副本，不修改入参。
 */
export function createMotivationQuery(
  graph: MotivationGraphData,
  now: Date = new Date(),
): MotivationQuery {
  const base = (): ViewProjectionBase => ({
    topologyVersion: graph.topologyVersion,
    edges: graph.edges.map((edge) => ({ ...edge })),
    nodes: graph.nodes.map((node) => ({ ...node })),
    statisticsVisible: !isSparseGraph(graph),
  })

  /** 志向 A → 目标的关联：兼容 goal→aspiration 与 aspiration→goal 两种 support 方向 */
  const goalsOf = (aspirationId: string, nodes: Map<string, MotivationNode>): GoalNode[] => {
    const ids = new Set<string>()
    for (const edge of graph.edges) {
      if (!isSupport(edge)) continue
      if (edge.to === aspirationId && nodes.get(edge.from)?.kind === 'goal') ids.add(edge.from)
      if (edge.from === aspirationId && nodes.get(edge.to)?.kind === 'goal') ids.add(edge.to)
    }
    return [...ids]
      .map((id) => nodes.get(id))
      .filter((node): node is GoalNode => node != null && node.kind === 'goal')
  }

  /** 支撑某目标的行动引用：同样兼容两个方向 */
  const actionsOf = (goalId: string, nodes: Map<string, MotivationNode>): ActionRefNode[] => {
    const ids = new Set<string>()
    for (const edge of graph.edges) {
      if (!isSupport(edge)) continue
      if (edge.to === goalId && nodes.get(edge.from)?.kind === 'action_ref') ids.add(edge.from)
      if (edge.from === goalId && nodes.get(edge.to)?.kind === 'action_ref') ids.add(edge.to)
    }
    return [...ids]
      .map((id) => nodes.get(id))
      .filter((node): node is ActionRefNode => node != null && node.kind === 'action_ref')
  }

  const query: MotivationQuery = {
    valueView(): ValueViewProjection {
      const aspirations = graph.nodes.filter(
        (node): node is AspirationNode => node.kind === 'aspiration',
      )
      const sharedTension = tension(graph, now)
      const pairs: ValueViewProjection['aspirationPairs'] = []
      for (let i = 0; i < aspirations.length; i += 1) {
        for (let j = i + 1; j < aspirations.length; j += 1) {
          const a = aspirations[i]
          const b = aspirations[j]
          const edge = graph.edges.find(
            (candidate) =>
              candidate.kind === 'conflict' &&
              ((candidate.from === a.id && candidate.to === b.id) ||
                (candidate.from === b.id && candidate.to === a.id)),
          )
          pairs.push({ a: a.id, b: b.id, ...(edge != null ? { edge: { ...edge } } : {}), tension: sharedTension })
        }
      }
      return { ...base(), aspirations, aspirationPairs: pairs }
    },

    planView(): PlanViewProjection {
      const nodes = nodeMap(graph)
      const aspirations = graph.nodes.filter(
        (node): node is AspirationNode => node.kind === 'aspiration',
      )
      const chains = aspirations.map((aspiration) => {
        const goals = goalsOf(aspiration.id, nodes)
        const goalIds = new Set(goals.map((goal) => goal.id))
        const actions: ActionRefNode[] = []
        for (const goal of goals) actions.push(...actionsOf(goal.id, nodes))
        for (const action of actionsOf(aspiration.id, nodes)) actions.push(action)
        const touched = new Set<string>([aspiration.id, ...goalIds, ...actions.map((a) => a.id)])
        const edges = graph.edges
          .filter((edge) => isSupport(edge) && touched.has(edge.from) && touched.has(edge.to))
          .map((edge) => ({ ...edge }))
        return { aspirationId: aspiration.id, goals, actions, edges }
      })
      const grounded = new Set(
        chains.filter((chain) => chain.goals.length > 0).map((chain) => chain.aspirationId),
      )
      return {
        ...base(),
        chains,
        ungroundedAspirations: aspirations.filter((aspiration) => !grounded.has(aspiration.id)),
      }
    },

    growthView(): GrowthViewProjection {
      return {
        ...base(),
        metrics: graph.nodes.map((node) => ({
          id: node.id,
          title: node.title,
          kind: node.kind,
          metric: query.metrics(node.id),
        })),
      }
    },

    conflictView(): ConflictViewProjection {
      const tradeoffs = graph.nodes.filter(
        (node): node is TradeoffNode => node.kind === 'tradeoff',
      )
      const conflicts = graph.edges
        .filter((edge) => edge.kind === 'conflict')
        .map((edge) => {
          const tradeoff = tradeoffs.find((candidate) => candidate.conflictEdgeId === edge.id)
          return {
            edge: { ...edge },
            from: edge.from,
            to: edge.to,
            ...(tradeoff != null ? { tradeoff, annotated: true } : { annotated: false }),
          }
        })
      return {
        ...base(),
        conflicts,
        tradeoffs,
        tension: tension(graph, now),
        potentialConflicts: query.derive('potential_conflict'),
      }
    },

    derive(kind: DerivableEdgeKind): DerivedEdge[] {
      const nodes = nodeMap(graph)
      const supportEdges = graph.edges.filter(isSupport)
      const out = new Map<string, GraphEdge[]>()
      for (const edge of supportEdges) {
        const list = out.get(edge.from) ?? []
        list.push(edge)
        out.set(edge.from, list)
      }
      const result: DerivedEdge[] = []

      if (kind === 'indirect_support') {
        const seen = new Set<string>()
        for (const first of supportEdges) {
          for (const second of out.get(first.to) ?? []) {
            if (second.to === first.from || second.to === first.to) continue
            const direct = supportEdges.some(
              (edge) => edge.from === first.from && edge.to === second.to,
            )
            if (direct) continue
            const id = `derive:${kind}:${first.from}:${second.to}`
            if (seen.has(id)) continue
            seen.add(id)
            result.push(makeDerivedEdge(kind, first.from, second.to, [first.id, second.id]))
          }
        }
      } else if (kind === 'potential_conflict') {
        const aspirations = graph.nodes.filter(
          (node): node is AspirationNode => node.kind === 'aspiration',
        )
        const goalsByAspiration = new Map<string, Set<string>>()
        for (const aspiration of aspirations) {
          const ids = new Set<string>()
          for (const edge of supportEdges) {
            if (edge.to === aspiration.id && nodes.get(edge.from)?.kind === 'goal') {
              ids.add(edge.from)
            }
            if (edge.from === aspiration.id && nodes.get(edge.to)?.kind === 'goal') {
              ids.add(edge.to)
            }
          }
          goalsByAspiration.set(aspiration.id, ids)
        }
        for (let i = 0; i < aspirations.length; i += 1) {
          for (let j = i + 1; j < aspirations.length; j += 1) {
            const a = aspirations[i]
            const b = aspirations[j]
            const conflicts = graph.edges.some(
              (edge) =>
                edge.kind === 'conflict' &&
                ((edge.from === a.id && edge.to === b.id) || (edge.from === b.id && edge.to === a.id)),
            )
            if (conflicts) continue
            const shared = [...(goalsByAspiration.get(a.id) ?? [])].filter((id) =>
              goalsByAspiration.get(b.id)?.has(id),
            )
            if (shared.length === 0) continue
            result.push(makeDerivedEdge(kind, a.id, b.id, shared))
          }
        }
      } else {
        // risk / fragility：只看外部条件的结构特征，查询时投影，不写入图谱
        for (const node of graph.nodes) {
          if (node.kind !== 'external') continue
          const external = node as ExternalNode
          const hit = kind === 'risk' ? isHighFragility(external) : external.concentration >= 0.7
          if (!hit) continue
          const incident = graph.edges.filter(
            (edge) => edge.from === external.id || edge.to === external.id,
          )
          const targets = new Set<string>()
          for (const edge of incident) {
            const other = edge.from === external.id ? edge.to : edge.from
            if (other === external.id || !graph.nodes.some((candidate) => candidate.id === other)) continue
            targets.add(other)
          }
          for (const target of targets) {
            result.push(makeDerivedEdge(kind, external.id, target, incident.map((edge) => edge.id)))
          }
        }
      }
      return sortDerived(result)
    },

    metrics(nodeId: string): MetricResult {
      const node = graph.nodes.find((candidate) => candidate.id === nodeId)
      if (node == null) throw new Error(`[motivation] 节点不存在: ${nodeId}`)
      if (node.kind === 'aspiration' && isAspirationDormant(graph, nodeId, now)) {
        return { band: 'dormant', basisTopologyVersion: graph.topologyVersion }
      }
      if (node.kind === 'external') return fragility(node, graph)
      return nourishment(graph, nodeId, undefined, now)
    },
  }

  return query
}

/** 文案查询：仅做中性描述，不参与计算；视图可安全展示 */
export { describeFragility, DEFAULT_DORMANCY_DAYS }
