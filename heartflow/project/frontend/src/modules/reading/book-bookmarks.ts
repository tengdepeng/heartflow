// ============================================================
// 阅览殿 · 位置书签（按书记住读到的段落，一键回跳）
// ------------------------------------------------------------
// 与「划线 / 想法」批注体系互补：批注记的是内容摘录，书签记的是
// 「这本书读到第几段」的位置。纯本地单键存储 hf:reading:bookmarks，
// 全部书的书签存一个 JSON 数组，按 bookId 聚合，零网络。
//
// 采用与 shelf-organizer 一致的「字符串 JSON + getKV<string>」范式，
// 避免旧后端对对象值 getKV 的差异；纯函数层可单测。
// ============================================================

import { storage } from '../../engine/storage'

/** 位置书签存储键（需在 kv-registry.json 登记） */
export const BOOK_BOOKMARKS_KEY = 'hf:reading:bookmarks'

/** 单本书最多保留书签数（防膨胀；超出丢弃最旧的） */
export const MAX_BOOKMARKS_PER_BOOK = 100

/** 单条位置书签 */
export interface BookBookmark {
  /** 书签唯一 id（bookId + 段落 + 时间戳派生） */
  id: string
  /** 所属书 id */
  bookId: string
  /** 段落下标（0 基，对应 ImmersiveReaderPanel 的 paragraphs 索引） */
  paragraphIndex: number
  /** 书签名 / 该段摘要（供列表显示） */
  label: string
  /** 创建时间 ISO 字符串 */
  createdAt: string
}

// ---- 纯函数 ----

function safeIndex(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

function safeString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

/** 归一化书签数组：剔除非法项、去重（同书同段只留一条，取最新）、按创建时间升序 */
export function normalizeBookmarks(raw: unknown): BookBookmark[] {
  if (!Array.isArray(raw)) return []
  const seen = new Map<string, BookBookmark>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Partial<BookBookmark>
    const bookId = safeString(o.bookId)
    if (!bookId) continue
    const index = safeIndex(o.paragraphIndex)
    const key = `${bookId}#${index}`
    const createdAt = safeString(o.createdAt) || new Date(0).toISOString()
    const prev = seen.get(key)
    if (prev && prev.createdAt >= createdAt) continue
    seen.set(key, {
      id: safeString(o.id) || `${bookId}#${index}#${createdAt}`,
      bookId,
      paragraphIndex: index,
      label: safeString(o.label).slice(0, 60),
      createdAt,
    })
  }
  return [...seen.values()].sort(
    (a, b) => a.bookId.localeCompare(b.bookId) || a.createdAt.localeCompare(b.createdAt),
  )
}

/** 按书取书签，按段落下标升序（阅读顺序） */
export function bookmarksFor(list: BookBookmark[], bookId: string): BookBookmark[] {
  if (!bookId) return []
  return list.filter((b) => b.bookId === bookId).sort((a, b) => a.paragraphIndex - b.paragraphIndex)
}

/** 该书是否已在某段加书签 */
export function hasBookmarkAt(list: BookBookmark[], bookId: string, paragraphIndex: number): boolean {
  return list.some((b) => b.bookId === bookId && b.paragraphIndex === paragraphIndex)
}

/** 由段落文本生成书签名：取首行前 24 字，去空白 */
export function labelFromParagraph(text: string, max = 24): string {
  const first = (text || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean) ?? ''
  return first.slice(0, max) || '未命名书签'
}

/** 生成书签 id（保证同书同段唯一，冲突时带时间戳） */
export function makeBookmarkId(bookId: string, paragraphIndex: number, createdAt: string): string {
  return `${bookId}#${paragraphIndex}#${createdAt}`
}

/**
 * 新增书签：同书同段已存在则更新标签并返回（不重复添加）；
 * 超出单书上限时丢弃该书最早的一条。返回新的完整列表（不改入参）。
 */
export function addBookmark(
  list: BookBookmark[],
  input: { bookId: string; paragraphIndex: number; label: string; createdAt?: string },
): BookBookmark[] {
  const bookId = safeString(input.bookId)
  if (!bookId) return list
  const index = safeIndex(input.paragraphIndex)
  const createdAt = input.createdAt || new Date().toISOString()
  const next = normalizeBookmarks(list)
  const existingIdx = next.findIndex((b) => b.bookId === bookId && b.paragraphIndex === index)
  const entry: BookBookmark = {
    id: makeBookmarkId(bookId, index, createdAt),
    bookId,
    paragraphIndex: index,
    label: safeString(input.label).slice(0, 60) || '未命名书签',
    createdAt,
  }
  if (existingIdx >= 0) {
    next[existingIdx] = { ...entry, id: next[existingIdx].id, createdAt: next[existingIdx].createdAt }
    return next
  }
  next.push(entry)
  const sameBook = next.filter((b) => b.bookId === bookId)
  if (sameBook.length > MAX_BOOKMARKS_PER_BOOK) {
    const drop = sameBook
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
    return next.filter((b) => b.id !== drop.id)
  }
  return next
}

/** 按 id 删除书签，返回新的完整列表（不改入参） */
export function removeBookmark(list: BookBookmark[], id: string): BookBookmark[] {
  if (!id) return list
  return list.filter((b) => b.id !== id)
}

/** 删除某本书的全部书签（书被移除时调用，避免孤儿数据） */
export function removeBookmarksFor(list: BookBookmark[], bookId: string): BookBookmark[] {
  if (!bookId) return list
  return list.filter((b) => b.bookId !== bookId)
}

// ---- 存储层 ----

/** 读取全部书签（容错：坏数据按空处理） */
export function loadBookmarks(): BookBookmark[] {
  try {
    const raw = storage.getKV<string>(BOOK_BOOKMARKS_KEY, '')
    if (!raw) return []
    return normalizeBookmarks(JSON.parse(raw))
  } catch {
    return []
  }
}

/** 覆盖写全部书签 */
export function saveBookmarks(list: BookBookmark[]): void {
  storage.setKV(BOOK_BOOKMARKS_KEY, JSON.stringify(normalizeBookmarks(list)))
}
