// ============================================================
// 扫描全能王 · 文档扫描副本 KV（默认关 / fail-soft / 复用照片检索索引）
// ------------------------------------------------------------
// 只存字符串 key（date#index）、四角坐标与校正图 dataURL，不碰原图；
// 条数上限 20；OCR 走既有 photo-ocr → photo-search-index，零新增检索体系。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import type { IPoint } from './document-scan'
import { recognizePhotoIntoIndex } from './photo-ocr'

export const DOCUMENT_SCAN_KEY = 'hf:anchor:document_scans'
export const DOCUMENT_SCAN_COPY_LIMIT = 20

const COPY_ID_RE = /^sc_[a-z0-9_-]{1,21}$/

export interface IDocumentScanCopy {
  id: string
  /** 来源定位：date#index */
  sourceKey: string
  quad: IPoint[]
  dataUrl: string
  createdAt: string
}

export interface IDocumentScanData {
  version: 1
  enabled: boolean
  copies: IDocumentScanCopy[]
}

export const DEFAULT_DOCUMENT_SCAN: IDocumentScanData = { version: 1, enabled: false, copies: [] }

function isDataImage(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.startsWith('data:image/')
}

function normalizeQuad(raw: unknown): IPoint[] {
  if (!Array.isArray(raw) || raw.length !== 4) return []
  return raw.map(p => {
    const o = p as Partial<IPoint>
    return {
      x: Number.isFinite(Number(o?.x)) ? Number(o.x) : 0,
      y: Number.isFinite(Number(o?.y)) ? Number(o.y) : 0,
    }
  })
}

export function normalizeDocumentScan(raw: unknown): IDocumentScanData {
  if (!raw || typeof raw !== 'object') return { version: 1, enabled: false, copies: [] }
  const d = raw as Partial<IDocumentScanData>
  const enabled = d.enabled === true
  if (!Array.isArray(d.copies)) return { version: 1, enabled, copies: [] }
  const seen = new Set<string>()
  const copies: IDocumentScanCopy[] = []
  for (const item of d.copies) {
    if (copies.length >= DOCUMENT_SCAN_COPY_LIMIT) break
    if (!item || typeof item !== 'object') continue
    const c = item as Partial<IDocumentScanCopy>
    if (typeof c.id !== 'string' || !COPY_ID_RE.test(c.id) || seen.has(c.id)) continue
    if (typeof c.sourceKey !== 'string' || !c.sourceKey || !isDataImage(c.dataUrl)) continue
    if (typeof c.createdAt !== 'string' || !c.createdAt) continue
    seen.add(c.id)
    copies.push({
      id: c.id,
      sourceKey: c.sourceKey,
      quad: normalizeQuad(c.quad),
      dataUrl: c.dataUrl,
      createdAt: c.createdAt,
    })
  }
  return { version: 1, enabled, copies }
}

export function loadDocumentScan(): IDocumentScanData {
  return normalizeDocumentScan(getKV<IDocumentScanData | null>(DOCUMENT_SCAN_KEY, null))
}

function save(data: IDocumentScanData): IDocumentScanData {
  const next = normalizeDocumentScan(data)
  setKV(DOCUMENT_SCAN_KEY, {
    version: 1,
    enabled: next.enabled,
    copies: next.copies.map(c => ({ ...c, quad: c.quad.map(p => ({ ...p })) })),
  })
  return next
}

export function setDocumentScanEnabled(enabled: boolean): IDocumentScanData {
  return save({ ...loadDocumentScan(), enabled: enabled === true })
}

let scanCounter = 0

export function addDocumentScanCopy(
  sourceKey: unknown,
  quad: IPoint[],
  dataUrl: unknown,
): IDocumentScanCopy | null {
  if (typeof sourceKey !== 'string' || !sourceKey || !isDataImage(dataUrl)) return null
  const cur = loadDocumentScan()
  if (cur.copies.length >= DOCUMENT_SCAN_COPY_LIMIT) return null
  scanCounter += 1
  const copy: IDocumentScanCopy = {
    id: `sc_${Date.now().toString(36)}${scanCounter.toString(36)}`.slice(0, 24),
    sourceKey,
    quad: normalizeQuad(quad),
    dataUrl,
    createdAt: new Date().toISOString(),
  }
  save({ version: 1, enabled: cur.enabled, copies: [...cur.copies, copy] })
  return copy
}

export function deleteDocumentScanCopy(id: string): IDocumentScanData {
  const cur = loadDocumentScan()
  return save({ version: 1, enabled: cur.enabled, copies: cur.copies.filter(c => c.id !== id) })
}

export function clearDocumentScanCopies(): IDocumentScanData {
  const cur = loadDocumentScan()
  return save({ version: 1, enabled: cur.enabled, copies: [] })
}

export function findDocumentScansBySourceKey(sourceKey: string): IDocumentScanCopy[] {
  return loadDocumentScan().copies.filter(c => c.sourceKey === sourceKey)
}

/** 校正图写回既有照片检索索引的 OCR 字段（沿用 C3 的引擎门控，不新造索引） */
export async function ocrDocumentCopyIntoIndex(copy: IDocumentScanCopy): Promise<{ ok: boolean; text: string; error?: string }> {
  return recognizePhotoIntoIndex({ key: copy.sourceKey, dataUrl: copy.dataUrl })
}
