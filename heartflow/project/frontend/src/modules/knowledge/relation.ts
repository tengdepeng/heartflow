// ============================================================
// 经略阁 · 知识关系引擎 · CRUD 操作
// ============================================================

import { storage } from '../../engine/storage'
import type { KnowledgeNode, KnowledgeRelation } from './types'

const NODES_KEY = 'hf:knowledge_nodes'
const RELATIONS_KEY = 'hf:knowledge_relations'

// ---- 节点操作（deprecated）----
// 注意：hf:knowledge_nodes 是历史孤儿库，不被任何 UI 真写入。
// 唯一节点真源为 knowledge-source.ts → hf:knowledge（useKnowledgeTower 单例 ref）。
// 以下节点 CRUD 仅保留给 mirror/nl-create.ts 的遗留「计划节点」路径，禁止视图调用。

/** @deprecated 使用 knowledge-source.ts 的 getKnowledgeNodes() 读真源 hf:knowledge。 */
export function getNodes(): KnowledgeNode[] {
  return storage.getKV<KnowledgeNode[]>(NODES_KEY, [])
}

/** @deprecated 写入历史孤儿库；请使用 knowledge-source.ts 的 upsertNode()。 */
function saveNodes(nodes: KnowledgeNode[]): void {
  storage.setKV(NODES_KEY, nodes)
}

/** @deprecated 使用 knowledge-source.ts 的 upsertNode() 写真源 hf:knowledge。 */
export function createNode(node: KnowledgeNode): KnowledgeNode {
  const nodes = getNodes()
  nodes.push(node)
  saveNodes(nodes)
  return node
}

/** @deprecated 使用 knowledge-source.ts 的 updateNodeFields() 写真源 hf:knowledge。 */
export function updateNode(
  id: string,
  data: Partial<Omit<KnowledgeNode, 'id' | 'createdAt'>>,
): KnowledgeNode | null {
  const nodes = getNodes()
  const idx = nodes.findIndex(n => n.id === id)
  if (idx === -1) return null
  nodes[idx] = { ...nodes[idx], ...data, updatedAt: new Date().toISOString() }
  saveNodes(nodes)
  return nodes[idx]
}

/** @deprecated 使用 knowledge-source.ts 的 deleteNodeAndRelations() 删真源并级联清关系。 */
export function deleteNode(id: string): boolean {
  const nodes = getNodes()
  const filtered = nodes.filter(n => n.id !== id)
  if (filtered.length === nodes.length) return false
  saveNodes(filtered)

  // 同时清理关联关系
  const relations = getRelations()
  const remaining = relations.filter(r => r.sourceId !== id && r.targetId !== id)
  if (remaining.length !== relations.length) {
    saveRelations(remaining)
  }

  return true
}

// ---- 关系操作 ----

export function getRelations(): KnowledgeRelation[] {
  return storage.getKV<KnowledgeRelation[]>(RELATIONS_KEY, [])
}

function saveRelations(relations: KnowledgeRelation[]): void {
  storage.setKV(RELATIONS_KEY, relations)
}

export function createRelation(relation: KnowledgeRelation): KnowledgeRelation {
  const relations = getRelations()
  relations.push(relation)
  saveRelations(relations)
  return relation
}

export function deleteRelation(id: string): boolean {
  const relations = getRelations()
  const filtered = relations.filter(r => r.id !== id)
  if (filtered.length === relations.length) return false
  saveRelations(filtered)
  return true
}

/**
 * 删除所有与 nodeId 关联的关系（供星图删除级联）；返回删除条数。
 * 无关联或关系键不存在时不写 storage，避免无谓落盘。
 */
export function deleteRelationsByNode(nodeId: string): number {
  const relations = getRelations()
  const remaining = relations.filter(r => r.sourceId !== nodeId && r.targetId !== nodeId)
  const removed = relations.length - remaining.length
  if (removed > 0) {
    saveRelations(remaining)
  }
  return removed
}

export function getNodeRelations(nodeId: string): KnowledgeRelation[] {
  return getRelations().filter(r => r.sourceId === nodeId || r.targetId === nodeId)
}