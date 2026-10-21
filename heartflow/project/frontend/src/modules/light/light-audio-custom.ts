/**
 * INCR-662 · 自定义音频存储引擎
 * 对标 Insight Timer Custom Library
 *
 * localStorage 5MB 上限 → 用 IndexedDB 存 File blob
 * 播放时用 URL.createObjectURL(blob)
 */

const DB_NAME = 'hf_light_custom_audio'
const DB_VERSION = 1
const STORE_NAME = 'audios'

/** 自定义音频条目 */
export interface CustomAudio {
  /** UUID v4（或时间戳 fallback） */
  id: string
  /** 原始文件名 */
  name: string
  /** 字节大小 */
  size: number
  /** MIME type */
  type: string
  /** ISO 创建时间 */
  createdAt: string
}

/** 带 blob 的条目（仅内部用） */
interface CustomAudioWithBlob extends CustomAudio {
  blob: Blob
}

// ---- IndexedDB 封装（纯原生 API，零依赖）----
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function genId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return (crypto as { randomUUID(): string }).randomUUID()
  }
  return `ca_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

// ---- 上传限制 ----
export const CUSTOM_AUDIO_MAX_BYTES = 50 * 1024 * 1024 // 50MB
export const CUSTOM_AUDIO_ACCEPTED = 'audio/*'

/** 文件校验（大小 + 类型） */
export function validateCustomAudio(file: File): { ok: boolean; reason?: string } {
  if (!file) return { ok: false, reason: '未选中文件' }
  if (file.size > CUSTOM_AUDIO_MAX_BYTES) {
    return { ok: false, reason: `文件过大（${(file.size / 1024 / 1024).toFixed(1)}MB > 50MB 上限）` }
  }
  if (file.size === 0) return { ok: false, reason: '文件为空' }
  // MIME type 宽松校验——有些浏览器文件上传时 type 可能为空
  if (file.type && !file.type.startsWith('audio/')) {
    return { ok: false, reason: `非音频文件（${file.type}）` }
  }
  return { ok: true }
}

/** 保存文件到 IndexedDB */
export async function saveCustomAudio(file: File): Promise<CustomAudio> {
  const v = validateCustomAudio(file)
  if (!v.ok) throw new Error(v.reason)

  const db = await openDB()
  const entry: CustomAudioWithBlob = {
    id: genId(),
    name: file.name,
    size: file.size,
    type: file.type || 'audio/*',
    createdAt: new Date().toISOString(),
    blob: file,
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(entry)
    tx.oncomplete = () => {
      const { blob, ...meta } = entry
      void blob // blob 已存 DB，返回 metadata
      resolve(meta)
    }
    tx.onerror = () => reject(tx.error)
  })
}

/** 列出所有自定义音频（按 createdAt 降序） */
export async function getCustomAudios(): Promise<CustomAudio[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => {
      const all = (req.result || []) as CustomAudioWithBlob[]
      // 返回 metadata（不含 blob），按时间降序
      const out: CustomAudio[] = all.map(({ blob: _b, ...meta }) => meta)
      out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      resolve(out)
    }
    req.onerror = () => reject(req.error)
  })
}

/** 获取单条（带 blob） */
export async function getCustomAudioBlob(id: string): Promise<Blob | null> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(id)
    req.onsuccess = () => {
      const entry = req.result as CustomAudioWithBlob | undefined
      resolve(entry?.blob ?? null)
    }
    req.onerror = () => reject(req.error)
  })
}

/** 删除 */
export async function removeCustomAudio(id: string): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/** 格式化文件大小 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 检查 IndexedDB 是否可用 */
export function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined'
}
