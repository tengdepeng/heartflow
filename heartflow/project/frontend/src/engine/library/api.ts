// ============================================================
// 书架式文章收藏 · 前端 API 层（架构文档 C-2）
//
// 每个函数对应一条 Rust 命令（cmd_lib_*），统一走 tauri-bridge 的
// safeInvoke 封装（自动处理非 Tauri 环境降级与异常）。
// 后端返回 snake_case JSON，本层集中转换为 camelCase 的 TS 接口。
// ============================================================

import { safeInvoke, type CommandResult } from '../tauri-bridge'
import type {
  AddAnnotationInput,
  Article,
  ArticleAnnotation,
  ArticleQuery,
  AddArticleInput,
  AddArticleResult,
  BundleMode,
  Collection,
  DetachResult,
  ImportBundleResult,
  MarkdownExportScope,
  MarkdownExportSummary,
  RelatedArticle,
  SearchHit,
} from './types'

/** 安全解析 metadata_json（后端为字符串，前端需要对象） */
function parseJsonMeta(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    try {
      const v = JSON.parse(raw)
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  return (raw as Record<string, unknown>) ?? {}
}

/** 后端 articles 行（snake_case + metadata_json 字符串）→ Article */
function mapArticle(raw: Record<string, unknown>): Article {
  const meta = parseJsonMeta(raw.metadata_json)
  const rawTags = meta.tags
  const tags = Array.isArray(rawTags)
    ? rawTags.filter((t): t is string => typeof t === 'string')
    : []
  return {
    id: raw.id as string,
    sourceKind: raw.source_kind as Article['sourceKind'],
    sourceAccount: (raw.source_account as string) ?? '',
    author: (raw.author as string) ?? '',
    title: (raw.title as string) ?? '',
    url: (raw.url as string) ?? '',
    urlCanonical: (raw.url_canonical as string) ?? '',
    publishedAt: (raw.published_at as number | null) ?? null,
    contentMdPath: (raw.content_md_path as string) ?? '',
    contentTextPath: (raw.content_text_path as string) ?? '',
    excerpt: (raw.excerpt as string) ?? '',
    wordCount: (raw.word_count as number) ?? 0,
    coverPath: (raw.cover_path as string) ?? '',
    fetchStatus: raw.fetch_status as Article['fetchStatus'],
    fetchError: (raw.fetch_error as string) ?? '',
    assetsPartial: raw.assets_partial === 1,
    fetchedAt: (raw.fetched_at as number | null) ?? null,
    contentHash: (raw.content_hash as string) ?? '',
    readStatus: raw.read_status as Article['readStatus'],
    progress: (raw.progress as number) ?? 0,
    lastReadAt: (raw.last_read_at as number | null) ?? null,
    trashed: raw.trashed === 1,
    trashedAt: (raw.trashed_at as number | null) ?? null,
    createdAt: (raw.created_at as number) ?? 0,
    updatedAt: (raw.updated_at as number) ?? 0,
    metadata: meta,
    tags,
    collectionCount: raw.collection_count as number | undefined,
    sortOrder: raw.sort_order as number | undefined,
    addedAt: raw.added_at as number | undefined,
    contentSource: (raw.content_source as string) ?? '',
  }
}

/** 后端 collections 行 → Collection */
function mapCollection(raw: Record<string, unknown>): Collection {
  return {
    id: raw.id as string,
    kind: raw.kind as Collection['kind'],
    title: (raw.title as string) ?? '',
    subtitle: (raw.subtitle as string) ?? '',
    coverPath: (raw.cover_path as string) ?? '',
    spineColor: (raw.spine_color as string) ?? '',
    sortOrder: (raw.sort_order as number) ?? 0,
    pinned: raw.pinned === 1,
    private: raw.private === 1,
    builtin: raw.builtin === 1,
    createdAt: (raw.created_at as number) ?? 0,
    updatedAt: (raw.updated_at as number) ?? 0,
    metadata: parseJsonMeta(raw.metadata_json),
    articleCount: raw.article_count as number | undefined,
    unreadCount: raw.unread_count as number | undefined,
  }
}

function tryParse<T>(data: string | undefined, fallback: T): T {
  if (!data) return fallback
  try {
    return JSON.parse(data) as T
  } catch {
    return fallback
  }
}

// ───────────────────────── 文集 ─────────────────────────

export function listCollections(): Promise<CommandResult<Collection[]>> {
  return safeInvoke<string>('cmd_lib_list_collections').then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapCollection) }
  })
}

