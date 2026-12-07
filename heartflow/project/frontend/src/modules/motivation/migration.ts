// ============================================================
// 动机图谱 · Goal 单父树 → 图 的迁移 / 回滚（架构 §7.1 / R5）
// ============================================================
// 分层约定：
//   - migrateGoalsToGraph 是纯函数：只复用 graph-mutations 原语，不读写存储、不改入参。
//   - backupBeforeMigration / rollbackMigration 是 IO 混合导出，深路径 import storage。
// 备份时机：编排层在调用 migrateGoalsToGraph **之前**显式调用 backupBeforeMigration(graph)，
//   从而让迁移本体保持纯函数。备份函数自带首次迁移守卫：图中已有 goal_migrated 节点时
//   不再写入，避免第二次迁移覆盖首次备份（回滚点始终只有一个）。
// 不新增 barrel 导出，消费方一律深路径导入。

import { getKV, removeKV, setKV } from '../../engine/storage/kv'
import { getGraph, setGraph } from '../../engine/storage/motivation-graph'
import type { Goal } from '../goal/types'
import { addEdge, addNode } from './graph-mutations'
import type { GoalNode, MotivationGraphData } from './types'

export interface MigrationResult {
  graph: MotivationGraphData
  nodesAdded: number
  edgesAdded: number
  /**
   * 跳过计数：无效/重复的 Goal 整条计 1（不再重复计它的边）；
   * 其余为父 Goal 缺失 / 自环 / 重复边造成的跳过。
   */
  skipped: number
}

/** 备份键（迁移前把原 graph 存这里，供回滚） */
export const MIGRATION_BACKUP_KEY = 'hf:motivation:migration-backup'

const MIGRATED_ID_PREFIX = 'goal_migrated:'
const MIGRATED_EDGE_KIND = 'support_migrated' as const

function migratedNodeId(goalId: string): string {
  return `${MIGRATED_ID_PREFIX}${goalId}`
}

function validGoalId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function hasMigratedNodes(graph: MotivationGraphData): boolean {
  return graph.nodes.some((node) => node.id.startsWith(MIGRATED_ID_PREFIX))
}

/** 备份形状校验：缺字段/脏值视为无备份，回滚安全返回当前图 */
function isGraphLike(value: unknown): value is MotivationGraphData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Partial<MotivationGraphData>
  return (
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.edges) &&
    Array.isArray(candidate.events) &&
    Array.isArray(candidate.snapshots) &&
    typeof candidate.topologyVersion === 'number' &&
    typeof candidate.dormancyDays === 'number'
  )
}

function readBackup(): MotivationGraphData | null {
  // 中性默认 null：getKV(key, []) 遇存储里的 JSON 字符串会被归一化成 [] 吞掉备份。
  const raw = getKV<unknown>(MIGRATION_BACKUP_KEY, null)
  if (typeof raw !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isGraphLike(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * 备份原图（IO）。JSON 字符串落 KV：天然深拷贝，后续对 graph 的改动污染不到备份。
 * 幂等：图中已有迁移节点时不写，避免第二次备份覆盖首次回滚点。
 * 编排层负责在 migrateGoalsToGraph 之前调用；本函数不修改入参。
 */
export function backupBeforeMigration(graph: MotivationGraphData): void {
  if (hasMigratedNodes(graph)) return
  setKV(MIGRATION_BACKUP_KEY, JSON.stringify(graph))
}

/**
 * 存量 Goal 单父树 → 动机图谱（纯函数，不改 goals / graph）。
 * - 每个有效 Goal 建 GoalNode{ sourceGoalId }，id 稳定 = `goal_migrated:${goal.id}`。
 * - parentId 指向本批 Goal 时建 support_migrated 边（from=子，to=父，pendingConfirm）。
 * - 不自动建 conflict / calibrate 边。
 * - dormant 状态写入 migratedFromStatus，不修改原 Goal。
 * - 幂等：按 sourceGoalId 去重节点，按 from-to-kind 去重边。
 * - 复用 addNode/addEdge，保留白名单校验、事件溯源与拓扑 bump。
 */
export function migrateGoalsToGraph(
  goals: Goal[],
  graph: MotivationGraphData,
): MigrationResult {
  const sourceIdsInGraph = new Set<string>(
    graph.nodes
      .filter((node): node is GoalNode => node.kind === 'goal' && node.sourceGoalId !== undefined)
      .map((node) => node.sourceGoalId as string),
  )
  const nodeIdsInGraph = new Set<string>(graph.nodes.map((node) => node.id))
  const edgeKeys = new Set<string>(
    graph.edges.map((edge) => `${edge.from}|${edge.to}|${edge.kind}`),
  )

  // 1) 先筛出有效且唯一的 Goal；空 id / 重复 id 整条跳过（连同它的边）。
  const accepted: Goal[] = []
  const acceptedIds = new Set<string>()
  let skipped = 0
  for (const goal of goals) {
    if (!goal || !validGoalId(goal.id)) {
      skipped += 1
      continue
    }
    const nodeId = migratedNodeId(goal.id)
    if (sourceIdsInGraph.has(goal.id) || nodeIdsInGraph.has(nodeId) || acceptedIds.has(goal.id)) {
      skipped += 1
      continue
    }
    acceptedIds.add(goal.id)
    accepted.push(goal)
  }

  // 2) 建节点（addNode 负责白名单与 node_add 事件）。
  let next = graph
  let nodesAdded = 0
  for (const goal of accepted) {
    const node: GoalNode = {
      id: migratedNodeId(goal.id),
      kind: 'goal',
      title: goal.title,
      createdAt: goal.createdAt,
      updatedAt: goal.updatedAt,
      sourceGoalId: goal.id,
      // 只保留 dormant 这一条历史痕迹；不复制正文，也不引入 aspiration 的 band。
      ...(goal.status === 'dormant' ? { migratedFromStatus: 'dormant' as const } : {}),
    }
    next = addNode(next, node)
    nodesAdded += 1
  }

  // 3) 建迁移推定边（addEdge 负责拓扑 bump 与 edge_add 事件）。
  let edgesAdded = 0
  for (const goal of accepted) {
    const parentId: unknown = goal.parentId
    // 根节点没有 parentId 属正常形态，不计入 skipped。
    if (parentId === undefined || (typeof parentId === 'string' && parentId.trim() === '')) {
      continue
    }
    if (!validGoalId(parentId) || parentId === goal.id || !acceptedIds.has(parentId)) {
      skipped += 1
      continue
    }
    const from = migratedNodeId(goal.id)
    const to = migratedNodeId(parentId)
    const key = `${from}|${to}|${MIGRATED_EDGE_KIND}`
    if (edgeKeys.has(key)) {
      skipped += 1
      continue
    }
    edgeKeys.add(key)
    next = addEdge(next, {
      from,
      to,
      kind: MIGRATED_EDGE_KIND,
      pendingConfirm: true,
    })
    edgesAdded += 1
  }

  return { graph: next, nodesAdded, edgesAdded, skipped }
}

/**
 * 回滚迁移（IO 混合）：从备份恢复原图并清除备份键。
 * 无备份 / 备份脏值 → 返回当前图，restored=false，不崩。
 */
export function rollbackMigration(): { graph: MotivationGraphData; restored: boolean } {
  const backup = readBackup()
  if (!backup) return { graph: getGraph(), restored: false }
  setGraph(backup)
  removeKV(MIGRATION_BACKUP_KEY)
  return { graph: backup, restored: true }
}
