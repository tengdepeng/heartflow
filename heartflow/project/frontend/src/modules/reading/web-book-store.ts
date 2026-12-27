// ============================================================
// 阅览殿 · Web 大书正文分块存储（OPFS 优先，IndexedDB 兜底）
// ------------------------------------------------------------
// Web 端主库（heartflow:storage）仍保持 localStorage 单键契约（见
// docs/storage-idb-scope-2026-11-26.md：整套换 IDB 会破坏同步 flush /
// 跨标签同步 / 启动加密判定，已被否决）。
// 这里只把「超过阈值的大书正文」从主库溢出到浏览器大容量存储：
//   1) OPFS 优先：navigator.storage.getDirectory() → 原始文本分块文件
//   2) IndexedDB 兜底：OPFS 不可用或写入失败时使用
// 每次写入使用独立 generation 目录/键前缀，全部成功后才由 book-content
// 切换元信息；失败不会破坏上一版正文。
// ============================================================

export type WebBookStoreKind = 'opfs' | 'idb'

export interface WebBookChunkWriteResult {
  backend: WebBookStoreKind
  generation: string
  chunks: number
}

const OPFS_ROOT_DIR = 'heartflow-books'
const IDB_NAME = 'heartflow-books'
const IDB_VERSION = 1
const IDB_STORE = 'chunks'
const READ_BATCH = 3

function hasOpfs(): boolean {
  if (typeof navigator === 'undefined') return false
  const storage = (navigator as Navigator & {
    storage?: { getDirectory?: () => Promise<FileSystemDirectoryHandle> }
  }).storage
  return !!storage && typeof storage.getDirectory === 'function'
}

function hasIdb(): boolean {
  return typeof indexedDB !== 'undefined'
}

/** 当前环境可用的大书浏览器存储；两者都不可用时返回 null */
export function detectWebBookStore(): WebBookStoreKind | null {
  if (hasOpfs()) return 'opfs'
  if (hasIdb()) return 'idb'
  return null
}

/** Web 端是否具备大书分块存储（供迁移/导入路径判断） */
export function hasWebBookStore(): boolean {
  return detectWebBookStore() !== null
}

function makeGeneration(): string {
  return `g${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** OPFS 目录名必须是合法的跨平台文件名：UTF-8 字节转十六进制，避免路径分隔符/通配符 */
function opfsBookDirName(bookId: string): string {
  const bytes = new TextEncoder().encode(bookId)
  let out = ''
  for (const b of bytes) out += b.toString(16).padStart(2, '0')
  return out || 'empty'
}

function chunkFileName(index: number): string {
  return `${String(index).padStart(6, '0')}.txt`
}

// ---- OPFS 实现 ----

async function getOpfsBooksDir(create: boolean): Promise<FileSystemDirectoryHandle> {
  const storage = (navigator as Navigator & {
    storage: { getDirectory: () => Promise<FileSystemDirectoryHandle> }
  }).storage
  const root = await storage.getDirectory()
  return root.getDirectoryHandle(OPFS_ROOT_DIR, { create })
}

async function getOpfsBookDir(bookId: string, create: boolean): Promise<FileSystemDirectoryHandle> {
  const books = await getOpfsBooksDir(create)
  return books.getDirectoryHandle(opfsBookDirName(bookId), { create })
}

async function opfsWriteChunks(
  bookId: string,
  generation: string,
  text: string,
  chunkChars: number,
): Promise<number> {
  const bookDir = await getOpfsBookDir(bookId, true)
  const genDir = await bookDir.getDirectoryHandle(generation, { create: true })
  const total = Math.max(1, Math.ceil(text.length / chunkChars))
  for (let i = 0; i < total; i++) {
    const part = text.slice(i * chunkChars, (i + 1) * chunkChars)
    const fileHandle = await genDir.getFileHandle(chunkFileName(i), { create: true })
    const writable = await fileHandle.createWritable()
    try {
      await writable.write(part)
    } finally {
      await writable.close()
    }
  }
  return total
}

async function opfsReadChunk(bookDir: FileSystemDirectoryHandle, generation: string, index: number): Promise<string> {
  const genDir = await bookDir.getDirectoryHandle(generation, { create: false })
  const fileHandle = await genDir.getFileHandle(chunkFileName(index), { create: false })
  const file = await fileHandle.getFile()
  return file.text()
}

async function opfsReadChunks(bookId: string, generation: string, chunks: number): Promise<string> {
  const bookDir = await getOpfsBookDir(bookId, false)
  const parts: string[] = new Array(chunks)
  for (let start = 0; start < chunks; start += READ_BATCH) {
    const batch: number[] = []
    for (let i = start; i < Math.min(start + READ_BATCH, chunks); i++) batch.push(i)
    const texts = await Promise.all(batch.map(i => opfsReadChunk(bookDir, generation, i)))
    for (let k = 0; k < batch.length; k++) parts[batch[k]] = texts[k]
  }
  return parts.join('')
}

async function opfsRemoveGeneration(bookId: string, generation: string): Promise<void> {
  try {
    const bookDir = await getOpfsBookDir(bookId, false)
    await bookDir.removeEntry(generation, { recursive: true })
  } catch {
    /* 目录不存在或已清理 */
  }
}

async function opfsRemoveBook(bookId: string): Promise<void> {
  try {
    const books = await getOpfsBooksDir(false)
    await books.removeEntry(opfsBookDirName(bookId), { recursive: true })
  } catch {
    /* 目录不存在或已清理 */
  }
}

// ---- IndexedDB 实现 ----

let _dbPromise: Promise<IDBDatabase> | null = null

function openBookDb(): Promise<IDBDatabase> {
  if (!hasIdb()) return Promise.reject(new Error('IndexedDB 不可用'))
  if (_dbPromise) return _dbPromise
  _dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      _dbPromise = null
      reject(req.error ?? new Error('打开 IndexedDB 失败'))
    }
  })
  return _dbPromise
}

function chunkKey(bookId: string, generation: string, index: number): string {
  return `${bookId}\u0000${generation}\u0000${String(index).padStart(6, '0')}`
}

async function idbWriteChunks(
  bookId: string,
  generation: string,
  text: string,
  chunkChars: number,
): Promise<number> {
  const db = await openBookDb()
  const total = Math.max(1, Math.ceil(text.length / chunkChars))
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    for (let i = 0; i < total; i++) {
      const part = text.slice(i * chunkChars, (i + 1) * chunkChars)
      store.put({ key: chunkKey(bookId, generation, i), text: part })
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 写入失败'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 写入中止'))
  })
  return total
}

async function idbReadChunk(db: IDBDatabase, key: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const req = tx.objectStore(IDB_STORE).get(key)
    req.onsuccess = () => {
      const row = req.result as { text?: unknown } | undefined
      if (!row || typeof row.text !== 'string') {
        reject(new Error(`IndexedDB 分块缺失：${key}`))
        return
      }
      resolve(row.text)
    }
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 读取失败'))
  })
}

async function idbReadChunks(bookId: string, generation: string, chunks: number): Promise<string> {
  const db = await openBookDb()
  const parts: string[] = new Array(chunks)
  for (let start = 0; start < chunks; start += READ_BATCH) {
    const batch: number[] = []
    for (let i = start; i < Math.min(start + READ_BATCH, chunks); i++) batch.push(i)
    const texts = await Promise.all(batch.map(i => idbReadChunk(db, chunkKey(bookId, generation, i))))
    for (let k = 0; k < batch.length; k++) parts[batch[k]] = texts[k]
  }
  return parts.join('')
}

async function idbDeleteRangePrefix(db: IDBDatabase, prefix: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    // 所有键都以 bookId\u0000 开头；\uffff 保证覆盖其后的所有 generation/分块键
    const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`)
    store.delete(range)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 清理失败'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 清理中止'))
  })
}