export function createCollection(input: {
  title: string
  subtitle?: string
  spineColor?: string
}): Promise<CommandResult<Collection>> {
  return safeInvoke<string>('cmd_lib_create_collection', { ...input }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: mapCollection(tryParse<Record<string, unknown>>(res.data, {})) }
  })
}

export function updateCollection(
  id: string,
  patch: Partial<
    Pick<Collection, 'title' | 'subtitle' | 'coverPath' | 'spineColor' | 'pinned' | 'private'>
  >,
): Promise<CommandResult<void>> {
  // 转回后端 camelCase 期望的 patch 键
  const body: Record<string, unknown> = {}
  if (patch.title !== undefined) body.title = patch.title
  if (patch.subtitle !== undefined) body.subtitle = patch.subtitle
  if (patch.coverPath !== undefined) body.coverPath = patch.coverPath
  if (patch.spineColor !== undefined) body.spineColor = patch.spineColor
  if (patch.pinned !== undefined) body.pinned = patch.pinned
  if (patch.private !== undefined) body.private = patch.private
  return safeInvoke<void>('cmd_lib_update_collection', { id, patch: JSON.stringify(body) })
}

export function deleteCollection(id: string): Promise<CommandResult<{ removedLinks: number }>> {
  return safeInvoke<string>('cmd_lib_delete_collection', { id }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    const r = tryParse<{ removed_links: number }>(res.data, { removed_links: 0 })
    return { success: true, data: { removedLinks: r.removed_links } }
  })
}

export function reorderCollections(orderedIds: string[]): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_reorder_collections', { orderedIds })
}

// ───────────────────────── 文章 ─────────────────────────

export function addArticle(input: AddArticleInput): Promise<CommandResult<AddArticleResult>> {
  return safeInvoke<string>('cmd_lib_add_article', { input: JSON.stringify(input) }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    const r = tryParse<{ article: Record<string, unknown>; duplicated: boolean }>(res.data, {
      article: {},
      duplicated: false,
    })
    return { success: true, data: { article: mapArticle(r.article), duplicated: r.duplicated } }
  })
}

export function updateArticle(id: string, patch: Partial<Article>): Promise<CommandResult<void>> {
  const body: Record<string, unknown> = {}
  if (patch.title !== undefined) body.title = patch.title
  if (patch.author !== undefined) body.author = patch.author
  if (patch.sourceAccount !== undefined) body.sourceAccount = patch.sourceAccount
  if (patch.url !== undefined) body.url = patch.url
  if (patch.urlCanonical !== undefined) body.urlCanonical = patch.urlCanonical
  if (patch.excerpt !== undefined) body.excerpt = patch.excerpt
  if (patch.wordCount !== undefined) body.wordCount = patch.wordCount
  if (patch.coverPath !== undefined) body.coverPath = patch.coverPath
  if (patch.readStatus !== undefined) body.readStatus = patch.readStatus
  if (patch.progress !== undefined) body.progress = patch.progress
  if (patch.lastReadAt !== undefined) body.lastReadAt = patch.lastReadAt
  if (patch.fetchStatus !== undefined) body.fetchStatus = patch.fetchStatus
  if (patch.fetchError !== undefined) body.fetchError = patch.fetchError
  if (patch.assetsPartial !== undefined) body.assetsPartial = patch.assetsPartial
  if (patch.contentHash !== undefined) body.contentHash = patch.contentHash
  if (patch.metadata !== undefined) body.metadataJson = JSON.stringify(patch.metadata)
  return safeInvoke<void>('cmd_lib_update_article', { id, patch: JSON.stringify(body) })
}

export function deleteArticle(id: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_delete_article', { id })
}

export function restoreArticle(id: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_restore_article', { id })
}

export function purgeArticle(id: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_purge_article', { id })
}

export function listArticles(query: ArticleQuery): Promise<CommandResult<Article[]>> {
  return safeInvoke<string>('cmd_lib_list_articles', { query: JSON.stringify(query) }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapArticle) }
  })
}

// ───────────────────────── 关联 ─────────────────────────

export function attachArticle(
  articleId: string,
  collectionId: string,
  toIndex?: number,
): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_attach_article', { articleId, collectionId, toIndex })
}

export function detachArticle(
  articleId: string,
  collectionId: string,
): Promise<CommandResult<DetachResult>> {
  return safeInvoke<string>('cmd_lib_detach_article', { articleId, collectionId }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    const r = tryParse<{ remaining_collections: number }>(res.data, { remaining_collections: 0 })
    return { success: true, data: { remainingCollections: r.remaining_collections } }
  })
}

