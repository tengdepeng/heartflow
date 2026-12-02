// ============================================================
// 知识炼金 · 产物提交层
// ============================================================
// 把 AlchemyArtifacts 显式提交到各真源：
//   1. 思维导图 → useMindMap().createMap + updateMapRoot（hf:mind_maps）
//   2. 知识图谱 → knowledge-source.upsertNode（hf:knowledge 真源）+ createRelation
//   3. 知识卡 → KNode（cat=insight，带 source 标签）
//   4. 书架 → addArticle（cmd_lib_add_article，本地库）
//
// 全部由 targets 勾选驱动，默认全关（零行为变化）；不自动写，不隐式副作用。
// ============================================================

import { addArticle } from '../../../engine/library/api'
import { useMindMap } from '../../note/mind-map'
import { mapToOutline, outlineTextToNodes } from '../../note/mind-map'
import type { MindNode } from '../../note/mind-map'
import { upsertNode } from '../knowledge-source'
import { createRelation } from '../relation'
import type { KNode } from '../knowledge-tower'
import type { AlchemyArtifacts, AlchemyResult, ArtifactTargets, SourceDoc } from './types'

/** 默认全部不写（UI 必须显式勾选） */
export const EMPTY_TARGETS: ArtifactTargets = {
  mindMap: false,
  knowledgeGraph: false,
  cards: false,
  shelf: false,
}

/** 把大纲配成缩进文本（2 空格 = 1 级），复用现有 parseOutline */
export function outlineToText(doc: SourceDoc, artifacts: AlchemyArtifacts): string {
  // 根节点用文档标题；产物大纲的 level 原样保留
  const root = { level: 0, text: doc.title }
  const lines = [`${root.text}`]
  for (const item of artifacts.outline) {
    // 若首条已是同名 level 0 标题，跳过避免重复根
    if (item.level === 0 && item.text === doc.title) continue
    lines.push(`${'  '.repeat(Math.max(1, item.level))}${item.text}`)
  }
  return lines.join('\n')
}

/** ① 提交思维导图：返回 mapId */
export function commitMindMap(doc: SourceDoc, artifacts: AlchemyArtifacts): string {
  const mind = useMindMap()
  mind.loadMaps()
  const map = mind.createMap(`炼化 · ${doc.title}`, doc.title)
  const nodes = outlineTextToNodes(outlineToText(doc, artifacts))
  if (nodes.length > 0) {
    // outlineTextToNodes 返回的根是 level0 节点；用第一个作为整棵树根
    const root = nodes[0]
    if (nodes.length > 1) {
      const extra = nodes.slice(1)
      // 展平后按 level 挂到根下（栈式）
      let cursor = root
      const stack: Array<{ node: MindNode; level: number }> = [{ node: root, level: 0 }]
      for (const n of extra) {
        const level = Math.max(1, n.level)
        while (stack.length > level) stack.pop()
        const parent = stack[stack.length - 1]?.node ?? root
        n.level = level
        parent.children.push(n)
        stack.push({ node: n, level })
        cursor = n
      }
      void cursor
    }
    mind.updateMapRoot(map.id, root)
  }
  return map.id
}

/** ② 提交知识图谱节点 + 关系：返回 nodeIds / relationIds */
export function commitKnowledgeGraph(
  doc: SourceDoc,
  artifacts: AlchemyArtifacts,
): { nodeIds: string[]; relationIds: string[]; errors: string[] } {
  const nodeIds: string[] = []
  const relationIds: string[] = []
  const errors: string[] = []
  const nameToId = new Map<string, string>()

  // 实体 → KNode（cat=concept，links 带来源标签）
  for (const e of artifacts.entities) {
    const id = `kn_al_${doc.id}_${nameToId.size}`
    const node: KNode = {
      id,
      title: e.name,
      desc: `来源：${doc.title}（出现 ${e.count} 次）`,
      cat: 'concept',
      links: ['炼化', doc.title.slice(0, 20)],
    }
    upsertNode(node)
    nameToId.set(e.name, id)
    nodeIds.push(id)
  }

  // 关系 → hf:knowledge_relations（逐条兜底：单条失败不吞掉已写入的节点）
  for (const r of artifacts.relations) {
    const sourceId = nameToId.get(r.source)
    const targetId = nameToId.get(r.target)
    if (!sourceId || !targetId) continue
    try {
      const relation = createRelation({
        id: `kr_al_${doc.id}_${relationIds.length}`,
        sourceId,
        targetId,
        type: r.type === 'belongs' ? 'belongs' : r.type === 'causal' ? 'causal' : r.type === 'contrast' ? 'contrast' : 'related',
        label: r.evidence.slice(0, 60),
        createdAt: new Date().toISOString(),
      })
      relationIds.push(relation.id)
    } catch (e) {
      // fail-soft：关系写失败不影响节点与其余产物，但如实上报
      errors.push(String(e))
    }
  }
  return { nodeIds, relationIds, errors }
}

/** ③ 提交知识卡：作为 insight 节点写入真源，返回 cardIds */
export function commitCards(doc: SourceDoc, artifacts: AlchemyArtifacts): string[] {
  const ids: string[] = []
  for (const card of artifacts.cards) {
    const id = `kc_al_${card.id}`
    const node: KNode = {
      id,
      title: card.title,
      desc: card.body,
      cat: 'insight',
      links: [...card.tags, `来源:${doc.title.slice(0, 20)}`],
    }
    upsertNode(node)
    ids.push(id)
  }
  return ids
}

/** ④ 提交书架：返回 articleId（失败返回 undefined） */
export async function commitShelf(doc: SourceDoc): Promise<string | undefined> {
  const res = await addArticle({
    sourceKind: doc.kind === 'url' ? 'web' : 'note',
    title: doc.title,
    markdown: doc.markdown,
    excerpt: doc.text.slice(0, 200),
    url: doc.kind === 'url' ? doc.origin : undefined,
    author: doc.meta.author || undefined,
    sourceAccount: doc.meta.sourceAccount || undefined,
  })
  return res.success ? res.data?.article.id : undefined
}

/**
 * 一键提交全部勾选产物（按顺序：导图 → 图谱 → 卡片 → 书架）。
 * 各步独立 try/catch，单步失败不影响其它产物；失败原因写入 result.errors。
 */
export async function commitArtifacts(
  doc: SourceDoc,
  artifacts: AlchemyArtifacts,
  targets: ArtifactTargets,
): Promise<AlchemyResult & { errors: string[] }> {
  const errors: string[] = []
  const created: AlchemyResult['created'] = { nodeIds: [], relationIds: [], cardIds: [] }

  if (targets.mindMap) {
    try { created.mindMapId = commitMindMap(doc, artifacts) } catch (e) { errors.push(`思维导图：${String(e)}`) }
  }
  if (targets.knowledgeGraph) {
    try {
      const r = commitKnowledgeGraph(doc, artifacts)
      created.nodeIds = r.nodeIds
      created.relationIds = r.relationIds
      errors.push(...r.errors.map((e) => `知识图谱关系：${e}`))
    } catch (e) { errors.push(`知识图谱：${String(e)}`) }
  }
  if (targets.cards) {
    try { created.cardIds = commitCards(doc, artifacts) } catch (e) { errors.push(`知识卡：${String(e)}`) }
  }
  if (targets.shelf) {
    try { created.articleId = await commitShelf(doc) } catch (e) { errors.push(`书架：${String(e)}`) }
  }

  return { doc, artifacts, created, targets, errors }
}

/** 导出 mapToOutline 供 UI 使用（保持与 note 模块同构） */
export { mapToOutline }
