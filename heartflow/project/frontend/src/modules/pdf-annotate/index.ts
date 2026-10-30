// ============================================================
// PDF 批注 · 模块主体
//
// 存储分工（沿用 audio-note 的「重本体走 IndexedDB、轻元数据走 KV」范式）：
//   - PDF 字节本体 → IndexedDB（独立库 heartflow-pdf-docs，键 = 内容哈希）
//   - 文档清单    → storage KV（pdf:docs）
//   - 批注元数据  → storage KV（pdf:annos:<docId>）
//
// 为什么不把 PDF 塞进主 schema：单键全量写入 + base64 膨胀，一个几 MB 的
// PDF 就能把整库序列化拖垮并触发 QuotaExceeded。PDF 走 IndexedDB，主 schema
// 只留不到 1KB 的清单/批注元数据。
//
// 宪法第 1 条（本地私有）：全程零网络端点，PDF 永不外传。
// ============================================================

import { storage } from '../../engine/storage'
import type {
  PdfAnnotation,
  PdfDocSummary,
  RectAnnotation,
  NoteAnnotation,
} from './types'
import { loadPdf } from './renderer'
import type { PdfDocument } from './renderer'

/** 新增批注的输入形态（缺 id / createdAt，由模块补齐）。 */
type PdfAnnotationInput =
  | Omit<RectAnnotation, 'id' | 'createdAt'>
  | Omit<NoteAnnotation, 'id' | 'createdAt'>

const DOCS_KEY = 'pdf:docs'
const ANNO_PREFIX = 'pdf:annos:'
const DB_NAME = 'heartflow-pdf-docs'
const DB_VERSION = 1
const STORE = 'blobs'

export type {
  PdfAnnotation,
  PdfAnnotationKind,
  PdfDocMeta,
  PdfDocSummary,
  RectAnnotation,
  NoteAnnotation,
} from './types'
export { loadPdf, renderPage, readPageDims } from './renderer'
export type { PdfDocument } from './renderer'

// ============================================================
// IndexedDB（PDF 字节本体，键 = 内容哈希）
// ============================================================

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    let req: IDBOpenDBRequest
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      resolve(null)
      return
    }
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
  })
  return dbPromise
}

async function putBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openDB()
  if (!db) return false
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(blob, id)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

async function readBlob(id: string): Promise<Blob | null> {
  const db = await openDB()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(id)
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function removeBlob(id: string): Promise<void> {
  const db = await openDB()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

// ============================================================
// 内容哈希（去重 + 作 docId）
// ============================================================

async function computeContentHash(bytes: ArrayBuffer): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const buf = await crypto.subtle.digest('SHA-256', bytes)
      return (
        'h' +
        Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      )
    }
  } catch {
    /* 加密子系统不可用则降级到时间随机 id */
  }
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

// ============================================================
// 脏数据哨兵（读取侧逐项补齐，防旧数据/被改脏导致白屏）
// ============================================================

function sanitizeDoc(raw: unknown): PdfDocSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  if (typeof d.id !== 'string' || !d.id) return null
  return {
    id: d.id,
    name: typeof d.name === 'string' && d.name ? d.name : '未命名文档',
    createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    sizeBytes: typeof d.sizeBytes === 'number' ? d.sizeBytes : 0,
    numPages: typeof d.numPages === 'number' && d.numPages > 0 ? d.numPages : 1,
  }
}

function sanitizeAnno(raw: unknown): PdfAnnotation | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  if (typeof a.id !== 'string' || !a.id) return null
  const kind = a.kind === 'note' ? 'note' : 'rect'
  const base = {
    id: a.id,
    page: typeof a.page === 'number' && a.page > 0 ? Math.floor(a.page) : 1,
    x: clamp01(a.x),
    y: clamp01(a.y),
    color: typeof a.color === 'string' && a.color ? a.color : '#ffd54f',
    createdAt: typeof a.createdAt === 'number' ? a.createdAt : 0,
  }
  if (kind === 'note') {
    return { ...base, kind: 'note', text: typeof a.text === 'string' ? a.text : '' }
  }
  return {
    ...base,
    kind: 'rect',
    w: clamp01(a.w),
    h: clamp01(a.h),
  }
}

function clamp01(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0
  return n < 0 ? 0 : n > 1 ? 1 : n
}

function readDocs(): PdfDocSummary[] {
  const raw = storage.getKV<PdfDocSummary[]>(DOCS_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeDoc).filter((x): x is PdfDocSummary => x !== null)
}

function writeDocs(docs: PdfDocSummary[]): void {
  storage.setKV(DOCS_KEY, docs)
}

