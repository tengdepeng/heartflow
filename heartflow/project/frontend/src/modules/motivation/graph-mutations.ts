// ============================================================
// 动机图谱 · 写入 API（白名单校验 + 事件溯源 + 快照）
// ============================================================
// 设计：架构设计 §2/§3。所有写入经此层，杜绝越界节点/推导边落库（R14/R9）。
// 纯函数：接收 graph 返回新 graph，不直接读写存储（仓储在 engine/storage/motivation-graph.ts）。

import {
  isNodeKind,
  isEdgeKind,
  createEmptyGraph,
  GRAPH_EVENT_LIMIT,
  SNAPSHOT_INTERVAL,
  type MotivationGraphData,
  type MotivationNode,
  type GraphEdge,
  type GraphEventType,
} from './types'

const now = (): string => new Date().toISOString()
const uid = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** 白名单门禁：越界 kind 直接拒绝（R14） */
export function assertNodeAllowed(node: MotivationNode): void {
  if (!isNodeKind(node.kind)) {
    throw new Error(`[motivation] 不允许的节点类型: ${String((node as { kind?: unknown }).kind)}`)
  }
}

export function assertEdgeAllowed(edge: GraphEdge): void {
  if (!isEdgeKind(edge.kind)) {
    throw new Error(`[motivation] 不允许的边类型（推导边不得落库）: ${String(edge.kind)}`)
  }
}

/** 追加事件并做环形裁剪 + 快照（超过间隔时打一份极简摘要） */
function appendEvent(
  graph: MotivationGraphData,
  type: GraphEventType,
  payload: unknown,
): MotivationGraphData {
  const nextSeq = (graph.events.length ? graph.events[graph.events.length - 1].seq : 0) + 1
  const events = [...graph.events, { seq: nextSeq, at: now(), type, payload, topologyVersion: graph.topologyVersion }]
    .slice(-GRAPH_EVENT_LIMIT)

  let snapshots = graph.snapshots
  if (nextSeq % SNAPSHOT_INTERVAL === 0) {
    snapshots = [
      ...snapshots,
      {
        seq: nextSeq,
        topologyVersion: graph.topologyVersion,
        nodes: graph.nodes.map((n) => ({ ...n })) as MotivationNode[],
        edges: graph.edges.map((e) => ({ ...e })),
        summary: `节点 ${graph.nodes.length} · 边 ${graph.edges.length} · v${graph.topologyVersion}`,
      },
    ]
  }

  return { ...graph, events, snapshots }
}

// ------------------------------------------------------------
// 节点 CRUD（均经白名单校验；返回新 graph，不修改入参）
// ------------------------------------------------------------

export function addNode(graph: MotivationGraphData, node: MotivationNode): MotivationGraphData {
  assertNodeAllowed(node)
  if (graph.nodes.some((n) => n.id === node.id)) {
    throw new Error(`[motivation] 节点 id 重复: ${node.id}`)
  }
  return appendEvent(
    { ...graph, nodes: [...graph.nodes, node] },
    'node_add',
    { id: node.id, kind: node.kind },
  )
}

export function updateNode(
  graph: MotivationGraphData,
  id: string,
  patch: Partial<MotivationNode>,
): MotivationGraphData {
  const idx = graph.nodes.findIndex((n) => n.id === id)
  if (idx < 0) throw new Error(`[motivation] 节点不存在: ${id}`)
  if (patch.kind !== undefined && !isNodeKind(patch.kind)) {
    throw new Error(`[motivation] 不允许的节点类型: ${String(patch.kind)}`)
  }
  const next = graph.nodes.slice()
  next[idx] = { ...next[idx], ...patch, updatedAt: now() } as MotivationNode
  return appendEvent({ ...graph, nodes: next }, 'node_update', { id, patch })
}

export function removeNode(graph: MotivationGraphData, id: string): MotivationGraphData {
  if (!graph.nodes.some((n) => n.id === id)) return graph
  // 级联删边，避免悬空引用
  const nodes = graph.nodes.filter((n) => n.id !== id)
  const edges = graph.edges.filter((e) => e.from !== id && e.to !== id)
  return appendEvent({ ...graph, nodes, edges }, 'node_remove', { id })
}

// ------------------------------------------------------------
// 边 CRUD（推导边禁入；拓扑变更 bump version）
// ------------------------------------------------------------

export function addEdge(
  graph: MotivationGraphData,
  edge: Omit<GraphEdge, 'id' | 'createdAt'>,
): MotivationGraphData {
  const full: GraphEdge = { ...edge, id: uid('e'), createdAt: now() }
  assertEdgeAllowed(full)
  if (!graph.nodes.some((n) => n.id === edge.from) || !graph.nodes.some((n) => n.id === edge.to)) {
    throw new Error(`[motivation] 边端点不存在: ${edge.from} -> ${edge.to}`)
  }
  const nextTopology = graph.topologyVersion + 1
  return appendEvent(
    { ...graph, edges: [...graph.edges, full], topologyVersion: nextTopology },
    'edge_add',
    { id: full.id, kind: full.kind, from: full.from, to: full.to },
  )
}

export function updateEdgeWeight(
  graph: MotivationGraphData,
  id: string,
  weight: number,
): MotivationGraphData {
  const idx = graph.edges.findIndex((e) => e.id === id)
  if (idx < 0) throw new Error(`[motivation] 边不存在: ${id}`)
  const edges = graph.edges.slice()
  edges[idx] = { ...edges[idx], weight }
  return appendEvent({ ...graph, edges }, 'edge_update', { id, weight })
}

export function removeEdge(graph: MotivationGraphData, id: string): MotivationGraphData {
  if (!graph.edges.some((e) => e.id === id)) return graph
  return appendEvent(
    {
      ...graph,
      edges: graph.edges.filter((e) => e.id !== id),
      topologyVersion: graph.topologyVersion + 1,
    },
    'edge_remove',
    { id },
  )
}

// ------------------------------------------------------------
// 反思临时态 → 批量确认（R3）
// ------------------------------------------------------------

/** 确认反思：生成校准边需另调 addEdge（reflectionId 关联），此处只落文本态变更 */
export function confirmReflection(
  graph: MotivationGraphData,
  reflectionId: string,
): MotivationGraphData {
  const node = graph.nodes.find((n) => n.id === reflectionId)
  if (!node || node.kind !== 'reflection') {
    throw new Error(`[motivation] 反思节点不存在: ${reflectionId}`)
  }
  const nodes = graph.nodes.map((n) =>
    n.id === reflectionId && n.kind === 'reflection'
      ? { ...n, tentative: false, confirmedAt: now() }
      : n,
  ) as MotivationNode[]
  return appendEvent({ ...graph, nodes }, 'reflection_confirm', { id: reflectionId })
}

/** 丢弃反思：文本保留（节点不删），只标 dismissed，不生成校准边 */
export function dismissReflection(
  graph: MotivationGraphData,
  reflectionId: string,
): MotivationGraphData {
  const nodes = graph.nodes.map((n) =>
    n.id === reflectionId && n.kind === 'reflection' ? { ...n, dismissed: true } : n,
  ) as MotivationNode[]
  return appendEvent({ ...graph, nodes }, 'node_update', { id: reflectionId, dismissed: true })
}

/** 待确认反思数（供图谱页常驻提示，防静默失效） */
export function pendingReflectionCount(graph: MotivationGraphData): number {
  return graph.nodes.filter(
    (n) => n.kind === 'reflection' && n.tentative && !n.dismissed && !n.confirmedAt,
  ).length
}

/** 创建空图谱的便捷导出（供测试/初始化，与 types 保持单一真源） */
export { createEmptyGraph }
