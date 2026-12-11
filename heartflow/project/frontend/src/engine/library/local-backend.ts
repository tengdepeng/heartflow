// ============================================================
// 书架式文章收藏 · 网页端本地后端（对应 Tauri 的 cmd_lib_* 命令）
//
// 桌面端：cmd_lib_* → Rust SQLite + 落盘正文文件。
// 网页端：cmd_lib_* → 本模块，数据存 localStorage KV 单键（本地私有、零云端）。
//
// 设计约束：
//   1. 返回格式与 Rust 后端一致（snake_case JSON 字符串），
//      让 api.ts 的 mapArticle/mapCollection 映射层零改动。
//   2. 正文内联存在 Article 的 __webMarkdown（读正文时由 read_markdown/read_text_file 取出），
//      网页端无文件系统，故以虚拟路径 md/web/<id>.md 标识。
//   3. fetch_url 网页端不可跨域抓取公众号正文 ⇒ 降级为「存链接卡片」，
//      fetchStatus=failed + fetchError 明确提示到阅读器粘贴正文；不静默失败。
//   4. 只在非 Tauri 环境被调用（由 tauri-bridge.safeInvoke 路由）。
// ============================================================

import { getKV, setKV } from '../storage/kv'
import type { ArticleQuery } from './types'

const DB_KEY = 'hf:library:web-db'

type Row = Record<string, unknown>

interface LocalDb {
  collections: Row[]
  articles: Row[]
  annotations: Row[]
  /** articleId → collectionId[] */
  links: Record<string, string[]>
  /** 虚拟正文路径（md/web/<id>.md）→ markdown 文本 */
  bodies: Record<string, string>
}

function emptyDb(): LocalDb {
  return { collections: [], articles: [], annotations: [], links: {}, bodies: {} }
}

function load(): LocalDb {
  const raw = getKV<LocalDb | null>(DB_KEY, null)
  if (!raw || typeof raw !== 'object') return emptyDb()
  return {
    collections: Array.isArray(raw.collections) ? raw.collections : [],
    articles: Array.isArray(raw.articles) ? raw.articles : [],
    annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
    links: raw.links && typeof raw.links === 'object' ? raw.links : {},
    bodies: raw.bodies && typeof raw.bodies === 'object' ? raw.bodies : {},
  }
}

function save(db: LocalDb): void {
  setKV(DB_KEY, db)
}

function now(): number {
  return Date.now()
}

