// ============================================================
// 存储 · 动机图谱领域模块
// ============================================================
// 复用现有 StorageBackend（加密/导出/备份链），不另起 IndexedDB。
// 与 engine/storage/goal.ts 同范式：loadSchema/saveSchema + snapshot 拷贝。

import { loadSchema, saveSchema, snapshotList } from './core'
import { createEmptyGraph } from '../../modules/motivation/types'
import type {
  MotivationGraphData,
  MotivationNode,
  GraphEdge,
} from '../../modules/motivation/types'

/** 读取图谱：每次返回新对象 + 新数组，防止就地修改污染 _schemaCache */
export function getGraph(): MotivationGraphData {
  const g = loadSchema().motivationGraph
  if (!g) return createEmptyGraph()
  return {
    ...g,
    nodes: snapshotList(g.nodes) as MotivationNode[],
    edges: snapshotList(g.edges) as GraphEdge[],
    events: snapshotList(g.events),
    snapshots: snapshotList(g.snapshots),
  }
}

/** 整体替换图谱（不做白名单校验；校验在 mutations 层，保留仓储的纯粹性） */
export function setGraph(graph: MotivationGraphData): void {
  const s = loadSchema()
  s.motivationGraph = graph
  saveSchema(s)
}