export function copyArticleTo(
  articleId: string,
  collectionId: string,
): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_copy_article_to', { articleId, collectionId })
}

export function moveArticleTo(
  articleId: string,
  from: string,
  to: string,
): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_move_article_to', { articleId, fromCollectionId: from, toCollectionId: to })
}

export function reorderArticles(
  collectionId: string,
  orderedArticleIds: string[],
): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_reorder_articles', { collectionId, orderedArticleIds })
}

export function listArticleCollections(articleId: string): Promise<CommandResult<Collection[]>> {
  return safeInvoke<string>('cmd_lib_list_article_collections', { articleId }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapCollection) }
  })
}

// ───────────────────────── 抓取层 ─────────────────────────

/** 把后端返回的 { article, duplicated } 映射成前端类型 */
function mapAddResult(data: string | undefined): CommandResult<AddArticleResult> {
  if (!data) return { success: false, error: 'unknown' }
  const r = tryParse<{ article: Record<string, unknown>; duplicated: boolean }>(data, {
    article: {},
    duplicated: false,
  })
  return { success: true, data: { article: mapArticle(r.article), duplicated: r.duplicated } }
}

/** 抓取一个链接（公众号文章 / 网页）→ 去广告 → Markdown → 落盘 → 入库 */
export function fetchUrl(url: string): Promise<CommandResult<AddArticleResult>> {
  return safeInvoke<string>('cmd_lib_fetch_url', { url }).then((res) => {
    if (!res.success || res.data == null) return { success: false, error: res.error ?? 'unknown' }
    return mapAddResult(res.data)
  })
}

/** 重新抓取已存在的文章（按库里的原链接） */
export function retryFetch(articleId: string): Promise<CommandResult<AddArticleResult>> {
  return safeInvoke<string>('cmd_lib_retry_fetch', { articleId }).then((res) => {
    if (!res.success || res.data == null) return { success: false, error: res.error ?? 'unknown' }
    return mapAddResult(res.data)
  })
}

/** 新增一条本地笔记（source_kind = note） */
export function addNote(title: string, markdown: string): Promise<CommandResult<AddArticleResult>> {
  return safeInvoke<string>('cmd_lib_add_note', { title, markdown }).then((res) => {
    if (!res.success || res.data == null) return { success: false, error: res.error ?? 'unknown' }
    return mapAddResult(res.data)
  })
}

// ───────────────────────── 正文文件（离线读写） ─────────────────────────

/** 读取落盘的 Markdown 正文（相对 library/ 的路径，Rust 侧做路径穿越防护） */
export function readMarkdown(path: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_lib_read_markdown', { path })
}

/** 写入 Markdown 正文（相对 library/ 的路径，Rust 侧自动建父目录） */
export function writeMarkdown(path: string, content: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_write_markdown', { path, content })
}

/** 读取库内纯文本正文（复用同一条读取通道，路径指向 txt/ 下的文件） */
export function readTextFile(path: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_lib_read_markdown', { path })
}

// ───────────────────────── 文章级划线 / 想法 ─────────────────────────

/** 后端 annotations 行 → ArticleAnnotation */
function mapAnnotation(raw: Record<string, unknown>): ArticleAnnotation {
  return {
    id: raw.id as string,
    articleId: raw.article_id as string,
    startOffset: (raw.start_offset as number) ?? 0,
    endOffset: (raw.end_offset as number) ?? 0,
    quotedText: (raw.quoted_text as string) ?? '',
    color: (raw.color as string) ?? 'mark',
    note: (raw.note as string) ?? '',
    createdAt: (raw.created_at as number) ?? 0,
    updatedAt: (raw.updated_at as number) ?? 0,
  }
}

/** 列出某篇文章的全部划线 */
export function listAnnotations(articleId: string): Promise<CommandResult<ArticleAnnotation[]>> {
  return safeInvoke<string>('cmd_lib_list_annotations', { articleId }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return {
      success: true,
      data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapAnnotation),
    }
  })
}

/** 新增一条划线 */
export function addAnnotation(
  input: AddAnnotationInput,
): Promise<CommandResult<ArticleAnnotation>> {
  return safeInvoke<string>('cmd_lib_add_annotation', {
    articleId: input.articleId,
    startOffset: input.startOffset,
    endOffset: input.endOffset,
    quotedText: input.quotedText,
    color: input.color ?? null,
    note: input.note ?? null,
  }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return {
      success: true,
      data: mapAnnotation(tryParse<Record<string, unknown>>(res.data, {})),
    }
  })
}

