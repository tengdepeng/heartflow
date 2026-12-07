// ============================================================
// 动机图谱 · 事件流回放（架构 §2.3 / R13）
// ============================================================
// 纯函数：只依赖 types.ts；不碰存储 / vue / 组件，不新增 barrel 导出。
// 摘要口径（写在这里，防止后人误读）：
//   X 新增 = node_add 事件累计数（含迁移导入的 GoalNode）。
//   Y 校准 = weight_calibrate 事件累计数；校准边 edge_add 不重复计入，避免同一动作双计。
//   Z 沉寂 = 该切片节点集合中 migratedFromStatus === 'dormant' 的 GoalNode 数。
//     志向沉寂由 metrics.ts::isAspirationDormant 单独判定（依赖最近投入与当前时刻），
//     不混入回放摘要，使同一事件流上的文案可复现、不随读取时刻漂移。
// 快照没有事件时间字段，故快照切片 at = null；当前切片取最后一条事件的时间。

import type { GraphEventType, MotivationGraphData, MotivationNode } from './types'

/** 从事件流生成时间切片摘要（每个 snapshot 一条 + 当前状态一条） */
export interface ReplaySlice {
  seq: number
  at: string | null
  topologyVersion: number
  summary: string
}

function summaryFor(
  events: MotivationGraphData['events'],
  upToSeq: number,
  nodes: MotivationNode[],
): string {
  let added = 0
  let calibrated = 0
  for (const event of events) {
    if (event.seq > upToSeq) continue
    if (event.type === 'node_add') added += 1
    else if (event.type === 'weight_calibrate') calibrated += 1
  }
  let dormant = 0
  for (const node of nodes) {
    if (node.kind === 'goal' && node.migratedFromStatus === 'dormant') dormant += 1
  }
  return `新增 ${added} · 校准 ${calibrated} · 沉寂 ${dormant}`
}

/**
 * 极简摘要：新增 X · 校准 Y · 沉寂 Z（R13）。
 * 空事件流返回一条「暂无记录」当前切片，调用方无需判空分支。
 */
export function buildReplaySlices(graph: MotivationGraphData): ReplaySlice[] {
  const lastEvent = graph.events.length ? graph.events[graph.events.length - 1] : null
  if (!lastEvent) {
    return [{
      seq: 0,
      at: null,
      topologyVersion: graph.topologyVersion,
      summary: '暂无记录',
    }]
  }

  const slices: ReplaySlice[] = graph.snapshots.map((snapshot) => ({
    seq: snapshot.seq,
    at: null,
    topologyVersion: snapshot.topologyVersion,
    summary: summaryFor(graph.events, snapshot.seq, snapshot.nodes),
  }))

  slices.push({
    seq: lastEvent.seq,
    at: lastEvent.at,
    topologyVersion: graph.topologyVersion,
    summary: summaryFor(graph.events, lastEvent.seq, graph.nodes),
  })
  return slices
}

/**
 * 拓扑版本提示：跨拓扑版本时给出「图结构已变化」的事实陈述。
 * 同版本返回 null（可比）；不同版本返回温和陈述，无禁用词、无行动字段。
 */
export function topologyCompareHint(
  baseVersion: number,
  currentVersion: number,
): { message: string; changed: true } | null {
  if (baseVersion === currentVersion) return null
  return {
    message: `图结构已变化（v${baseVersion} → v${currentVersion}），之前的数值与当前不在同一结构下，不宜直接比较。`,
    changed: true,
  }
}

/** 从事件流统计某类事件的数量（纯函数，供测试与摘要复用） */
export function countEventsByType(
  graph: MotivationGraphData,
  type: GraphEventType,
): number {
  let count = 0
  for (const event of graph.events) {
    if (event.type === type) count += 1
  }
  return count
}
