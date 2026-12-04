// ============================================================
// D5 · 端侧增强副本 KV（默认关 / fail-soft / 独立存储）
// ------------------------------------------------------------
// 只存字符串 key（date#index 或 entry id）与副本 dataURL，绝不 import photo-diary.ts
// （避免运行时环）。副本是「另存的新图」，原图 / edits / extras 零侵入。
// 默认关零写入；条数上限 20；dataUrl 必须是合法 data:image/ 前缀，杜绝注入。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { isEnhanceAlgo, normalizeEnhanceStrength, type EnhanceAlgo } from './photo-enhance'

export const PHOTO_ENHANCE_KEY = 'hf:anchor:photo_enhance'

export const ENHANCE_COPY_LIMIT = 20

/** 增强副本 id：`cp_` 前缀 + 22 字符内 */
const COPY_ID_RE = /^cp_[a-z0-9_-]{1,21}$/

export interface EnhanceCopy {
  id: string
  /** 来源定位：date#index（或 entry id），纯字符串，不反查数据层 */
  sourceKey: string
  algo: EnhanceAlgo
  strength: number
  dataUrl: string
  createdAt: string
}

export interface PhotoEnhanceData {
  version: 1
  enabled: boolean
  copies: EnhanceCopy[]
}

export const DEFAULT_PHOTO_ENHANCE: PhotoEnhanceData = { version: 1, enabled: false, copies: [] }

function isDataImage(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.startsWith('data:image/')
}

function isValidCopyId(raw: unknown): raw is string {
  return typeof raw === 'string' && COPY_ID_RE.test(raw)
}

/**
 * fail-soft 归一化：enabled 严格 true；copies 非数组丢弃；逐条校验
 * id / sourceKey / algo 白名单 / strength 限幅 / dataUrl 前缀 / createdAt，
 * 非法条目丢弃、id 去重、超过上限截断，空 → 空数组。
 */
export function normalizePhotoEnhance(raw: unknown): PhotoEnhanceData {
  if (!raw || typeof raw !== 'object') return { version: 1, enabled: false, copies: [] }
  const d = raw as Partial<PhotoEnhanceData>
  const enabled = d.enabled === true
  if (!Array.isArray(d.copies)) return { version: 1, enabled, copies: [] }
  const seen = new Set<string>()
  const copies: EnhanceCopy[] = []
  for (const item of d.copies) {
    if (copies.length >= ENHANCE_COPY_LIMIT) break
    if (!item || typeof item !== 'object') continue
    const c = item as Partial<EnhanceCopy>
    if (!isValidCopyId(c.id) || seen.has(c.id)) continue
    if (typeof c.sourceKey !== 'string' || !c.sourceKey) continue
    if (!isEnhanceAlgo(c.algo)) continue
    if (!isDataImage(c.dataUrl)) continue
    if (typeof c.createdAt !== 'string' || !c.createdAt) continue
    seen.add(c.id)
    copies.push({
      id: c.id,
      sourceKey: c.sourceKey,
      algo: c.algo,
      strength: normalizeEnhanceStrength(c.strength),
      dataUrl: c.dataUrl,
      createdAt: c.createdAt,
    })
  }
  return { version: 1, enabled, copies }
}

export function loadPhotoEnhance(): PhotoEnhanceData {
  return normalizePhotoEnhance(getKV<PhotoEnhanceData | null>(PHOTO_ENHANCE_KEY, null))
}

function save(data: PhotoEnhanceData): PhotoEnhanceData {
  const next = normalizePhotoEnhance(data)
  // 深拷贝写入：dataUrl 是字符串，逐项复制对象，调用方持有的引用不会被缓存污染
  setKV(PHOTO_ENHANCE_KEY, {
    version: 1,
    enabled: next.enabled,
    copies: next.copies.map(c => ({ ...c })),
  })
  return next
}

export function setPhotoEnhanceEnabled(enabled: boolean): PhotoEnhanceData {
  const cur = loadPhotoEnhance()
  return save({ version: 1, enabled: enabled === true, copies: cur.copies })
}

let copyCounter = 0

/**
 * 新增副本：sourceKey / algo / dataUrl 非法（或超过条数上限）返回 null（零写入）。
 * strength 归一；createdAt 本地 ISO 时间字符串。
 */
export function addEnhanceCopy(
  sourceKey: unknown,
  algo: unknown,
  strength: unknown,
  dataUrl: unknown,
): EnhanceCopy | null {
  if (typeof sourceKey !== 'string' || !sourceKey) return null
  if (!isEnhanceAlgo(algo)) return null
  if (!isDataImage(dataUrl)) return null
  const cur = loadPhotoEnhance()
  if (cur.copies.length >= ENHANCE_COPY_LIMIT) return null
  copyCounter += 1
  const id = `cp_${Date.now().toString(36)}${copyCounter.toString(36)}`.slice(0, 24)
  const copy: EnhanceCopy = {
    id,
    sourceKey,
    algo,
    strength: normalizeEnhanceStrength(strength),
    dataUrl,
    createdAt: new Date().toISOString(),
  }
  save({ version: 1, enabled: cur.enabled, copies: [...cur.copies, copy] })
  return copy
}

/** 删除单个副本；id 不存在时零变化 */
export function deleteEnhanceCopy(id: string): PhotoEnhanceData {
  const cur = loadPhotoEnhance()
  return save({ version: 1, enabled: cur.enabled, copies: cur.copies.filter(c => c.id !== id) })
}

/** 清空全部副本（保留开关状态） */
export function clearEnhanceCopies(): PhotoEnhanceData {
  const cur = loadPhotoEnhance()
  return save({ version: 1, enabled: cur.enabled, copies: [] })
}

/** 按 sourceKey 查副本（只读，返回新数组，不写 KV） */
export function findCopiesBySourceKey(sourceKey: string): EnhanceCopy[] {
  return loadPhotoEnhance().copies.filter(c => c.sourceKey === sourceKey)
}
