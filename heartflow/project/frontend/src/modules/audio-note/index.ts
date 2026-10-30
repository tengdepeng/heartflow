// ============================================================
// 录音笔记 · 模块主体
//
// 存储分工（关键设计）：
//   - 音频本体 → IndexedDB（独立库 heartflow-audio-notes）
//   - 元数据   → storage KV（audio:notes）
// 为什么不把音频塞进主 schema：主 schema 是「单键全量写入」，每次 saveSchema
// 都要 JSON.stringify 整库；一段 1 分钟 opus 约 0.5~1MB，base64 后 ×1.37，
// 几条录音就能把整库序列化拖垮并触发 QuotaExceeded。故音频走 IndexedDB，
// 主 schema 只留不到 1KB 的元数据。
//
// 宪法第 1 条（本地私有）：全程零网络端点，音频永不上传。
// ============================================================

import { storage } from '../../engine/storage'
import type { AudioMark, AudioNoteMeta, LocalRecording } from './types'

const META_KEY = 'audio:notes'
const DB_NAME = 'heartflow-audio-notes'
const DB_VERSION = 1
const STORE = 'blobs'

export type { AudioMark, AudioNoteMeta, LocalRecording, RecorderStatus } from './types'
export { useLocalRecorder, isRecordingSupported } from './recorder'

// ============================================================
// IndexedDB（音频本体）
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
// 元数据（KV）+ 脏数据哨兵
// ============================================================

/**
 * 逐条规范化元数据。
 * 存量/被改脏的 KV 里可能出现缺字段或类型不符的条目（同外链房 ai 配置白屏事故
 * 同一机理：迁移只做浅合并，不补齐嵌套字段）。这里在读取侧补齐，
 * 保证消费方拿到的对象形状恒定，不会因 undefined 抛错白屏。
 */
function sanitizeMeta(raw: unknown): AudioNoteMeta | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (typeof m.id !== 'string' || !m.id) return null
  const marks: AudioMark[] = Array.isArray(m.marks)
    ? m.marks
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => ({
          tMs: typeof x.tMs === 'number' && Number.isFinite(x.tMs) ? x.tMs : 0,
          label: typeof x.label === 'string' ? x.label : '',
        }))
    : []
  return {
    id: m.id,
    title: typeof m.title === 'string' && m.title ? m.title : '未命名录音',
    createdAt: typeof m.createdAt === 'number' ? m.createdAt : 0,
    durationMs: typeof m.durationMs === 'number' ? m.durationMs : 0,
    mime: typeof m.mime === 'string' && m.mime ? m.mime : 'audio/webm',
    sizeBytes: typeof m.sizeBytes === 'number' ? m.sizeBytes : 0,
    marks,
  }
}

function readMeta(): AudioNoteMeta[] {
  const raw = storage.getKV<AudioNoteMeta[]>(META_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeMeta).filter((x): x is AudioNoteMeta => x !== null)
}

function writeMeta(notes: AudioNoteMeta[]): void {
  storage.setKV(META_KEY, notes)
}

// ============================================================
// 对外 API
// ============================================================

export function listNotes(): AudioNoteMeta[] {
  return readMeta().sort((a, b) => b.createdAt - a.createdAt)
}

function newId(): string {
  return `an_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** 保存一段录音。IndexedDB 写失败时返回 null（不留下无音频的幽灵条目）。 */
export async function saveNote(rec: LocalRecording, title?: string): Promise<AudioNoteMeta | null> {
  const id = newId()
  const meta: AudioNoteMeta = {
    id,
    title: title?.trim() || defaultTitle(),
    createdAt: Date.now(),
    durationMs: rec.durationMs,
    mime: rec.mime,
    sizeBytes: rec.blob.size,
    marks: rec.marks.map((m) => ({ ...m })),
  }
  const ok = await putBlob(id, rec.blob)
  if (!ok) return null
  writeMeta([meta, ...readMeta()])
  return meta
}

function defaultTitle(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `录音 ${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export async function deleteNote(id: string): Promise<boolean> {
  const notes = readMeta()
  const next = notes.filter((n) => n.id !== id)
  if (next.length === notes.length) return false
  await removeBlob(id)
  writeMeta(next)
  return true
}

export function renameNote(id: string, title: string): AudioNoteMeta[] {
  const notes = readMeta()
  const target = notes.find((n) => n.id === id)
  if (!target) return notes
  target.title = title.trim() || target.title
  writeMeta(notes)
  return notes
}

export function addMark(id: string, mark: AudioMark): AudioNoteMeta[] {
  const notes = readMeta()
  const target = notes.find((n) => n.id === id)
  if (!target) return notes
  target.marks = [...target.marks, mark].sort((a, b) => a.tMs - b.tMs)
  writeMeta(notes)
  return notes
}

export function removeMark(id: string, index: number): AudioNoteMeta[] {
  const notes = readMeta()
  const target = notes.find((n) => n.id === id)
  if (!target || index < 0 || index >= target.marks.length) return notes
  target.marks = target.marks.filter((_, i) => i !== index)
  writeMeta(notes)
  return notes
}

/** 取回放用的临时 URL；调用方负责 revokeObjectURL。 */
export async function getNoteUrl(id: string): Promise<string | null> {
  const blob = await readBlob(id)
  if (!blob) return null
  try {
    return URL.createObjectURL(blob)
  } catch {
    return null
  }
}

export async function getNoteBlob(id: string): Promise<Blob | null> {
  return readBlob(id)
}

// ============================================================
// 展示用格式化
// ============================================================

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00'
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
