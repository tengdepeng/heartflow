// ============================================================
// 阅览殿 · 按书正文存储
// 取代「全局单字符串 hf:reading_text」的范式：
// 每本书的正文独立存于 hf:reading:content:<bookId>，
// 与 Book 元数据（hf:reading:books）解耦，支持多书 + 续读。
//
// 存储约束（见 storage/core.ts）：
//   Web 端主库仍走 localStorage 单键存储（性能/同步落盘契约不变），
//   但超过阈值的大书正文会溢出到 OPFS（优先）或 IndexedDB（兜底），
//   不再受 localStorage ~5MB 配额限制；Tauri 端仍写 AppData 分块文件。
// ============================================================

import { storage } from '../../engine/storage'
import { getTauriInvoke } from '../../engine/tauri-invoke'
import { isTauriRuntime } from '../../utils/platform'
import type { BookChapter } from './book-structure'
import {
  clearWebBookChunks,
  detectWebBookStore,
  readWebBookChunks,
  writeWebBookChunks,
  type WebBookStoreKind,
} from './web-book-store'

/** 按书正文 key 前缀（与 hf:reading:* 命名一致） */
export const BOOK_CONTENT_PREFIX = 'hf:reading:content:'
/** 按书目录 key 前缀（与正文分离，旧书没有此键时用正文派生兜底） */
export const BOOK_STRUCTURE_PREFIX = 'hf:reading:structure:'
/** 大书正文改走 AppData 分块文件后，在 KV 里只留这条小元信息 */
export const BOOK_CONTENT_FILE_PREFIX = 'hf:reading:contentfile:'

/** 超过该字符数的书（UTF-8 约 6MB+）在 Tauri / Web 端走分块存储，不进整库 JSON / 单次 IPC */
export const LARGE_BOOK_CONTENT_CHARS = 2_000_000
/** 每块字符数（中文约 12MB UTF-8），小块读写避开单次 IPC / 浏览器单值内存峰值 */
const LARGE_BOOK_CHUNK_CHARS = 4_000_000

export type BookChunkBackend = 'tauri' | WebBookStoreKind

export interface BookFileContentMeta {
  chunks: number
  chars: number
  /** 导入时已按阅读器规则规范化（超长段已切分、目录已重映射） */
  normalized?: boolean
  /** 旧版元信息无此字段：按历史行为视为 Tauri 分块文件 */
  backend?: BookChunkBackend
  /** Web 端 generation 版本目录/键前缀，用于读取与旧版本清理 */
  generation?: string
}

function contentKey(bookId: string): string {
  return `${BOOK_CONTENT_PREFIX}${bookId}`
}

function structureKey(bookId: string): string {
  return `${BOOK_STRUCTURE_PREFIX}${bookId}`
}

function fileMetaKey(bookId: string): string {
  return `${BOOK_CONTENT_FILE_PREFIX}${bookId}`
}

export function getBookFileMeta(bookId: string): BookFileContentMeta | null {
  if (!bookId) return null
  const raw = storage.getKV<string>(fileMetaKey(bookId), '')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<BookFileContentMeta>
    const chunks = Math.floor(Number(parsed.chunks))
    const chars = Math.floor(Number(parsed.chars))
    if (!Number.isFinite(chunks) || chunks <= 0) return null
    const backend: BookChunkBackend = parsed.backend === 'opfs' || parsed.backend === 'idb'
      ? parsed.backend
      : 'tauri'
    return {
      chunks,
      chars: Number.isFinite(chars) && chars > 0 ? chars : 0,
      normalized: !!parsed.normalized,
      backend,
      ...(typeof parsed.generation === 'string' && parsed.generation ? { generation: parsed.generation } : {}),
    }
  } catch {
    return null
  }
}

function clearBookFileMeta(bookId: string): BookFileContentMeta | null {
  if (!bookId) return null
  const key = fileMetaKey(bookId)
  const old = getBookFileMeta(bookId)
  if (old || storage.getKV<string>(key, '')) storage.removeKV?.(key)
  return old
}

async function clearBookChunkFiles(
  bookId: string,
  meta?: BookFileContentMeta | null,
  options: { wholeBook?: boolean } = {},
): Promise<void> {
  if (!bookId) return
  if (meta?.backend === 'opfs' || meta?.backend === 'idb') {
    try {
      await clearWebBookChunks(bookId, meta.backend, options.wholeBook ? undefined : meta.generation)
    } catch (err) {
      console.warn('[book-content] 清理 Web 大书分块失败', bookId, err)
    }
    return
  }
  if (!isTauriRuntime()) return
  try {
    const invoke = await getTauriInvoke()
    if (invoke) await invoke('cmd_book_chunk_clear', { bookId })
  } catch (err) {
    console.warn('[book-content] 清理正文分块失败', bookId, err)
  }
}

function removeInlineBookContent(bookId: string): void {
  if (storage.removeKV) storage.removeKV(contentKey(bookId))
  else storage.setKV(contentKey(bookId), '')
}

