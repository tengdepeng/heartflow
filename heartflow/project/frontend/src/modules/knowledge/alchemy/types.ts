// ============================================================
// 知识炼金 · 统一契约
// ============================================================
// 任意内容（链接 / 粘贴文本 / 本地文件 / 图片 OCR）→ 归一化 SourceDoc
// → 本地启发式提取 → 多形态产物（大纲 / 实体 / 关系 / 知识卡）
//
// 约束：本目录全部为纯函数或显式 I/O 门面，默认零网络、零副作用；
// 所有提取结果可解释、可重试、可丢弃，不自动写真源（由 artifacts.ts 显式提交）。
// ============================================================

/** 输入源类型 */
export type SourceKind = 'url' | 'text' | 'file' | 'image'

/** 归一化后的源文档 —— alchemy 的唯一输入契约 */
export interface SourceDoc {
  /** 稳定标识（同内容同 id，便于去重） */
  id: string
  kind: SourceKind
  title: string
  /** Markdown 正文（图片以 ![alt](path) 占位） */
  markdown: string
  /** 纯文本正文（去 Markdown 记号） */
  text: string
  /** 来源地址 / 文件名 / 剪贴板标记 */
  origin: string
  /** 作者 / 公众号名等元数据 */
  meta: Record<string, string>
  /** 图片路径列表（本地缓存或 data URL） */
  images: string[]
  /** 是否已做 OCR（图片源） */
  ocrApplied: boolean
}

/** 大纲条目：level 从 0 起，可直接喂 parseOutline / outlineToNodes */
export interface AlchemyOutlineItem {
  level: number
  text: string
}

/** 提取出的实体 */
export interface AlchemyEntity {
  name: string
  /** 出现次数 */
  count: number
  /** 首次出现位置（字符偏移） */
  firstAt: number
  /** 来源：标题 / 加粗 / 中文词组 / 英文词 / 书名号 */
  source: 'heading' | 'bold' | 'cjk' | 'latin' | 'bracket'
}

/** 提取出的关系 */
export interface AlchemyRelation {
  source: string
  target: string
  /** related 共现 / belongs 层级 / causal 因果 / contrast 对比 */
  type: 'related' | 'belongs' | 'causal' | 'contrast'
  /** 触发关系的原文片段（可解释性） */
  evidence: string
  /** 共现次数 / 规则权重 */
  weight: number
}

/** 知识卡：一段可独立复读的知识 */
export interface AlchemyCard {
  id: string
  title: string
  body: string
  tags: string[]
  /** 来源段落序号 */
  paragraph: number
}

/** 一次提取的完整产物 */
export interface AlchemyArtifacts {
  outline: AlchemyOutlineItem[]
  entities: AlchemyEntity[]
  relations: AlchemyRelation[]
  cards: AlchemyCard[]
  /** 提取统计（供 UI 展示与验收） */
  stats: {
    chars: number
    paragraphs: number
    headings: number
    entityCount: number
    relationCount: number
    cardCount: number
    /** 是否触发了降级（正文过短 / 无标题层级等） */
    degraded: boolean
  }
}

/** 提取参数（全部可选，默认值保证零行为变化） */
export interface ExtractOptions {
  /** 最大实体数，默认 24 */
  maxEntities?: number
  /** 最大关系数，默认 40 */
  maxRelations?: number
  /** 最大知识卡数，默认 12 */
  maxCards?: number
  /** 共现最小次数，默认 2 */
  minCoOccurrence?: number
  /** 中文词组最短/最长长度，默认 2/6 */
  cjkMin?: number
  cjkMax?: number
}

/** 产物提交勾选（UI 用） */
export interface ArtifactTargets {
  mindMap?: boolean
  knowledgeGraph?: boolean
  cards?: boolean
  shelf?: boolean
}

/** 炼金结果（供 UI 展示与跳转） */
export interface AlchemyResult {
  doc: SourceDoc
  artifacts: AlchemyArtifacts
  /** 各产物的落库 id */
  created: {
    mindMapId?: string
    nodeIds: string[]
    relationIds: string[]
    cardIds: string[]
    articleId?: string
  }
  targets: ArtifactTargets
}
