// ============================================================
// 阅览殿 · 书籍结构化视图的只读投影
// ============================================================
// 把「块正文」投影成知识炼金的 SourceDoc / artifacts，供著书工作台的
// 思维导图与知识图谱双视图消费。
//
// 宪法：只读、不写真源、不联网。
//   · 输入只有本书当前块，不混入其它笔记/书架数据；
//   · 复用 alchemy 的纯函数提取（大纲 / 实体 / 关系 / 卡片），
//     每条关系保留 evidence 原文，可人工核验；
//   · 不产生「示例实体」或虚构连线：空正文就返回空结果。
// ============================================================

import { alchemize, normalizeDoc } from '../knowledge/alchemy/extract'
import type { AlchemyArtifacts, AlchemyOutlineItem, SourceDoc } from '../knowledge/alchemy/types'
import { blocksToMarkdown, type BookBlock } from './book-blocks'

export interface BookInsight {
  doc: SourceDoc
  artifacts: AlchemyArtifacts
  /** 有可提取的正文（图/视频无说明时不算） */
  hasContent: boolean
}

/** 结构化视图的轻量提取参数：视图内展示够用，避免大书卡顿 */
const VIEW_EXTRACT_OPTIONS = {
  maxEntities: 16,
  maxRelations: 24,
  maxCards: 0,
}

/**
 * alchemize 的 extractOutline 在「只有 1 个标题」时会走段落降级分支，
 * 把真实标题丢掉。这里把块里的标题按原层级补回大纲（同源真实文字，
 * 不造中间节点），降级出来的段落句仍保留，按 level|text 去重。
 */
function mergeRealHeadings(blocks: BookBlock[], raw: AlchemyOutlineItem[]): AlchemyOutlineItem[] {
  const headings: AlchemyOutlineItem[] = []
  for (const b of blocks) {
    if (b.type === 'heading' && b.text.trim()) {
      headings.push({ level: Math.max(1, b.level - 1), text: b.text.trim() })
    }
  }
  if (!headings.length) return raw
  const seen = new Set<string>()
  const out: AlchemyOutlineItem[] = []
  for (const item of [...headings, ...raw]) {
    const key = `${item.level}|${item.text}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

/**
 * 从块正文构建一次结构化视图数据。纯函数：不写 storage，不发网络请求。
 * bookId 只用于稳定 doc.id / origin，不参与内容生成。
 */
export function buildBookInsight(bookId: string, title: string, blocks: BookBlock[]): BookInsight {
  const markdown = blocksToMarkdown(blocks)
  const doc = normalizeDoc({
    id: `book:${bookId || 'unsaved'}`,
    kind: 'text',
    title: title.trim() || '未命名书',
    markdown,
    origin: `book:${bookId}`,
    meta: {},
    images: [],
    ocrApplied: false,
  })
  const artifacts = alchemize(doc, VIEW_EXTRACT_OPTIONS)
  return {
    doc,
    artifacts: { ...artifacts, outline: mergeRealHeadings(blocks, artifacts.outline) },
    hasContent: doc.text.trim().length > 0,
  }
}
