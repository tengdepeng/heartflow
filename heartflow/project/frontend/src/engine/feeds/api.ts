// ============================================================
// 订阅源自动跟进 · 前端 API 层（T13-04）
//
// 每个函数对应一条 Rust 命令（cmd_feed_*，见架构文档 §2.1），
// 统一走 tauri-bridge 的 safeInvoke 封装（自动处理非 Tauri 环境降级与异常）。
// 后端返回 snake_case JSON 字符串，本层集中转换为 camelCase 的 TS 接口。
//
// ⚠️ 类型契约以 `types.ts` 为准（由 T13-03 后端侧同步），本文件只做映射不重新定义。
// ⚠️ 命令实现（src-tauri/src/feeds.rs）尚在 T13-03 推进中，
//    本层严格按架构文档 §2.1 的命令名与参数名对齐；后端落地后无需改动本文件。
// ============================================================

import { safeInvoke, type CommandResult } from '../tauri-bridge'
import type {
  Feed,
  FeedContentSource,
  FeedContentStrategy,
  FeedEntry,
  FeedFetchState,
  FeedKind,
  FeedListItem,
  FeedPatch,
  FeedRefreshItem,
  FeedRefreshResult,
  FeedStatus,
} from './types'

/** 安全解析 JSON 字符串（后端失败/空返回时回落到默认值，不抛异常） */
function tryParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/** SQLite INTEGER 0/1 → boolean（后端序列化成 number 或 boolean 都要兼容） */
function toBool(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw !== 0
  if (typeof raw === 'string') return raw === '1' || raw.toLowerCase() === 'true'
  return false
}

/** 可空数字：null / undefined / 非数字 → null */
function toNumOrNull(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
}

/** 数字：缺失 / 非数字 → 0 */
function toNum(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
}

/** 字符串：缺失 → 空串 */
function toStr(raw: unknown): string {
  return typeof raw === 'string' ? raw : ''
}

/** 可空字符串：缺失 → null */
function toStrOrNull(raw: unknown): string | null {
  return typeof raw === 'string' && raw !== '' ? raw : null
}

/** 枚举收敛：后端若返回未知值则回落到默认值（避免前端因新枚举值崩掉） */
function toEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback
}

const FEED_KINDS = ['rss', 'atom'] as const
const FEED_STATUSES = ['ok', 'error', 'paused', 'pending'] as const
const CONTENT_STRATEGIES = ['auto', 'feed_only', 'fetch_full'] as const
const FETCH_STATES = ['pending', 'ok', 'failed', 'skipped'] as const
const CONTENT_SOURCES = ['feed', 'fetched', 'feed_summary'] as const

/** 安全解析 metadata_json（后端存的是字符串，前端需要对象） */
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

/** 后端 `feeds` 行（snake_case）→ Feed（导出以便单测直接校验映射） */
export function mapFeed(raw: Record<string, unknown>): Feed {
  return {
    id: toStr(raw.id),
    feedUrl: toStr(raw.feed_url),
    feedUrlCanonical: toStr(raw.feed_url_canonical),
    title: toStr(raw.title),
    siteName: toStr(raw.site_name),
    siteUrl: toStr(raw.site_url),
    kind: toEnum<FeedKind>(raw.kind, FEED_KINDS, 'rss'),
    enabled: toBool(raw.enabled),
    status: toEnum<FeedStatus>(raw.status, FEED_STATUSES, 'pending'),
    targetCollectionId: toStr(raw.target_collection_id),
    contentStrategy: toEnum<FeedContentStrategy>(
      raw.content_strategy,
      CONTENT_STRATEGIES,
      'auto',
    ),
    pollIntervalMin: toNum(raw.poll_interval_min),
    nextFetchAt: toNumOrNull(raw.next_fetch_at),
    lastFetchedAt: toNumOrNull(raw.last_fetched_at),
    lastSuccessAt: toNumOrNull(raw.last_success_at),
    etag: toStr(raw.etag),
    lastModified: toStr(raw.last_modified),
    failCount: toNum(raw.fail_count),
    lastError: toStr(raw.last_error),
    lastErrorCode: toStr(raw.last_error_code),
    entryCount: toNum(raw.entry_count),
    createdAt: toNum(raw.created_at),
    updatedAt: toNum(raw.updated_at),
    metadata: parseJsonMeta(raw.metadata_json),
  }
}

/**
 * 后端 `feeds` 列表行 → FeedListItem（实体 + 后端派生的展示字段）
 *
 * ⚠️ 未读数是**派生值**：`feeds` 表无该列，由后端
 * `feed_items JOIN articles WHERE read_status != 'read'` 计数得出 ⇒ 前端只渲染不计算。
 */
