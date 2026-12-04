// ============================================================
// A4 · 引用式附件（视频 / GIF / PDF / 手绘）默认关
// ------------------------------------------------------------
// 本体只进 IndexedDB（media-blob-store），日记条目只存 `idb:` 引用；
// 本模块不碰 DOM / File，负责开关/预算 KV、MIME 白名单、引用归一化与容量分档。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { IDB_PREFIX, type IMediaBlobListItem } from '../settings/media-blob-store'

export const PHOTO_ATTACHMENTS_KEY = 'hf:anchor:photo_attachments'

export interface PhotoAttachmentsData {
  version: 1
  enabled: boolean
  budgetMB: number
}

export const DEFAULT_PHOTO_ATTACHMENTS: PhotoAttachmentsData = {
  version: 1,
  enabled: false,
  budgetMB: 200,
}

export function normalizePhotoAttachments(raw: unknown): PhotoAttachmentsData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_ATTACHMENTS }
  const d = raw as Partial<PhotoAttachmentsData>
  const budgetMB = typeof d.budgetMB === 'number' && Number.isInteger(d.budgetMB)
    && d.budgetMB >= 1 && d.budgetMB <= 2048
    ? d.budgetMB
    : DEFAULT_PHOTO_ATTACHMENTS.budgetMB
  return { version: 1, enabled: d.enabled === true, budgetMB }
}

export function loadPhotoAttachments(): PhotoAttachmentsData {
  return normalizePhotoAttachments(getKV<PhotoAttachmentsData | null>(PHOTO_ATTACHMENTS_KEY, null))
}

export function setPhotoAttachmentsEnabled(enabled: boolean): PhotoAttachmentsData {
  const next = normalizePhotoAttachments({ ...loadPhotoAttachments(), enabled: enabled === true })
  setKV(PHOTO_ATTACHMENTS_KEY, next)
  return next
}

export function setPhotoAttachmentBudget(n: number): PhotoAttachmentsData {
  const next = normalizePhotoAttachments({ ...loadPhotoAttachments(), budgetMB: n })
  setKV(PHOTO_ATTACHMENTS_KEY, next)
  return next
}

export type PhotoAttachmentKind = 'video' | 'gif' | 'pdf' | 'sketch'

export const ATTACHMENT_KINDS: readonly PhotoAttachmentKind[] = ['video', 'gif', 'pdf', 'sketch']

/** 常见本地格式白名单：视频 / GIF / PDF / 手绘（SVG 与位图） */
export const ATTACHMENT_MIME_KINDS: Readonly<Record<string, PhotoAttachmentKind>> = {
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/quicktime': 'video',
  'video/x-msvideo': 'video',
  'video/ogg': 'video',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'application/x-pdf': 'pdf',
  'image/svg+xml': 'sketch',
  'image/png': 'sketch',
  'image/jpeg': 'sketch',
  'image/webp': 'sketch',
}

/** 白名单外返回 null，调用方给出明确拒绝原因 */
export function kindOfMime(mime: string): PhotoAttachmentKind | null {
  if (typeof mime !== 'string') return null
  return ATTACHMENT_MIME_KINDS[mime.trim().toLowerCase()] ?? null
}

export interface PhotoAttachmentRef {
  /** 必须是 `idb:` 开头的 IndexedDB 引用，绝不接受 dataURL / blob URL */
  id: string
  kind: PhotoAttachmentKind
  mime: string
  name: string
  size: number
  addedAt: string
}

function cleanStr(v: unknown): string {
  return typeof v === 'string' && v.trim() ? v.trim() : ''
}

/** fail-soft：非法字段丢弃、重复 id 去重、非 idb: 引用一律拒绝（防 dataURL 混入） */
export function normalizeAttachmentRefs(raw: unknown): PhotoAttachmentRef[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: PhotoAttachmentRef[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const r = item as Partial<PhotoAttachmentRef>
    const id = cleanStr(r.id)
    const kind = r.kind
    const mime = cleanStr(r.mime)
    const name = cleanStr(r.name)
    const size = typeof r.size === 'number' && Number.isFinite(r.size) && r.size >= 0 ? r.size : -1
    const addedAt = cleanStr(r.addedAt)
    if (!id.startsWith(IDB_PREFIX) || seen.has(id)) continue
    if (!ATTACHMENT_KINDS.includes(kind as PhotoAttachmentKind)) continue
    if (!mime || !name || size < 0 || !addedAt) continue
    seen.add(id)
    out.push({ id, kind: kind as PhotoAttachmentKind, mime, name, size, addedAt })
  }
  return out
}

/** 用 listMediaBlobs 的结果按 id 累加实际占用字节（无记录的引用视为缺失，计 0） */
export function estimateAttachmentUsage(
  refs: PhotoAttachmentRef[],
  list: IMediaBlobListItem[],
): number {
  const sizes = new Map<string, number>()
  for (const item of list) sizes.set(`${IDB_PREFIX}${item.id}`, item.size)
  let total = 0
  for (const ref of refs) total += sizes.get(ref.id) ?? 0
  return total
}

export type TBudgetLevel = 'safe' | 'notice' | 'warning' | 'critical'

/** 60% / 85% / 100% 三档阈值，critical 表示已超预算 */
export function budgetLevel(usedMB: number, budgetMB: number): TBudgetLevel {
  const budget = Number.isFinite(budgetMB) && budgetMB > 0 ? budgetMB : DEFAULT_PHOTO_ATTACHMENTS.budgetMB
  const used = Number.isFinite(usedMB) && usedMB > 0 ? usedMB : 0
  const ratio = used / budget
  if (ratio >= 1) return 'critical'
  if (ratio >= 0.85) return 'warning'
  if (ratio >= 0.6) return 'notice'
  return 'safe'
}