function readAnnos(docId: string): PdfAnnotation[] {
  const raw = storage.getKV<PdfAnnotation[]>(ANNO_PREFIX + docId, [])
  if (!Array.isArray(raw)) return []
  return raw
    .map(sanitizeAnno)
    .filter((x): x is PdfAnnotation => x !== null)
    .sort((a, b) => a.createdAt - b.createdAt)
}

function writeAnnos(docId: string, annos: PdfAnnotation[]): void {
  storage.setKV(ANNO_PREFIX + docId, annos)
}

// ============================================================
// 对外 API
// ============================================================

export function listDocs(): PdfDocSummary[] {
  return readDocs().sort((a, b) => b.createdAt - a.createdAt)
}

function newAnnoId(): string {
  return `pa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * 导入并持久化一份 PDF。按内容哈希去重：同一文件再次打开会复用既有 docId
 * （保留已有批注）。返回文档摘要与是否新建。
 */
export async function importPdf(
  bytes: ArrayBuffer,
  name: string,
): Promise<{ doc: PdfDocSummary; created: boolean }> {
  const id = await computeContentHash(bytes)
  const docs = readDocs()
  const existing = docs.find((d) => d.id === id)
  if (existing) {
    // 已存在：仅确保字节仍在 IndexedDB（极端情况下被清缓存则重写）
    const blob = await readBlob(id)
    if (!blob) {
      await putBlob(id, new Blob([bytes], { type: 'application/pdf' }))
    }
    // 重新读取页数/尺寸以确认完整
    try {
      const proxy = await openById(id)
      existing.numPages = proxy.doc.numPages
      writeDocs(docs)
      await proxy.doc.destroy()
    } catch {
      /* 读取失败不致命 */
    }
    return { doc: existing, created: false }
  }

  const ok = await putBlob(id, new Blob([bytes], { type: 'application/pdf' }))
  if (!ok) throw new Error('PDF 字节落盘失败（IndexedDB 不可用或被配额限制）')

  let numPages = 1
  try {
    const proxy = await openById(id)
    numPages = proxy.doc.numPages
    await proxy.doc.destroy()
  } catch {
    /* 解析失败也保留清单条目，UI 会提示损坏 */
  }

  const summary: PdfDocSummary = {
    id,
    name: name || '未命名文档',
    createdAt: Date.now(),
    sizeBytes: bytes.byteLength,
    numPages,
  }
  writeDocs([summary, ...docs])
  return { doc: summary, created: true }
}

/** 打开已持久化的 PDF，返回 pdfjs 文档代理（调用方负责 destroy）。 */
export async function openById(docId: string): Promise<{ doc: PdfDocument; meta: PdfDocSummary }> {
  const docs = readDocs()
  const meta = docs.find((d) => d.id === docId)
  if (!meta) throw new Error('文档不存在')
  const blob = await readBlob(docId)
  if (!blob) throw new Error('PDF 字节缺失（可能被清理）')
  const buf = await blob.arrayBuffer()
  const doc = await loadPdf(buf)
  return { doc, meta }
}

export function hasDoc(docId: string): boolean {
  return readDocs().some((d) => d.id === docId)
}

export function listAnnotations(docId: string): PdfAnnotation[] {
  return readAnnos(docId)
}

export function addAnnotation(docId: string, anno: PdfAnnotationInput): PdfAnnotation {
  const full: PdfAnnotation =
    anno.kind === 'note'
      ? { ...(anno as Extract<PdfAnnotation, { kind: 'note' }>), id: newAnnoId(), createdAt: Date.now() }
      : { ...(anno as Extract<PdfAnnotation, { kind: 'rect' }>), id: newAnnoId(), createdAt: Date.now() }
  writeAnnos(docId, [...readAnnos(docId), full])
  return full
}

export function removeAnnotation(docId: string, annoId: string): PdfAnnotation[] {
  const next = readAnnos(docId).filter((a) => a.id !== annoId)
  writeAnnos(docId, next)
  return next
}

export function updateAnnotation(
  docId: string,
  annoId: string,
  patch: Partial<PdfAnnotation>,
): PdfAnnotation[] {
  const next = readAnnos(docId).map((a) => (a.id === annoId ? ({ ...a, ...patch, id: a.id, kind: a.kind } as PdfAnnotation) : a))
  writeAnnos(docId, next)
  return next
}

/** 删除文档及其全部批注（IndexedDB 字节 + 清单 + 批注 KV）。 */
export async function deleteDoc(docId: string): Promise<void> {
  const docs = readDocs().filter((d) => d.id !== docId)
  writeDocs(docs)
  await removeBlob(docId)
  try {
    storage.setKV(ANNO_PREFIX + docId, [])
  } catch {
    /* 忽略 */
  }
}

// ============================================================
// 展示用格式化
// ============================================================

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
