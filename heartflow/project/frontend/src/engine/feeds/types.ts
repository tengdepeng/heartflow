// ============================================================
// 书架式文章收藏 · 订阅源前端类型层（架构文档 §2.2）
//
// 后端 Rust 命令（cmd_feed_*）返回 snake_case JSON；
// 本层只声明 **camelCase** 的 TS 接口，snake → camel 的映射集中在 api.ts。
//
// 字段来源：
//   - 实体字段：architecture §1.1 的 `feeds` / `feed_items` 两张表
//   - 派生字段：§2.1「cmd_feed_list 含派生未读数」⇒ 未读数由后端
//     （feed_items JOIN articles）派生，前端**只渲染不计算**
// ============================================================

/** 订阅源格式（feeds.kind） */
export type FeedKind = 'rss' | 'atom'

/** 订阅源运行状态（feeds.status） */
export type FeedStatus = 'ok' | 'error' | 'paused' | 'pending'

/** 正文策略（feeds.content_strategy） */
export type FeedContentStrategy = 'auto' | 'feed_only' | 'fetch_full'

/** 条目正文来源（feed_items.content_source） */
export type FeedContentSource = 'feed' | 'fetched' | 'feed_summary'

/** 条目抓取状态（feed_items.fetch_state） */
export type FeedFetchState = 'pending' | 'ok' | 'failed' | 'skipped'

/**
 * 订阅源实体（feeds 表一行）。
 *
 * ⚠️ 不含未读数：`unread_count` 是**列表派生字段**（后端 JOIN 计算），
 *    只在列表接口里出现 ⇒ 见 FeedListItem。
 */
export interface Feed {
  id: string
  /** 用户填的 Feed 地址 */
  feedUrl: string
  /** 强化归一化后的去重键（后端算，前端只显示） */
  feedUrlCanonical: string
  /** 订阅名称；空时前端回落到 siteName */
  title: string
  /** 源站名 */
  siteName: string
  /** 源站首页 */
  siteUrl: string
  kind: FeedKind
  /** 是否参与自动拉取（暂停 = false） */
  enabled: boolean
  status: FeedStatus
  /** 默认归属文集 id；空串 = 收件箱 */
  targetCollectionId: string
  contentStrategy: FeedContentStrategy
  /** 拉取周期（分钟）；0 = 不自动拉取 */
  pollIntervalMin: number
  /** 下次应拉时间（epoch ms） */
  nextFetchAt: number | null
  /** 上次**尝试**拉取时间 */
  lastFetchedAt: number | null
  /** 上次**成功**拉取时间 */
  lastSuccessAt: number | null
  /** HTTP ETag 原样存（含引号 / W- 前缀） */
  etag: string
  /** HTTP Last-Modified 原样存 */
  lastModified: string
  /** 连续失败次数（失败退避用） */
  failCount: number
  /** 脱敏后的简短中文失败原因（后端已脱敏） */
  lastError: string
  /** 失败分类码：net / parse / http4xx / http5xx / not_feed */
  lastErrorCode: string
  /** 该源已收录的条目数（feed_items 计数） */
  entryCount: number
  createdAt: number
  updatedAt: number
  /** metadata_json 解析后的对象；「第三方提供」标记放这里（provider='third_party'） */
  metadata: Record<string, unknown>
}

/**
 * 订阅源**列表行**：实体 + 后端派生的展示字段。
 *
 * 未读数刻意不放进 Feed：`feeds` 表没有该列，它是
 * `feed_items JOIN articles WHERE read_status != 'read'` 的派生值。
 */
export interface FeedListItem extends Feed {
  /** 未读条目数（后端派生） */
  unreadCount: number
  /** 已入库文章数（后端派生：COUNT(articles WHERE feed_id=?)） */
  articleCount: number
}

/** 订阅源已收录条目（feed_items 表一行） */
export interface FeedEntry {
  /** 所属订阅源 id */
  feedId: string
  /** 源内作用域去重键（sha256(feed_id|首选键)） */
  itemKey: string
  /** 入库后的文章 id；未入库 / 已删除为 null */
  articleId: string | null
  /** 原始 guid（可能为空） */
  guid: string
  /** 条目链接 */
  link: string
  title: string
  /** 发布时间（epoch ms）；解析失败为 null（后端不用当前时间冒充） */
  publishedAt: number | null
  /** 正文内容哈希（去重链第三级） */
  contentHash: string
  /** 正文来源：feed=源自带 / fetched=回源抓全文 / feed_summary=仅摘要 */
  contentSource: FeedContentSource
  /** 条目抓取状态 */
  fetchState: FeedFetchState
  /** 抓取失败原因 */
  fetchError: string
  /** 首次发现时间 */
  discoveredAt: number
  /** 入库时间；未入库为 null */
  addedAt: number | null
}

/** 单个源的刷新明细（cmd_feed_refresh 逐源结果） */
export interface FeedRefreshItem {
  feedId: string
  /** 该源新增入库条数 */
  added: number
  /** 该源去重跳过条数 */
  skipped: number
  /** 是否拉取成功 */
  ok: boolean
  /** 失败原因（后端脱敏后的中文短描述） */
  error: string
}

/**
 * 刷新摘要（cmd_feed_refresh 返回）。
 *
 * 「新增 N 条 / 跳过 M 条」是 PRD P0-12 的硬口径：
 * 去重命中一律跳过，**不执行任何 UPDATE** ⇒ 重复刷新不会改动已入库文章。
 */
export interface FeedRefreshResult {
  /** 本次新增入库的总条数 */
  added: number
  /** 本次因去重而跳过的总条数 */
  skipped: number
  /** 拉取失败的源数 */
  failed: number
  /** 参与本次刷新的源数 */
  total: number
  /** 逐源明细（后端返回时才有） */
  items: FeedRefreshItem[]
}

/** 订阅源可改字段（cmd_feed_update 的 patch） */
export interface FeedPatch {
  /** 订阅名称 */
  title?: string
  /** 启停（false = 暂停自动拉取） */
  enabled?: boolean
  /** 拉取周期（分钟）；0 = 不自动拉取 */
  pollIntervalMin?: number
  /** 正文策略 */
  contentStrategy?: FeedContentStrategy
  /** 默认归属文集 id；空串 = 收件箱 */
  targetCollectionId?: string
  /** 整份 metadata（写回 metadata_json） */
  metadata?: Record<string, unknown>
}

/** 添加订阅源时的可选设置 */
export interface AddFeedOptions {
  /** 订阅名称（留空则用源站标题兜底） */
  title?: string
  /** 拉取周期（分钟）；0 = 不自动拉取 */
  pollIntervalMin?: number
  /** 正文策略（默认 auto） */
  contentStrategy?: FeedContentStrategy
  /** 默认归属文集 id；留空 = 收件箱 */
  targetCollectionId?: string
  /**
   * 「第三方提供」标记。
   *
   * ⚠️ PM v1.3 拍板：**由用户手动勾选，不做域名嗅探**（RSSHub 等自建实例
   *    域名千变万化，自动嗅探不可靠）⇒ 前端只负责如实告知，不阻止用户添加。
   */
  thirdParty?: boolean
  /** 第三方服务名（如 RSSHub），随 thirdParty 一起写进 metadata */
  providerName?: string
}