/** 保存某本书的正文（覆盖写；小书走 KV，大书请用 saveBookContentAsync） */
export function saveBookContent(bookId: string, text: string): void {
  if (!bookId) return
  const oldMeta = clearBookFileMeta(bookId)
  storage.setKV(contentKey(bookId), text)
  if (oldMeta) void clearBookChunkFiles(bookId, oldMeta)
}

async function saveTauriBookContent(
  bookId: string,
  text: string,
  options: { normalized?: boolean },
  prevMeta: BookFileContentMeta | null,
  invoke: NonNullable<Awaited<ReturnType<typeof getTauriInvoke>>>,
): Promise<void> {
  const totalChunks = Math.max(1, Math.ceil(text.length / LARGE_BOOK_CHUNK_CHARS))
  // 先清旧分块再逐块落盘；全部写完才写元信息，避免半截文件被当作完整正文
  try { await invoke('cmd_book_chunk_clear', { bookId }) } catch { /* 旧目录不存在 */ }
  for (let i = 0; i < totalChunks; i++) {
    const part = text.slice(i * LARGE_BOOK_CHUNK_CHARS, (i + 1) * LARGE_BOOK_CHUNK_CHARS)
    await invoke('cmd_book_chunk_write', { bookId, index: i, data: part })
  }
  // 大书正文不再留一份在整库 KV 里（否则每次 saveSchema 都会序列化几百 MB）
  removeInlineBookContent(bookId)
  storage.setKV(fileMetaKey(bookId), JSON.stringify({
    chunks: totalChunks,
    chars: text.length,
    normalized: !!options.normalized,
    backend: 'tauri',
  } satisfies BookFileContentMeta))
  if (prevMeta && (prevMeta.backend === 'opfs' || prevMeta.backend === 'idb')) {
    void clearBookChunkFiles(bookId, prevMeta)
  }
}

async function saveWebBookContent(
  bookId: string,
  text: string,
  options: { normalized?: boolean },
): Promise<void> {
  if (!detectWebBookStore()) {
    throw new Error('当前浏览器不支持大容量正文存储（需要 OPFS 或 IndexedDB），请升级浏览器后重试')
  }
  const prevMeta = getBookFileMeta(bookId)
  const written = await writeWebBookChunks(bookId, text, LARGE_BOOK_CHUNK_CHARS)

  // 先移除旧的整库内联正文（释放 localStorage 配额），再写小元信息；
  // LocalStorageBackend 的内存缓存与防抖落盘会把两次变更合并成一次最终写入。
  removeInlineBookContent(bookId)
  storage.setKV(fileMetaKey(bookId), JSON.stringify({
    chunks: written.chunks,
    chars: text.length,
    normalized: !!options.normalized,
    backend: written.backend,
    generation: written.generation,
  } satisfies BookFileContentMeta))

  if (prevMeta) {
    if (prevMeta.backend === written.backend) {
      if (prevMeta.generation && prevMeta.generation !== written.generation) {
        void clearWebBookChunks(bookId, written.backend, prevMeta.generation)
      }
    } else {
      void clearBookChunkFiles(bookId, prevMeta)
    }
  }
}

/**
 * 保存正文（异步版）：Tauri 端超过阈值的大书写入 AppData 分块文件，
 * Web 端写入 OPFS / IndexedDB 分块存储；小书继续内联 KV。
 */
export async function saveBookContentAsync(
  bookId: string,
  text: string,
  options: { normalized?: boolean } = {},
): Promise<void> {
  if (!bookId) return
  if (text.length <= LARGE_BOOK_CONTENT_CHARS) {
    saveBookContent(bookId, text)
    return
  }
  if (isTauriRuntime()) {
    const invoke = await getTauriInvoke()
    if (!invoke) {
      saveBookContent(bookId, text)
      return
    }
    const prevMeta = getBookFileMeta(bookId)
    await saveTauriBookContent(bookId, text, options, prevMeta, invoke)
    return
  }
  await saveWebBookContent(bookId, text, options)
}

/** 读取某本书的正文（同步：仅 KV / 小书路径；大书文件路径返回空串） */
export function getBookContent(bookId: string): string {
  if (!bookId) return ''
  return storage.getKV<string>(contentKey(bookId), '')
}

/** 每批并发读取的分块数（每块约 12MB UTF-8；3 块原始缓冲峰值约 36MB，兼顾速度与内存） */
const BOOK_CHUNK_READ_BATCH = 3

type RawChunkResponse = ArrayBuffer | Uint8Array | number[]

function decodeChunkBytes(raw: RawChunkResponse): string {
  let bytes: Uint8Array
  if (raw instanceof Uint8Array) bytes = raw
  else if (raw instanceof ArrayBuffer) bytes = new Uint8Array(raw)
  else if (Array.isArray(raw)) bytes = Uint8Array.from(raw)
  else {
    const view = raw as unknown as { buffer?: ArrayBufferLike; byteOffset?: number; byteLength?: number }
    if (view?.buffer) bytes = new Uint8Array(view.buffer, view.byteOffset ?? 0, view.byteLength ?? view.buffer.byteLength)
    else return ''
  }
  return new TextDecoder('utf-8').decode(bytes)
}

