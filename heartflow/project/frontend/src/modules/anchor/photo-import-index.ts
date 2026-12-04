// ============================================================
// A2 · 文件夹增量导入去重索引（文件名/相对路径 + 字节数）
// 独立 KV，只记录已导入文件的指纹，不复制原图；本地私有、零网络。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_IMPORT_INDEX_KEY = 'hf:anchor:photo_import_index'

export interface PhotoImportEntry {
  key: string
  date: string
  importedAt: string
}

export interface PhotoImportIndex {
  version: 1
  entries: PhotoImportEntry[]
}

const EMPTY: PhotoImportIndex = { version: 1, entries: [] }

/** 指纹：相对路径优先（保留目录结构），退化到文件名；加字节数抗同名不同图 */
export function photoFileKey(file: File): string {
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name || ''
  return `${path}|${Math.max(0, Math.round(file.size || 0))}`
}

export function loadPhotoImportIndex(): PhotoImportIndex {
  const raw = getKV<PhotoImportIndex | null>(PHOTO_IMPORT_INDEX_KEY, null)
  if (!raw || !Array.isArray(raw.entries)) return { ...EMPTY, entries: [] }
  const entries = raw.entries.filter((e): e is PhotoImportEntry =>
    !!e && typeof e.key === 'string' && e.key.length > 0 &&
    typeof e.date === 'string' && e.date.length > 0,
  )
  return { version: 1, entries }
}

/** 记录本次实际写入成功的指纹；已存在的跳过，避免重复膨胀 */
export function recordPhotoImportKeys(keys: string[], date: string): void {
  if (keys.length === 0) return
  const index = loadPhotoImportIndex()
  const seen = new Set(index.entries.map(e => e.key))
  const at = new Date().toISOString()
  const fresh: PhotoImportEntry[] = []
  for (const key of keys) {
    if (seen.has(key)) continue
    seen.add(key)
    fresh.push({ key, date, importedAt: at })
  }
  if (!fresh.length) return
  setKV(PHOTO_IMPORT_INDEX_KEY, { version: 1, entries: [...index.entries, ...fresh] })
}

/** dry-run：批次内按指纹去重，再剔除已导入项，给出可导入条数与超出额度 */
export function previewImport(files: File[]): {
  total: number
  duplicate: number
  fresh: number
  picked: File[]
  keys: string[]
} {
  const known = new Set(loadPhotoImportIndex().entries.map(e => e.key))
  const inBatch = new Set<string>()
  let duplicate = 0
  const picked: File[] = []
  const keys: string[] = []
  for (const file of files) {
    const key = photoFileKey(file)
    if (known.has(key) || inBatch.has(key)) {
      duplicate++
      continue
    }
    inBatch.add(key)
    picked.push(file)
    keys.push(key)
  }
  return { total: files.length, duplicate, fresh: picked.length, picked, keys }
}
