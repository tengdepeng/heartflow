// ============================================================
// 订阅源自动跟进 · 前端 API 层单测（T13-04）
//
// 锁住「snake_case → camelCase 映射」这条最容易出错的接缝：
// 后端 feeds / feed_items 两表的列名一旦变动，前端必须立刻暴露问题，
// 而不是静默拿到 undefined（列表页就会出现空白站点名 / 未读角标恒为 0）。
// ============================================================

import { describe, it, expect } from 'vitest'
import { mapFeed, mapFeedListItem, mapFeedEntry, mapRefreshResult } from '../api'

describe('feed 映射 · feeds 行', () => {
  it('完整行按 snake_case → camelCase 映射', () => {
    const f = mapFeed({
      id: 'f1',
      feed_url: 'https://a.com/feed.xml',
      feed_url_canonical: 'https://a.com/feed.xml',
      title: '我的订阅',
      site_name: '站点 A',
      site_url: 'https://a.com/',
      kind: 'atom',
      enabled: 1,
      status: 'ok',
      target_collection_id: '',
      content_strategy: 'feed_only',
      poll_interval_min: 30,
      next_fetch_at: 1704076200000,
      last_fetched_at: 1704076200000,
      last_success_at: 1704076200000,
      etag: 'W/"abc"',
      last_modified: 'Mon, 01 Jan 2024 10:30:00 +0800',
      fail_count: 0,
      last_error: '',
      last_error_code: '',
      entry_count: 7,
      created_at: 1,
      updated_at: 2,
      metadata_json: '{"provider":"rsshub"}',
    })
    expect(f.id).toBe('f1')
    expect(f.feedUrl).toBe('https://a.com/feed.xml')
    expect(f.feedUrlCanonical).toBe('https://a.com/feed.xml')
    expect(f.siteName).toBe('站点 A')
    expect(f.kind).toBe('atom')
    expect(f.enabled).toBe(true)
    expect(f.status).toBe('ok')
    expect(f.contentStrategy).toBe('feed_only')
    expect(f.pollIntervalMin).toBe(30)
    expect(f.nextFetchAt).toBe(1704076200000)
    expect(f.etag).toBe('W/"abc"')
    expect(f.entryCount).toBe(7)
    // metadata_json 是字符串 → 解析成对象
    expect(f.metadata.provider).toBe('rsshub')
  })

  it('enabled 兼容 SQLite INTEGER 0/1 与 boolean', () => {
    expect(mapFeed({ enabled: 1 }).enabled).toBe(true)
    expect(mapFeed({ enabled: 0 }).enabled).toBe(false)
    expect(mapFeed({ enabled: true }).enabled).toBe(true)
    expect(mapFeed({ enabled: false }).enabled).toBe(false)
    // 缺失 → 视为停用（保守：不会在用户不知情时开始拉取）
    expect(mapFeed({}).enabled).toBe(false)
  })

  it('未知枚举值回落到默认值，不让前端崩掉', () => {
    const f = mapFeed({ kind: 'rss2', status: 'bogus', content_strategy: 'weird' })
    expect(f.kind).toBe('rss')
    expect(f.status).toBe('pending')
    expect(f.contentStrategy).toBe('auto')
  })

  it('可空时间缺失 → null（不是 0，避免显示成 1970 年）', () => {
    const f = mapFeed({ next_fetch_at: null, last_fetched_at: null, last_success_at: null })
    expect(f.nextFetchAt).toBeNull()
    expect(f.lastFetchedAt).toBeNull()
    expect(f.lastSuccessAt).toBeNull()
  })

  it('metadata_json 非法 → 空对象，不抛异常', () => {
    expect(mapFeed({ metadata_json: '{坏掉的 json' }).metadata).toEqual({})
    expect(mapFeed({}).metadata).toEqual({})
  })

  it('空行映射成安全的空对象（不抛异常）', () => {
    const f = mapFeed({})
    expect(f.id).toBe('')
    expect(f.feedUrl).toBe('')
    expect(f.pollIntervalMin).toBe(0)
  })
})

describe('feed 映射 · 列表行（派生字段）', () => {
  it('未读数 / 已入库文章数来自后端派生列', () => {
    const item = mapFeedListItem({
      id: 'f1',
      feed_url: 'https://a.com/feed.xml',
      unread_count: 3,
      article_count: 12,
    })
    expect(item.unreadCount).toBe(3)
    expect(item.articleCount).toBe(12)
    // 实体字段同时在
    expect(item.id).toBe('f1')
  })

  it('派生列缺失 → 0（角标不显示）', () => {
    const item = mapFeedListItem({ id: 'f1' })
    expect(item.unreadCount).toBe(0)
    expect(item.articleCount).toBe(0)
  })
})

describe('feed 映射 · feed_items 行', () => {
  it('完整行按 snake_case → camelCase 映射', () => {
    const e = mapFeedEntry({
      feed_id: 'f1',
      item_key: 'k1',
      article_id: 'a1',
      guid: 'tag:a,2024:1',
      link: 'https://a.com/1',
      title: '条目',
      published_at: 1704076200000,
      content_hash: 'h1',
      content_source: 'feed_summary',
      fetch_state: 'ok',
      fetch_error: '',
      discovered_at: 1704076200000,
      added_at: 1704076200001,
    })
    expect(e.feedId).toBe('f1')
    expect(e.itemKey).toBe('k1')
    expect(e.articleId).toBe('a1')
    expect(e.guid).toBe('tag:a,2024:1')
    expect(e.publishedAt).toBe(1704076200000)
    expect(e.contentHash).toBe('h1')
    expect(e.contentSource).toBe('feed_summary')
    expect(e.fetchState).toBe('ok')
  })

  it('未入库条目的 articleId → null（不是空串）', () => {
    expect(mapFeedEntry({ article_id: '' }).articleId).toBeNull()
    expect(mapFeedEntry({}).articleId).toBeNull()
    expect(mapFeedEntry({ article_id: 'a9' }).articleId).toBe('a9')
  })

  it('未知枚举回落到默认值', () => {
    const e = mapFeedEntry({ content_source: 'x', fetch_state: 'y' })
    expect(e.contentSource).toBe('feed')
    expect(e.fetchState).toBe('pending')
  })
})

describe('feed 映射 · 刷新结果', () => {
  it('摘要字段齐全', () => {
    const r = mapRefreshResult({ added: 5, skipped: 12, failed: 1, total: 3 })
    expect(r.added).toBe(5)
    expect(r.skipped).toBe(12)
    expect(r.failed).toBe(1)
    expect(r.total).toBe(3)
    expect(r.items).toEqual([])
  })

  it('逐源明细被映射', () => {
    const r = mapRefreshResult({
      added: 1,
      skipped: 0,
      failed: 0,
      total: 1,
      items: [{ feed_id: 'f1', added: 1, skipped: 0, ok: true, error: '' }],
    })
    expect(r.items).toHaveLength(1)
    expect(r.items[0].feedId).toBe('f1')
    expect(r.items[0].ok).toBe(true)
  })

  it('字段缺失 → 0（不是 NaN / undefined）', () => {
    const r = mapRefreshResult({})
    expect(r.added).toBe(0)
    expect(r.skipped).toBe(0)
    expect(r.failed).toBe(0)
    expect(r.total).toBe(0)
  })
})
