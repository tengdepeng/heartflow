// ============================================================
// 统一条目 · 存量迁移转换（旧实体 → Entry）
// ============================================================
// 阶段 1 核心：Note / EmotionRecord / KnowledgeNode → Entry 的确定性转换。
// 与 projection.ts 构成往返对：toXEntry(x) → projectX(...) 必须深度相等（diff 脚本验收）。
// 纯函数：不读写存储、不 import store/vue。
//
// 迁移保真（滕拍板两细节 + 迁移设计 §二）：
//   - Note.title/content 原值写 legacy，投影优先读，不靠首行猜
//   - KnowledgeRelation.type 存 link.legacyType，映射有损但可逆
//   - 不造假：occurredAt 缺失留空，不填"迁移时间"冒充发生时间
//   - 旧 tags 无 origin，迁入一律 origin=user / tentative=false

import type { Entry, EntryBody, EntryTag, EntryLink } from './types'
import type { Note, EmotionRecord } from '../../types'
import type { KnowledgeNode, KnowledgeRelation, RelationType } from '../knowledge/types'

const now = (): string => new Date().toISOString()

/** 旧 tags（string[]）→ EntryTag[]，一律标 user / 非 tentative */
function toEntryTags(tags: string[] | undefined): EntryTag[] {
  return Array.isArray(tags)
    ? tags.map((value) => ({ value, dimension: 'domain' as const, origin: 'user' as const, tentative: false }))
    : []
}

/** 可选字段存在（含 null/false/''）才写入 legacy，避免投影时多出 undefined 字段破坏深相等 */
function setLegacy<K extends string, V>(legacy: Partial<Record<K, V>>, key: K, value: V | undefined): void {
  if (value !== undefined) legacy[key] = value
}

/** Note → Entry（body 存 title\ncontent 全文，legacy 保留原值供投影精确还原） */
export function noteToEntry(note: Note, _at: string = now()): Entry {
  const legacy: NonNullable<Entry['legacy']> = {}
  setLegacy(legacy, 'title', note.title)
  setLegacy(legacy, 'content', note.content)
  setLegacy(legacy, 'archived', note.archived)
  setLegacy(legacy, 'deletedAt', note.deletedAt)
  setLegacy(legacy, 'roomId', note.roomId)
  setLegacy(legacy, 'due', note.due)
  setLegacy(legacy, 'assignee', note.assignee)
  setLegacy(legacy, 'priority', note.priority)
  setLegacy(legacy, 'isAtomic', note.isAtomic)
  const body: EntryBody = { kind: 'text', text: [note.title, note.content].filter(Boolean).join('\n') }
  return {
    id: note.id,
    body,
    tags: toEntryTags(note.tags),
    // occurredAt 留空：Note 只有 createdAt（录入时间），没有"发生时间"，不造假补。
    timeline: { recordedAt: note.createdAt },
    links: [],
    metrics: [],
    status: note.archived ? 'archived' : 'normal',
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    primarySource: { kind: 'note', id: note.id },
    legacy,
  }
}

/** EmotionRecord → Entry */
export function emotionToEntry(emotion: EmotionRecord, _at: string = now()): Entry {
  const legacy: NonNullable<Entry['legacy']> = {}
  setLegacy(legacy, 'emotionType', emotion.type)
  return {
    id: emotion.id,
    body: { kind: 'text', text: emotion.note },
    tags: [],
    timeline: { recordedAt: emotion.createdAt },
    links: [],
    metrics: [],
    status: 'normal',
    createdAt: emotion.createdAt,
    updatedAt: emotion.createdAt,
    primarySource: { kind: 'emotion', id: emotion.id },
    legacy,
  }
}

/** KnowledgeNode → Entry */
export function knowledgeNodeToEntry(node: KnowledgeNode, _at: string = now()): Entry {
  const legacy: NonNullable<Entry['legacy']> = {}
  setLegacy(legacy, 'title', node.title)
  setLegacy(legacy, 'content', node.desc)
  setLegacy(legacy, 'cat', node.cat)
  setLegacy(legacy, 'roomId', node.roomId)
  setLegacy(legacy, 'due', node.due)
  setLegacy(legacy, 'assignee', node.assignee)
  setLegacy(legacy, 'priority', node.priority)
  const body: EntryBody = { kind: 'text', text: [node.title, node.desc].filter(Boolean).join('\n') }
  return {
    id: node.id,
    body,
    tags: toEntryTags(node.tags),
    timeline: { recordedAt: node.createdAt },
    links: [],
    metrics: [],
    status: 'normal',
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    primarySource: { kind: 'knowledge', id: node.id },
    legacy,
  }
}

/** RelationType → EntryLinkKind 有损映射（原 type 存 legacyType 可逆还原） */
const RELATION_KIND_MAP: Record<RelationType, EntryLink['kind']> = {
  related: 'mentions',
  causal: 'depends-on',
  belongs: 'about',
  contrast: 'contradicts',
}

/** KnowledgeRelation → EntryLink（迁移知识图谱边时保原 type） */
export function relationToEntryLink(rel: KnowledgeRelation): Omit<EntryLink, 'id'> {
  return {
    from: { kind: 'knowledge', id: rel.sourceId },
    to: { kind: 'knowledge', id: rel.targetId },
    kind: RELATION_KIND_MAP[rel.type],
    createdAt: rel.createdAt,
    tentative: false,
    legacyType: rel.type,
  }
}
