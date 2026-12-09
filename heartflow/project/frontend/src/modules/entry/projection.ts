// ============================================================
// 统一条目 · 投影层（Entry → 旧实体形状）
// ============================================================
// 阶段 0 核心：把 Entry 还原成 Note / EmotionRecord / KnowledgeNode
// 的旧形状，让 105 个消费方零类型改动。
// 纯函数：不读写存储、不 import store/vue，消费方深路径导入。
//
// 迁移保真（滕拍板两细节）：
//   - Note.title/content：优先读 legacy.title，不靠 body 首行猜
//   - KnowledgeRelation.type：link.legacyType 还原，映射有损但可逆

import type { Entry, EntryBody } from './types'
import type { Note, EmotionRecord } from '../../types'
import type { KnowledgeNode } from '../knowledge/types'

/** 取条目的纯文本（拼接 mixed 的文本段，图片/音频取用户写的 caption/转写） */
export function entryText(body: EntryBody): string {
  if (body.kind === 'text') return body.text
  if (body.kind === 'image') return body.caption ?? ''
  if (body.kind === 'audio') return body.transcript?.text ?? ''
  return body.parts
    .map((p) => (p.kind === 'text' ? p.text : p.kind === 'image' ? (p.caption ?? '') : (p.transcript?.text ?? '')))
    .filter(Boolean)
    .join('\n')
}

/** Entry → Note 旧形状（字段集与 types/index.ts Note 严格一致） */
export function projectNote(entry: Entry): Note {
  const text = entryText(entry.body)
  const title = entry.legacy?.title ?? text.split('\n')[0] ?? ''
  const content = entry.legacy?.content ?? (title ? text.slice(title.length).replace(/^\n/, '') : text)
  return {
    id: entry.id,
    title,
    content,
    tags: entry.tags.filter((t) => t.origin === 'user').map((t) => t.value),
    createdAt: entry.timeline.recordedAt,
    updatedAt: entry.updatedAt,
    ...(entry.legacy?.archived !== undefined ? { archived: entry.legacy.archived } : {}),
    ...(entry.legacy?.deletedAt !== undefined ? { deletedAt: entry.legacy.deletedAt } : {}),
    ...(entry.legacy?.roomId !== undefined ? { roomId: entry.legacy.roomId } : {}),
    ...(entry.legacy?.due !== undefined ? { due: entry.legacy.due } : {}),
    ...(entry.legacy?.assignee !== undefined ? { assignee: entry.legacy.assignee } : {}),
    ...(entry.legacy?.priority !== undefined ? { priority: entry.legacy.priority } : {}),
    ...(entry.legacy?.isAtomic !== undefined ? { isAtomic: entry.legacy.isAtomic } : {}),
  }
}

/** Entry → EmotionRecord 旧形状 */
export function projectEmotion(entry: Entry): EmotionRecord {
  return {
    id: entry.id,
    type: entry.legacy?.emotionType ?? 'calm',
    note: entryText(entry.body),
    createdAt: entry.timeline.recordedAt,
  }
}

/** Entry → KnowledgeNode 旧形状 */
export function projectKnowledgeNode(entry: Entry): KnowledgeNode {
  return {
    id: entry.id,
    title: entry.legacy?.title ?? entryText(entry.body).split('\n')[0] ?? '',
    desc: entry.legacy?.content ?? entryText(entry.body),
    cat: entry.legacy?.cat ?? 'concept',
    tags: entry.tags.filter((t) => t.origin === 'user').map((t) => t.value),
    createdAt: entry.timeline.recordedAt,
    updatedAt: entry.updatedAt,
    ...(entry.legacy?.roomId !== undefined ? { roomId: entry.legacy.roomId } : {}),
    ...(entry.legacy?.due !== undefined ? { due: entry.legacy.due } : {}),
    ...(entry.legacy?.assignee !== undefined ? { assignee: entry.legacy.assignee } : {}),
    ...(entry.legacy?.priority !== undefined ? { priority: entry.legacy.priority } : {}),
  }
}

/**
 * 按 primarySource.kind 选择投影函数。
 * 返回 unknown —— 调用方（阶段 1 灰度仓储）按需要的实体类型强转。
 */
export function projectByKind(entry: Entry): Note | EmotionRecord | KnowledgeNode {
  switch (entry.primarySource?.kind) {
    case 'emotion':
      return projectEmotion(entry)
    case 'knowledge':
      return projectKnowledgeNode(entry)
    case 'note':
    default:
      return projectNote(entry)
  }
}