/** 读取某本书的正文（异步：自动兼容 KV 小书与分块文件大书） */
export async function loadBookContent(bookId: string): Promise<string> {
  if (!bookId) return ''
  const meta = getBookFileMeta(bookId)
  if (!meta) return getBookContent(bookId)
  if (meta.backend === 'opfs' || meta.backend === 'idb') {
    if (!meta.generation) {
      throw new Error(`大书正文元信息缺少版本信息（${bookId}）`)
    }
    return readWebBookChunks(bookId, meta.backend, meta.generation, meta.chunks)
  }
  const invoke = await getTauriInvoke()
  if (!invoke) return ''
  const parts: string[] = new Array(meta.chunks)
  for (let start = 0; start < meta.chunks; start += BOOK_CHUNK_READ_BATCH) {
    const indexes: number[] = []
    for (let i = start; i < Math.min(start + BOOK_CHUNK_READ_BATCH, meta.chunks); i++) indexes.push(i)
    let raws: RawChunkResponse[] | null = null
    try {
      // 二进制 IPC 一次并发读 3 块：272MB 大书冷恢复实测由 ~29s 降到数秒级
      raws = await Promise.all(indexes.map(i =>
        invoke<RawChunkResponse>('cmd_book_chunk_read_raw', { bookId, index: i }),
      ))
    } catch {
      raws = null
    }
    if (raws) {
      for (let k = 0; k < indexes.length; k++) parts[indexes[k]] = decodeChunkBytes(raws[k])
    } else {
      // 旧版宿主/测试 mock 无 raw 命令时回退原字符串通道
      for (const i of indexes) {
        parts[i] = await invoke<string>('cmd_book_chunk_read', { bookId, index: i })
      }
    }
  }
  return parts.join('')
}

/** 删除某本书的正文（书被移除时调用，避免孤儿数据） */
export function removeBookContent(bookId: string): void {
  if (!bookId) return
  const oldMeta = clearBookFileMeta(bookId)
  storage.removeKV?.(contentKey(bookId))
  storage.removeKV?.(structureKey(bookId))
  // removeKV 可能未实现（旧引擎），用覆盖式清空兜底
  try { storage.setKV(contentKey(bookId), '') } catch { /* noop */ }
  try { storage.setKV(structureKey(bookId), '') } catch { /* noop */ }
  if (oldMeta) void clearBookChunkFiles(bookId, oldMeta, { wholeBook: true })
}

/** 是否存在某本书的正文 */
export function hasBookContent(bookId: string): boolean {
  return getBookContent(bookId).length > 0 || !!getBookFileMeta(bookId)
}

/**
 * 一次性迁移：旧版本内联在整库 KV 里的超大书正文（> 阈值、尚无分块元信息）转存分块存储，
 * 避免每次存档都整库序列化几十 MB。Tauri 写 AppData 分块；Web 写 OPFS / IndexedDB。
 */
export async function migrateLargeInlineBookContents(): Promise<number> {
  if (!isTauriRuntime() && !detectWebBookStore()) return 0
  // 注意：默认值不能传 []——getKV 对「期望数组但存的是 JSON 字符串」会回退成 [],
  // 而旧存档里 hf:reading:books 正是 JSON 字符串；传 null 才能拿到原始值自行解析。
  const raw = storage.getKV<unknown>('hf:reading:books', null)
  let books: Array<{ id?: unknown }> = []
  if (Array.isArray(raw)) books = raw as Array<{ id?: unknown }>
  else if (typeof raw === 'string' && raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) books = parsed
    } catch { return 0 }
  }
  let migrated = 0
  for (const b of books) {
    const id = typeof b?.id === 'string' ? b.id : ''
    if (!id || getBookFileMeta(id)) continue
    const inline = getBookContent(id)
    if (inline.length <= LARGE_BOOK_CONTENT_CHARS) continue
    try {
      await saveBookContentAsync(id, inline, { normalized: false })
      migrated++
    } catch (err) {
      console.warn('[book-content] 旧大书内联正文迁移失败', id, err)
    }
  }
  return migrated
}

/** 保存某本书的目录结构（覆盖写） */
export function saveBookStructure(bookId: string, chapters: BookChapter[]): void {
  if (!bookId) return
  storage.setKV(structureKey(bookId), JSON.stringify(chapters ?? []))
}

/** 读取某本书的目录；旧书从未保存过时返回 null（由调用方用正文派生兜底） */
export function getBookStructure(bookId: string): BookChapter[] | null {
  if (!bookId) return null
  const raw = storage.getKV<string>(structureKey(bookId), '')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return parsed.filter((c: unknown): c is BookChapter => {
      if (!c || typeof c !== 'object') return false
      const o = c as Record<string, unknown>
      return typeof o.title === 'string' && typeof o.startParagraph === 'number'
    }).map((c, i) => ({
      id: c.id || `ch-${i}`,
      title: c.title,
      level: Math.max(0, Math.floor(c.level ?? 0)),
      startParagraph: Math.max(0, Math.floor(c.startParagraph)),
    }))
  } catch {
    return null
  }
}