async function idbRemoveGeneration(bookId: string, generation: string): Promise<void> {
  try {
    const db = await openBookDb()
    await idbDeleteRangePrefix(db, `${bookId}\u0000${generation}\u0000`)
  } catch {
    /* 清理失败不影响已写入的新 generation */
  }
}

async function idbRemoveBook(bookId: string): Promise<void> {
  try {
    const db = await openBookDb()
    await idbDeleteRangePrefix(db, `${bookId}\u0000`)
  } catch {
    /* 忽略 */
  }
}

// ---- 对外接口 ----

/** 写入大书正文分块（自动优先 OPFS，失败或不可用时回退 IndexedDB）。 */
export async function writeWebBookChunks(
  bookId: string,
  text: string,
  chunkChars: number,
): Promise<WebBookChunkWriteResult> {
  if (!bookId) throw new Error('缺少 bookId')
  const generation = makeGeneration()
  const preferred = detectWebBookStore()
  if (!preferred) {
    throw new Error('当前浏览器不支持 OPFS / IndexedDB，无法保存大书正文')
  }
  const total = Math.max(1, Math.ceil(text.length / chunkChars))

  if (preferred === 'opfs') {
    try {
      const chunks = await opfsWriteChunks(bookId, generation, text, chunkChars)
      return { backend: 'opfs', generation, chunks }
    } catch (err) {
      await opfsRemoveGeneration(bookId, generation)
      if (!hasIdb()) {
        throw new Error(`OPFS 写入大书正文失败：${err instanceof Error ? err.message : String(err)} (${text.length} 字)`)
      }
      console.warn('[web-book-store] OPFS 写入失败，回退 IndexedDB：', err)
    }
  }

  try {
    const chunks = await idbWriteChunks(bookId, generation, text, chunkChars)
    return { backend: 'idb', generation, chunks }
  } catch (err) {
    await idbRemoveGeneration(bookId, generation)
    throw new Error(`IndexedDB 写入大书正文失败：${err instanceof Error ? err.message : String(err)} (${text.length} 字，${total} 块)`)
  }
}

/** 按元信息读取大书正文（保持原始分块顺序）。 */
export async function readWebBookChunks(
  bookId: string,
  backend: WebBookStoreKind,
  generation: string,
  chunks: number,
): Promise<string> {
  if (!bookId || !generation || chunks <= 0) {
    throw new Error('大书正文元信息不完整')
  }
  if (backend === 'opfs') {
    return opfsReadChunks(bookId, generation, chunks)
  }
  return idbReadChunks(bookId, generation, chunks)
}

/** 清理大书分块；传 generation 只清理该版本，不传则清理整本书。 */
export async function clearWebBookChunks(
  bookId: string,
  backend: WebBookStoreKind,
  generation?: string,
): Promise<void> {
  if (!bookId) return
  if (backend === 'opfs') {
    if (generation) await opfsRemoveGeneration(bookId, generation)
    else await opfsRemoveBook(bookId)
    return
  }
  if (generation) await idbRemoveGeneration(bookId, generation)
  else await idbRemoveBook(bookId)
}

/** 供测试重置模块级 DB 缓存 */
export function resetWebBookStoreForTests(): void {
  _dbPromise = null
}