export function mapFeedListItem(raw: Record<string, unknown>): FeedListItem {
  return {
    ...mapFeed(raw),
    unreadCount: toNum(raw.unread_count),
    articleCount: toNum(raw.article_count),
  }
}

/** 后端 `feed_items` 行（snake_case）→ FeedEntry（导出以便单测直接校验映射） */
export function mapFeedEntry(raw: Record<string, unknown>): FeedEntry {
  return {
    feedId: toStr(raw.feed_id),
    itemKey: toStr(raw.item_key),
    articleId: toStrOrNull(raw.article_id),
    guid: toStr(raw.guid),
    link: toStr(raw.link),
    title: toStr(raw.title),
    publishedAt: toNumOrNull(raw.published_at),
    contentHash: toStr(raw.content_hash),
    contentSource: toEnum<FeedContentSource>(
      raw.content_source,
      CONTENT_SOURCES,
      'feed',
    ),
    fetchState: toEnum<FeedFetchState>(raw.fetch_state, FETCH_STATES, 'pending'),
    fetchError: toStr(raw.fetch_error),
    discoveredAt: toNum(raw.discovered_at),
    addedAt: toNumOrNull(raw.added_at),
  }
}

/** 刷新明细（逐源） */
export function mapRefreshItem(raw: Record<string, unknown>): FeedRefreshItem {
  return {
    feedId: toStr(raw.feed_id),
    added: toNum(raw.added),
    skipped: toNum(raw.skipped),
    ok: toBool(raw.ok),
    error: toStr(raw.error),
  }
}

/** 刷新摘要 → FeedRefreshResult（导出以便单测） */
export function mapRefreshResult(raw: Record<string, unknown>): FeedRefreshResult {
  const items = Array.isArray(raw.items)
    ? (raw.items as Record<string, unknown>[]).map(mapRefreshItem)
    : []
  return {
    added: toNum(raw.added),
    skipped: toNum(raw.skipped),
    failed: toNum(raw.failed),
    total: toNum(raw.total),
    items,
  }
}

// ───────────────────────── 订阅源 ─────────────────────────

/** 列出全部订阅源（含派生未读数 / 已入库文章数 / last_error / last_success_at） */
export function listFeeds(): Promise<CommandResult<FeedListItem[]>> {
  return safeInvoke<string>('cmd_feed_list').then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return {
      success: true,
      data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapFeedListItem),
    }
  })
}

/**
 * 添加订阅源：**先探测一次**（拉取并解析元信息）确认是合法 feed，再入库；失败不落库。
 * 后端会先做归一化去重，已存在的地址会返回既有那条。
 *
 * ⚠️ 参数名严格对齐架构文档 §2.1（`cmd_feed_add` 只收 `feed_url`）；
 *    添加时的可选设置（标题 / 周期 / 正文策略 / 第三方标记）请在拿到 id 后
 *    用 `updateFeed` 补写 —— 避免前端臆造后端尚未实现的参数名。
 */
export function addFeed(feedUrl: string): Promise<CommandResult<Feed>> {
  return safeInvoke<string>('cmd_feed_add', { feedUrl }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return { success: true, data: mapFeed(tryParse<Record<string, unknown>>(res.data, {})) }
  })
}

/**
 * 改标题 / 启停 / 拉取周期 / 正文策略 / 归属文集 / metadata
 *
 * ⚠️ patch 的键用 **camelCase**（与既有 `cmd_lib_update_article` 一致：
 *    Rust 侧按列名 → camelCase 别名解析），不是 snake_case。
 */
export function updateFeed(id: string, patch: FeedPatch): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_feed_update', { id, patch: JSON.stringify(patch) })
}

/** 删订阅源（feed_items 由 FK CASCADE 自动清理；文章本体保留） */
export function deleteFeed(id: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_feed_delete', { id })
}

/**
 * 手动立即拉取（`id` 传空串 = 全部源）。
 * 与后台定时器共用互斥，不会重复拉取。
 */
export function refreshFeed(id: string): Promise<CommandResult<FeedRefreshResult>> {
  return safeInvoke<string>('cmd_feed_refresh', { id }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return {
      success: true,
      data: mapRefreshResult(tryParse<Record<string, unknown>>(res.data, {})),
    }
  })
}

/** 列出某订阅源已收录条目 */
export function listFeedEntries(feedId: string): Promise<CommandResult<FeedEntry[]>> {
  return safeInvoke<string>('cmd_feed_list_entries', { feedId }).then((res) => {
    if (!res.success || !res.data) return { success: false, error: res.error ?? 'unknown' }
    return {
      success: true,
      data: tryParse<Record<string, unknown>[]>(res.data, []).map(mapFeedEntry),
    }
  })
}

/** 把该源下未读条目关联的文章置为 read（派生语义） */
export function markFeedRead(feedId: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_feed_mark_read', { feedId })
}
