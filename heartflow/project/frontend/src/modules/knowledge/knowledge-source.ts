// ============================================================
// 经略阁 / 知识星图 · 知识节点唯一真源门面
// ============================================================
// 真源约定（架构裁决 A / 共享约定 1-4）：
//   - 节点：hf:knowledge，经 useKnowledgeTower() 的模块级单例 ref 读写；
//   - 关系：hf:knowledge_relations，委托 relation.ts 的关系 CRUD；
//   - 禁止任何视图或本门面写 hf:knowledge_nodes（孤儿库）。
// 本模块是节点写入的全局唯一路径，StarMapView 与经略阁共享同一 ref，不建本地副本。
// ============================================================

import { useKnowledgeTower } from './knowledge-tower'
import type { KNode } from './knowledge-tower'
import { getRelations as getRelationsFromStore, deleteRelationsByNode } from './relation'
import type { KnowledgeCategory, KnowledgeNode, KnowledgeRelation } from './types'
import { storage } from '../../engine/storage'
import { pruneCardRefs, KB_POSITIONS_KEY } from './knowledge-boards'
import type { BoardPositions } from './knowledge-boards'

/**
 * KNode → KnowledgeNode 适配（与 knowledge-bridge.ts 现有适配同构）。
 * StarMap3D 只消费 id/title/cat/desc，其余字段为占位以复用其 props 类型。
 */
export function toKnowledgeNode(k: KNode): KnowledgeNode {
  return {
    id: k.id,
    title: k.title,
    desc: k.desc,
    cat: k.cat as KnowledgeCategory,
    // 真源 KNode 的标签字段是 links（见 StarMapView:138 注释与编辑回填），
    // 映射到 KnowledgeNode.tags，供间隔复习难度计算/版本快照等下游消费。
    // 兼容历史/外部导入节点可能携带的 tags 字段；两者皆无则 fail-soft 回退空数组。
    tags: [...(k.links ?? (k as unknown as { tags?: string[] }).tags ?? [])],
    // 扩展属性透传：旧节点缺字段时保持 undefined/null，绝不编造时间或默认值。
    due: k.due ?? null,
    priority: k.priority,
    roomId: k.roomId,
    createdAt: k.createdAt ?? '',
    updatedAt: k.updatedAt ?? '',
  }
}

/**
 * 真源读取：从 useKnowledgeTower 的单例 ref 派生，供星图展示（非本地副本）。
 * @returns 适配后的知识节点数组
 */
export function getKnowledgeNodes(): KnowledgeNode[] {
  return useKnowledgeTower().nodes.value.map(toKnowledgeNode)
}

/** 关系读取：委托 relation.ts 的 hf:knowledge_relations。 */
export function getRelations(): KnowledgeRelation[] {
  return getRelationsFromStore()
}

/**
 * 挂载时从 hf:knowledge 灌入单例 ref（幂等，以 storage 为准）。
 */
export function loadNodes(): void {
  useKnowledgeTower().load()
}

/**
 * 新增或替换真源节点（唯一节点写路径）。
 * @param node 完整的 KNode（id 存在则覆盖，否则追加）
 * @returns 写入后的节点
 */
export function upsertNode(node: KNode): KNode {
  const tower = useKnowledgeTower()
  const idx = tower.nodes.value.findIndex((n) => n.id === node.id)
  if (idx === -1) {
    tower.nodes.value.push(node)
  } else {
    tower.nodes.value[idx] = node
  }
  tower.saveNodes()
  return node
}

/**
 * 局部更新真源节点字段；节点不存在时返回 null（不写 storage）。
 * @param id 节点 id
 * @param patch 允许更新的字段（KNode 的 links 对应星图的标签）
 */
export function updateNodeFields(
  id: string,
  patch: Partial<Pick<KNode, 'title' | 'desc' | 'cat' | 'links'>>,
): KNode | null {
  const tower = useKnowledgeTower()
  const node = tower.nodes.value.find((n) => n.id === id)
  if (!node) return null
  // 就地改单例 ref，保证星图与经略阁共享响应式更新。
  Object.assign(node, patch)
  tower.saveNodes()
  return node
}

/**
 * 删除真源节点并级联清理关联关系；节点不存在时返回 false。
 * @param id 节点 id
 */
export function deleteNodeAndRelations(id: string): boolean {
  const tower = useKnowledgeTower()
  const idx = tower.nodes.value.findIndex((n) => n.id === id)
  if (idx === -1) return false
  tower.nodes.value.splice(idx, 1)
  tower.saveNodes()
  deleteRelationsByNode(id)
  // G3：级联清理知识白板中该卡片的引用（只删引用，不碰其它板 / 正文）
  try {
    const raw = storage.getKV<BoardPositions>(KB_POSITIONS_KEY, {})
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      storage.setKV(KB_POSITIONS_KEY, pruneCardRefs(raw, id))
    }
  } catch {
    /* fail-soft：白板位置数据异常时不阻断节点删除 */
  }
  return true
}
