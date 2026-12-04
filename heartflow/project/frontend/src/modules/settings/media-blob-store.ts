// ============================================================
// 背景媒体 blob 存储（宪法第一条：本地私有 · 零云端上报）
// ------------------------------------------------------------
// 背景图片/视频原以 dataUrl 写进 config → localStorage 单键全量存储，
// 受 5MB 配额硬约束。此层把媒体本体放进 IndexedDB（配额以百 MB 计），
// config 里只留 `idb:<key>` 轻量引用；渲染侧用 resolveMediaSrc 还原为
// objectURL。旧 dataUrl / blob / asset 链接一律直通，老配置零行为变化。
//
// 后端可注入：测试注入内存实现，生产走原生 IndexedDB（零依赖）。
// ============================================================

export const IDB_PREFIX = 'idb:'

export interface IMediaBlobRecord {
  blob: Blob
  mimeType: string
  name: string
}

export interface IMediaBlobListItem {
  id: string
  size: number
  mimeType: string
  name: string
}

export interface IMediaBlobBackend {
  put(rec: IMediaBlobRecord): Promise<string>
  get(id: string): Promise<IMediaBlobRecord | null>
  remove(id: string): Promise<void>
  list(): Promise<IMediaBlobListItem[]>
}

const DB_NAME = 'hf_background_media'
const DB_VERSION = 1
const STORE_NAME = 'media'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB 不可用'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(db => new Promise<T>((resolve, reject) => {
    const request = fn(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME))
    request.onsuccess = () => { resolve(request.result); db.close() }
    request.onerror = () => { reject(request.error); db.close() }
  }))
}

const idbBackend: IMediaBlobBackend = {
  async put(rec) {
    const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    await tx('readwrite', s => s.put({ id, ...rec }))
    return id
  },
  async get(id) {
    const rec = await tx<any>('readonly', s => s.get(id))
    return rec ? { blob: rec.blob, mimeType: rec.mimeType, name: rec.name } : null
  },
  async remove(id) {
    await tx('readwrite', s => s.delete(id))
  },
  async list() {
    const rows = await tx<any[]>('readonly', s => s.getAll())
    return (rows ?? []).map(r => ({ id: r.id, size: r.blob?.size ?? 0, mimeType: r.mimeType, name: r.name }))
  },
}

// 生产默认走 IndexedDB；测试注入内存后端。
let backend: IMediaBlobBackend = idbBackend
export function setMediaBlobBackend(b: IMediaBlobBackend): void { backend = b }

// objectURL 缓存：同一引用只 createObjectURL 一次，删除时统一 revoke，避免泄漏。
const urlCache = new Map<string, string>()

export async function putMediaBlob(file: File): Promise<string> {
  const id = await backend.put({ blob: file, mimeType: file.type, name: file.name })
  return `${IDB_PREFIX}${id}`
}

/** 把引用还原为可加载 URL；旧 dataUrl/blob/asset 原样直通；引用丢失返回 null。 */
export async function resolveMediaSrc(ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null
  if (!ref.startsWith(IDB_PREFIX)) return ref
  const cached = urlCache.get(ref)
  if (cached) return cached
  const rec = await backend.get(ref.slice(IDB_PREFIX.length))
  if (!rec) return null
  const url = URL.createObjectURL(rec.blob)
  urlCache.set(ref, url)
  return url
}

/**
 * 直接取回 Blob 本体（E2 故事页内嵌音频用）：仅读本地 IndexedDB，
 * 不产生 objectURL、不触发任何网络请求。旧 dataUrl/blob 引用原样返回其 URL 不可读 ⇒ 返回 null。
 */
export async function readMediaBlob(ref: string | null | undefined): Promise<Blob | null> {
  if (!ref || !ref.startsWith(IDB_PREFIX)) return null
  try {
    const rec = await backend.get(ref.slice(IDB_PREFIX.length))
    return rec?.blob ?? null
  } catch {
    return null
  }
}

/** 删除媒体本体；同时释放已缓存的 objectURL。 */
export async function deleteMediaBlob(ref: string): Promise<void> {
  if (!ref.startsWith(IDB_PREFIX)) return
  const cached = urlCache.get(ref)
  if (cached) { URL.revokeObjectURL(cached); urlCache.delete(ref) }
  await backend.remove(ref.slice(IDB_PREFIX.length))
}

/** 容量统计（给性能调试面板用）。 */
export async function listMediaBlobs(): Promise<IMediaBlobListItem[]> {
  return backend.list()
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  if (n >= 1024) return `${Math.round(n / 1024)} KB`
  return `${n} B`
}