/** 更新划线的颜色 / 想法 */
export function updateAnnotation(
  id: string,
  patch: { color?: string; note?: string },
): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_update_annotation', {
    id,
    color: patch.color ?? null,
    note: patch.note ?? null,
  })
}

/** 删除一条划线 */
export function deleteAnnotation(id: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_delete_annotation', { id })
}

/** 设置文章标签（存 metadata_json.tags；后端去空白去重） */
export function setArticleTags(articleId: string, tags: string[]): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_lib_set_article_tags', {
    articleId,
    tags: JSON.stringify(tags),
  })
}

// ───────────────────────── 检索 ─────────────────────────

export function reindexArticles(): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_lib_reindex')
}

export function searchArticles(query: string, limit?: number): Promise<CommandResult<SearchHit[]>> {
  return safeInvoke<string>('cmd_lib_search', { query, limit }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: tryParse<SearchHit[]>(res.data, []) }
  })
}

/** 相似文章推荐（基于 article_index 共现 term 的加权 Jaccard） */
export function relatedArticles(
  articleId: string,
  limit?: number,
): Promise<CommandResult<RelatedArticle[]>> {
  return safeInvoke<string>('cmd_lib_related_articles', { articleId, limit }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: tryParse<RelatedArticle[]>(res.data, []) }
  })
}

// ───────────────────────── 导入导出（T08） ─────────────────────────

/**
 * 导出整个书库为 bundle（zip：manifest + 三张表 + 正文 + 离线图片）。
 *
 * @param savePath 用户经系统保存对话框选定的目标路径。
 *                 传了则后端**直接写到该路径**（不经 fs 插件，规避 scope 授权问题）；
 *                 不传则后端写到 <app_data_dir>/exports/library-export-<ts>.zip 并返回该路径。
 * @returns 写出的 zip 绝对路径
 */
export function exportBundle(savePath?: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_lib_export_bundle', { savePath: savePath ?? null })
}

/**
 * 导入 bundle。
 *
 * @param path bundle 文件的绝对路径（由系统文件对话框选出）
 * @param mode merge = 跳过已存在；replace = 先清空 articles/collections/关联再导入
 */
export function importBundle(
  path: string,
  mode: BundleMode = 'merge',
): Promise<CommandResult<ImportBundleResult>> {
  return safeInvoke<string>('cmd_lib_import_bundle', { path, mode }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    const r = tryParse<Record<string, unknown>>(res.data, {})
    const num = (v: unknown): number => {
      const n = typeof v === 'number' ? v : Number(v ?? 0)
      return Number.isFinite(n) ? n : 0
    }
    return {
      success: true,
      data: {
        mode: typeof r.mode === 'string' ? r.mode : mode,
        articlesAdded: num(r.articlesAdded),
        articlesSkipped: num(r.articlesSkipped),
        collectionsAdded: num(r.collectionsAdded),
        collectionsSkipped: num(r.collectionsSkipped),
        linksAdded: num(r.linksAdded),
        linksSkipped: num(r.linksSkipped),
        bodyFiles: num(r.bodyFiles),
        assetFiles: num(r.assetFiles),
      },
    }
  })
}

// ───────────────────────── Obsidian 兼容 Markdown 导出（T10） ─────────────────────────

/**
 * 把书库导出为 Obsidian 兼容的 Markdown 目录。
 *
 * @param targetDir 用户经系统文件夹对话框选定的目录（建议作为 Obsidian 库根）
 * @param scope     all / inbox / collection
 * @param collectionId scope=collection 时的文集 id
 * @returns 导出摘要（篇数 / 笔记数 / 图片数 / 索引路径）
 */
export function exportMarkdown(
  targetDir: string,
  scope: MarkdownExportScope = 'all',
  collectionId?: string,
): Promise<CommandResult<MarkdownExportSummary>> {
  return safeInvoke<string>('cmd_lib_export_markdown', {
    targetDir,
    scope,
    collectionId: collectionId ?? null,
  }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    const r = tryParse<Record<string, unknown>>(res.data, {})
    const num = (v: unknown): number => {
      const n = typeof v === 'number' ? v : Number(v ?? 0)
      return Number.isFinite(n) ? n : 0
    }
    return {
      success: true,
      data: {
        articlesExported: num(r.articlesExported),
        notesWritten: num(r.notesWritten),
        assetsCopied: num(r.assetsCopied),
        indexPath: typeof r.indexPath === 'string' ? r.indexPath : '',
        targetDir: typeof r.targetDir === 'string' ? r.targetDir : targetDir,
      },
    }
  })
}