function uid(prefix: string): string {
  return `${prefix}_${now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}

/** 成功返回 JSON 字符串（与后端一致），void 命令返回空串 */
function ok(data: unknown = ''): { success: true; data: string } {
  return { success: true, data: typeof data === 'string' ? data : JSON.stringify(data) }
}

function fail(error: string): { success: false; error: string } {
  return { success: false, error }
}

function parseArgs(args: unknown): Record<string, any> {
  return (args && typeof args === 'object' ? args : {}) as Record<string, any>
}

function parseJson(raw: unknown, fallback: any): any {
  if (typeof raw !== 'string') return raw ?? fallback
  try { return JSON.parse(raw) } catch { return fallback }
}

/** 默认「收件箱」文集（与桌面端 builtin inbox 语义一致） */
function ensureInbox(db: LocalDb): Row {
  let inbox = db.collections.find(c => c.kind === 'inbox')
  if (!inbox) {
    inbox = {
      id: 'inbox', kind: 'inbox', title: '收件箱', subtitle: '', cover_path: '', spine_color: '#c49a5a',
      sort_order: 0, pinned: 1, private: 0, builtin: 1, created_at: now(), updated_at: now(),
      metadata_json: '{}',
    }
    db.collections.unshift(inbox)
  }
  return inbox
}

function normalizeTags(tags: unknown): string[] {
  return Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string') : []
}

function makeArticle(input: Record<string, any>, db: LocalDb): { row: Row; duplicated: boolean } {
  const url = String(input.url ?? '').trim()
  const canonical = String(input.urlCanonical ?? input.urlCanonical ?? url).trim()
  // 以规范化 URL 判重（本地私有库内）
  const dup = canonical ? db.articles.find(a => (a.url_canonical || a.url) === canonical) : undefined
  if (dup) return { row: dup, duplicated: true }

  const title = String(input.title ?? '').trim() || (url ? url.slice(0, 80) : '未命名文章')
  const markdown = String(input.markdown ?? '')
  const id = uid('art')
  const mdPath = `md/web/${id}.md`
  const txtPath = `txt/web/${id}.txt`
  const excerpt = String(input.excerpt ?? markdown.slice(0, 160)).slice(0, 400)
  const row: Row = {
    id,
    source_kind: input.sourceKind ?? 'web',
    source_account: String(input.sourceAccount ?? ''),
    author: String(input.author ?? ''),
    title,
    url,
    url_canonical: canonical,
    published_at: input.publishedAt ?? null,
    content_md_path: mdPath,
    content_text_path: txtPath,
    excerpt,
    word_count: markdown.replace(/\s+/g, '').length,
    cover_path: '',
    fetch_status: markdown ? 'ok' : 'failed',
    fetch_error: markdown ? '' : '网页端无法跨域抓取正文，请在阅读器里粘贴正文补全',
    assets_partial: 0,
    fetched_at: markdown ? now() : null,
    content_hash: '',
    read_status: 'unread',
    progress: 0,
    last_read_at: null,
    trashed: 0,
    trashed_at: null,
    created_at: now(),
    updated_at: now(),
    metadata_json: JSON.stringify({ tags: normalizeTags(input.tags) }),
  }
  db.articles.push(row)
  if (markdown) db.bodies[mdPath] = markdown
  // 新文章默认进收件箱
  const inbox = ensureInbox(db)
  db.links[id] = [String(inbox.id)]
  return { row, duplicated: false }
}

function applyArticlePatch(row: Row, patchBody: Record<string, any>): void {
  const map: Record<string, string> = {
    title: 'title', author: 'author', sourceAccount: 'source_account', url: 'url',
    urlCanonical: 'url_canonical', excerpt: 'excerpt', wordCount: 'word_count',
    coverPath: 'cover_path', readStatus: 'read_status', progress: 'progress',
    lastReadAt: 'last_read_at', fetchStatus: 'fetch_status', fetchError: 'fetch_error',
    contentHash: 'content_hash',
  }
  for (const [k, v] of Object.entries(patchBody)) {
    if (k === 'metadataJson') {
      row.metadata_json = typeof v === 'string' ? v : JSON.stringify(v)
      continue
    }
    if (k === 'assetsPartial') { row.assets_partial = v ? 1 : 0; continue }
    const col = map[k]
    if (col) row[col] = v
  }
  row.updated_at = now()
}

/** 按 ArticleQuery 过滤排序（对齐后端 list_articles 语义） */
function queryArticles(db: LocalDb, query: ArticleQuery): Row[] {
  const scope = query?.scope ?? 'all'
  const filter = query?.filter ?? {}
  let rows = db.articles.filter((a) => {
    const trashed = a.trashed === 1
    if (scope === 'trash') return trashed
    if (trashed) return false
    if (scope === 'collection') {
      const ids = db.links[String(a.id)] ?? []
      if (!query.collectionId || !ids.includes(query.collectionId)) return false
    }
    if (filter.readStatus && a.read_status !== filter.readStatus) return false
    if (filter.sourceKind && a.source_kind !== filter.sourceKind) return false
    if (filter.fetchStatus && a.fetch_status !== filter.fetchStatus) return false
    if (filter.keyword) {
      const kw = filter.keyword.toLowerCase()
      if (!`${a.title} ${a.excerpt} ${a.author} ${a.source_account}`.toLowerCase().includes(kw)) return false
    }
    return true
  })

  const sort = query?.sort ?? 'custom'
  rows = rows.slice().sort((x, y) => {
    if (sort === 'added_at') return Number(y.created_at ?? 0) - Number(x.created_at ?? 0)
    if (sort === 'last_read_at') return Number(y.last_read_at ?? 0) - Number(x.last_read_at ?? 0)
    if (sort === 'published_at') return Number(y.published_at ?? 0) - Number(x.published_at ?? 0)
    if (sort === 'custom' && query.collectionId) {
      return Number(x.sort_order ?? 0) - Number(y.sort_order ?? 0)
    }
    return Number(y.created_at ?? 0) - Number(x.created_at ?? 0)
  })

  const offset = Math.max(0, query?.offset ?? 0)
  const limit = query?.limit ?? 0
  return limit > 0 ? rows.slice(offset, offset + limit) : rows.slice(offset)
}

/** 给集合行附加计数（article_count / unread_count），对齐后端 list_collections */
function withCounts(db: LocalDb, c: Row): Row {
  // links 统一为「articleId → collectionId[]」（与 attach/detach 命令参数同向）；
  // 这里反查属于本文集的文章。
  const id = String(c.id)
  const articles = db.articles.filter(a => (db.links[String(a.id)] ?? []).includes(id) && a.trashed !== 1)
  return {
    ...c,
    article_count: articles.length,
    unread_count: articles.filter(a => a.read_status === 'unread').length,
  }
}

/**
 * 处理一条 cmd_lib_* 命令。返回 null 表示该命令未实现（交给上层报错）。
 */
export function handleLibCommand(cmd: string, args?: Record<string, unknown>): { success: boolean; data?: string; error?: string } | null {
  const a = parseArgs(args)
  const db = load()
  let dirty = false
  let result: { success: boolean; data?: string; error?: string } | null = null

  switch (cmd) {
    // ── 文集 ──
    case 'cmd_lib_list_collections': {
      // 首次进入（空库）自动建收件箱，与桌面端 builtin inbox 语义一致
      if (!db.collections.length) { ensureInbox(db); dirty = true }
      result = ok(db.collections.map(c => withCounts(db, c)))
      break
    }
    case 'cmd_lib_create_collection': {
      const row: Row = {
        id: uid('col'), kind: 'collection', title: String(a.title ?? '新文集'),
        subtitle: String(a.subtitle ?? ''), cover_path: '',
        spine_color: String(a.spineColor ?? '#c49a5a'), sort_order: db.collections.length,
        pinned: 0, private: 0, builtin: 0, created_at: now(), updated_at: now(), metadata_json: '{}',
      }
      db.collections.push(row)
      dirty = true
      result = ok(row)
      break
    }
    case 'cmd_lib_update_collection': {
      const c = db.collections.find(x => x.id === a.id)
      if (!c) { result = fail('文集不存在'); break }
      const patch = parseJson(a.patch, {}) ?? {}
      for (const k of ['title', 'subtitle', 'coverPath', 'spineColor', 'pinned', 'private']) {
        if (patch[k] !== undefined) {
          const col = k === 'coverPath' ? 'cover_path' : k === 'spineColor' ? 'spine_color' : k
          c[col] = patch[k]
        }
      }
      c.updated_at = now()
      dirty = true
      result = ok()
      break
    }
    case 'cmd_lib_delete_collection': {
      const idx = db.collections.findIndex(x => x.id === a.id)
      if (idx < 0) { result = fail('文集不存在'); break }
      const cid = String(a.id)
      const ids = db.articles.filter(x => (db.links[String(x.id)] ?? []).includes(cid)).map(x => String(x.id))
      db.collections.splice(idx, 1)
      for (const aid of ids) db.links[aid] = (db.links[aid] ?? []).filter(x => x !== cid)
      dirty = true
      result = ok({ removed_links: ids.length })
      break
    }
    case 'cmd_lib_reorder_collections': {
      const order = Array.isArray(a.orderedIds) ? a.orderedIds as string[] : []
      order.forEach((id, i) => { const c = db.collections.find(x => x.id === id); if (c) { c.sort_order = i; c.updated_at = now() } })
      dirty = true
      result = ok()
      break
    }

    // ── 文章 ──
    case 'cmd_lib_list_articles': {
      result = ok(queryArticles(db, parseJson(a.query, { scope: 'all' }) as ArticleQuery))
      break
    }
    case 'cmd_lib_add_article': {
      const input = parseJson(a.input, {}) ?? {}
      const { row, duplicated } = makeArticle(input, db)
      dirty = true
      result = ok({ article: row, duplicated })
      break
    }
    case 'cmd_lib_add_note': {
      const { row, duplicated } = makeArticle({
        sourceKind: 'note', title: a.title, markdown: a.markdown,
      }, db)
      dirty = true
      result = ok({ article: row, duplicated })
      break
    }
    case 'cmd_lib_fetch_url': {
      // 网页端无法跨域抓取公众号正文 ⇒ 存链接卡片，引导粘贴正文补全（不静默失败）
      const url = String(a.url ?? '').trim()
      if (!/^https?:\/\//i.test(url)) { result = fail('请粘贴有效的 http(s) 链接'); break }
      let title = ''
      try { title = new URL(url).hostname } catch { title = '网页链接' }
      const { row, duplicated } = makeArticle({
        sourceKind: /mp\.weixin\.qq\.com/i.test(url) ? 'wechat' : 'web',
        title: `待补正文 · ${title}`, url, excerpt: `链接：${url}`,
      }, db)
      dirty = true
      result = ok({ article: row, duplicated })
      break
    }
    case 'cmd_lib_retry_fetch': {
      result = fail('网页端不支持重新抓取，请在阅读器里粘贴正文')
      break
    }
    case 'cmd_lib_update_article': {
      const row = db.articles.find(x => x.id === a.id)
      if (!row) { result = fail('文章不存在'); break }
      applyArticlePatch(row, parseJson(a.patch, {}) ?? {})
      dirty = true
      result = ok()
      break
    }
    case 'cmd_lib_set_article_tags': {
      const row = db.articles.find(x => x.id === a.articleId)
      if (!row) { result = fail('文章不存在'); break }
      let meta: Record<string, unknown> = {}
      try { meta = JSON.parse(String(row.metadata_json ?? '{}')) } catch { meta = {} }
      meta.tags = normalizeTags(a.tags)
      row.metadata_json = JSON.stringify(meta)
      dirty = true
      result = ok()
      break
    }
    case 'cmd_lib_delete_article': {
      const row = db.articles.find(x => x.id === a.id)
      if (row) { row.trashed = 1; row.trashed_at = now(); dirty = true }
      result = ok()
      break
    }
    case 'cmd_lib_restore_article': {
      const row = db.articles.find(x => x.id === a.id)
      if (row) { row.trashed = 0; row.trashed_at = null; dirty = true }
      result = ok()
      break
    }
    case 'cmd_lib_purge_article': {
      db.articles = db.articles.filter(x => x.id !== a.id)
      delete db.links[String(a.id)]
      for (const [p] of Object.entries(db.bodies)) if (p.includes(`/${a.id}.md`)) delete db.bodies[p]
      dirty = true
      result = ok()
      break
    }

    // ── 关联 ──
    case 'cmd_lib_list_article_collections': {
      const ids = db.links[String(a.articleId)] ?? []
      result = ok(db.collections.filter(c => ids.includes(String(c.id))).map(c => withCounts(db, c)))
      break
    }
    case 'cmd_lib_attach_article': {
      const key = String(a.articleId)
      const list = db.links[key] ?? []
      const cid = String(a.collectionId)
      if (!list.includes(cid)) {
        const idx = a.toIndex == null ? list.length : Math.max(0, Math.min(Number(a.toIndex), list.length))
        list.splice(idx, 0, cid)
        db.links[key] = list
        dirty = true
      }
      result = ok()
      break
    }
    case 'cmd_lib_detach_article': {
      const key = String(a.articleId)
      const cid = String(a.collectionId)
      const list = db.links[key] ?? []
      db.links[key] = list.filter(x => x !== cid)
      dirty = true
      result = ok({ remaining_collections: db.links[key].length })
      break
    }
    case 'cmd_lib_copy_article_to': {
      const key = String(a.articleId)
      const list = db.links[key] ?? []
      const cid = String(a.collectionId)
      if (!list.includes(cid)) { list.push(cid); db.links[key] = list; dirty = true }
      result = ok()
      break
    }
    case 'cmd_lib_move_article_to': {
      const key = String(a.articleId)
      const list = db.links[key] ?? []
      const from = String(a.fromCollectionId)
      const to = String(a.toCollectionId)
      const next = list.map(x => x === from ? to : x)
      db.links[key] = next
      dirty = true
      result = ok()
      break
    }
    case 'cmd_lib_reorder_articles': {
      const order = Array.isArray(a.orderedArticleIds) ? a.orderedArticleIds as string[] : []
      order.forEach((id, i) => {
        const row = db.articles.find(x => x.id === id)
        if (row) row.sort_order = i
      })
      dirty = true
      result = ok()
      break
    }

    // ── 正文（虚拟文件） ──
    case 'cmd_lib_read_markdown': {
      const path = String(a.path ?? '')
      // 正文必须 JSON 编码：api.ts/use-article-reader-document 对 data 走 tryParse，
      // 直接返回原文会被当成非 JSON 而回退空串（单测实证）。
      result = db.bodies[path] != null ? ok(JSON.stringify(db.bodies[path])) : fail('正文不存在，请在阅读器里粘贴正文')
      break
    }
    case 'cmd_lib_write_markdown': {
      const path = String(a.path ?? '')
      db.bodies[path] = String(a.content ?? '')
      const row = db.articles.find(x => x.content_md_path === path)
      if (row) {
        row.fetch_status = 'ok'
        row.fetch_error = ''
        row.word_count = String(a.content ?? '').replace(/\s+/g, '').length
        row.updated_at = now()
      }
      dirty = true
      result = ok()
      break
    }

    // ── 检索 ──
    case 'cmd_lib_search': {
      const q = String(a.query ?? '').toLowerCase()
      const limit = Number(a.limit ?? 30)
      const hits = db.articles.filter(x => x.trashed !== 1 && `${x.title} ${x.excerpt}`.toLowerCase().includes(q))
        .slice(0, limit)
        .map(x => ({
          article_id: x.id, title: x.title, excerpt: x.excerpt,
          score: 1, snippet: x.excerpt,
        }))
      result = ok(hits)
      break
    }
    case 'cmd_lib_reindex': {
      result = ok(`${db.articles.length}`)
      break
    }
    case 'cmd_lib_related_articles': {
      result = ok([])
      break
    }

    // ── 划线 ──
    case 'cmd_lib_list_annotations': {
      result = ok(db.annotations.filter(x => x.article_id === a.articleId))
      break
    }
    case 'cmd_lib_add_annotation': {
      const input = parseJson(a.input, {}) ?? {}
      const row: Row = {
        id: uid('ann'), article_id: input.articleId, start_offset: input.startOffset ?? 0,
        end_offset: input.endOffset ?? 0, quoted_text: String(input.quotedText ?? ''),
        color: String(input.color ?? 'mark'), note: String(input.note ?? ''),
        created_at: now(), updated_at: now(),
      }
      db.annotations.push(row)
      dirty = true
      result = ok(row)
      break
    }
    case 'cmd_lib_update_annotation': {
      const row = db.annotations.find(x => x.id === a.id)
      if (!row) { result = fail('划线不存在'); break }
      const patch = parseJson(a.patch, {}) ?? {}
      if (patch.note !== undefined) row.note = String(patch.note)
      if (patch.color !== undefined) row.color = String(patch.color)
      row.updated_at = now()
      dirty = true
      result = ok()
      break
    }
    case 'cmd_lib_delete_annotation': {
      db.annotations = db.annotations.filter(x => x.id !== a.id)
      dirty = true
      result = ok()
      break
    }

    // 导入导出 / Markdown 导出：网页端无文件系统，明确不支持
    case 'cmd_lib_export_bundle':
    case 'cmd_lib_import_bundle':
    case 'cmd_lib_export_markdown': {
      result = fail('网页端不支持文件导入导出，请在桌面端使用')
      break
    }
    default:
      return null
  }

  if (dirty) save(db)
  return result
}
