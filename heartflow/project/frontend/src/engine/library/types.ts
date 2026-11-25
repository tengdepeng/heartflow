// ============================================================
// 书架式文章收藏 · 前端类型层（架构文档 C-2）
// 后端 Rust 命令返回 snake_case JSON；本层集中做 snake → camel 映射。
// ============================================================

export type SourceKind = 'wechat' | 'web' | 'note'
export type FetchStatus = 'pending' | 'ok' | 'partial' | 'failed'
export type ReadStatus = 'unread' | 'reading' | 'read'
export type CollectionKind = 'inbox' | 'all' | 'collection'
export type ArticleScope = 'collection' | 'inbox' | 'all' | 'trash'
export type ArticleSort = 'custom' | 'added_at' | 'last_read_at' | 'published_at'

/** 文章（相对路径字段均为相对 library/ 的 POSIX 相对路径） */
export interface Article {
  id: string
  sourceKind: SourceKind
  sourceAccount: string
  author: string
  title: string
  url: string
  urlCanonical: string
  publishedAt: number | null
  contentMdPath: string
  contentTextPath: string
  excerpt: string
  wordCount: number
  coverPath: string
  fetchStatus: FetchStatus
  fetchError: string
  assetsPartial: boolean
  fetchedAt: number | null
  contentHash: string
  readStatus: ReadStatus
  progress: number
  lastReadAt: number | null
  trashed: boolean
  trashedAt: number | null
  createdAt: number
  updatedAt: number
  metadata: Record<string, unknown>
  /** 标签（存于 metadata.tags，刻意不建标签表——为知识库底座预留） */
  tags?: string[]
  collectionCount?: number // 列表附加：所属文集数
  sortOrder?: number // 文集内附加：该集排序号
  addedAt?: number // 文集内附加：加入时间
  /** 订阅源条目正文来源（feed_items.content_source）；feed_summary 表示仅有摘要 */
  contentSource?: string
}

/** 文集 */
export interface Collection {
  id: string
  kind: CollectionKind
  title: string
  subtitle: string
  coverPath: string
  spineColor: string
  sortOrder: number
  pinned: boolean
  private: boolean
  builtin: boolean
  createdAt: number
  updatedAt: number
  metadata: Record<string, unknown>
  articleCount?: number // 附加：文章总数
  unreadCount?: number // 附加：未读数
}

export interface AddArticleInput {
  sourceKind: SourceKind
  title: string
  author?: string
  sourceAccount?: string
  url?: string
  publishedAt?: number | null
  markdown?: string
  excerpt?: string
}

export interface ArticleQuery {
  scope: ArticleScope
  collectionId?: string
  filter?: {
    readStatus?: ReadStatus
    sourceKind?: SourceKind
    fetchStatus?: FetchStatus
    keyword?: string
  }
  sort?: ArticleSort
  offset?: number
  limit?: number
}

export interface SearchHit {
  articleId: string
  title: string
  excerpt: string
  score: number
  snippet: string
}

/** 相似文章推荐（基于 article_index 共现 term 的加权 Jaccard，∈ [0,1]） */
export interface RelatedArticle extends Article {
  /** 相似度，越高越相似 */
  score: number
}

export interface DetachResult {
  remainingCollections: number
}

export interface AddArticleResult {
  article: Article
  duplicated: boolean
}

/** 文章级划线 / 想法（阅读层） */
export interface ArticleAnnotation {
  id: string
  articleId: string
  startOffset: number
  endOffset: number
  quotedText: string
  color: string
  note: string
  createdAt: number
  updatedAt: number
}

/** 划线写回参数 */
export interface AddAnnotationInput {
  articleId: string
  startOffset: number
  endOffset: number
  quotedText: string
  color?: string
  note?: string
}

/** 导入模式：merge = 跳过已存在（按 id / url_canonical / content_hash 判定）；replace = 先清空再导入 */
export type BundleMode = 'merge' | 'replace'

/** bundle 清单（与 Rust 端 manifest.json 字段一致，snake_case） */
export interface BundleManifest {
  schema_version: number
  exported_at: number
  articles: number
  collections: number
  links: number
  body_files: number
  asset_files: number
}

/** 导入结果摘要（Rust 端 camelCase 序列化） */
export interface ImportBundleResult {
  mode: string
  articlesAdded: number
  articlesSkipped: number
  collectionsAdded: number
  collectionsSkipped: number
  linksAdded: number
  linksSkipped: number
  bodyFiles: number
  assetFiles: number
}

/** Obsidian 兼容 Markdown 导出摘要（Rust 端 camelCase 序列化） */
export interface MarkdownExportSummary {
  articlesExported: number
  notesWritten: number
  assetsCopied: number
  indexPath: string
  targetDir: string
}

/** Markdown 导出作用域（与列表 scope 一致） */
export type MarkdownExportScope = 'all' | 'inbox' | 'collection'
