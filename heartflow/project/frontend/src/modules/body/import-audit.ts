// ============================================================
// 身体温室 · 导入/导出审计批次（#117）
// ------------------------------------------------------------
// 每一次身体数据导入或导出都留一条批次：id、方向、来源、字段、
// 条数、时间戳、授权快照。导入批次可按记录引用整批移除。
// 导出批次只留证据：文件一旦离设备无法召回，UI 必须如实说明。
// ============================================================

import { storage } from '../../engine/storage'
import { storageVersion } from '../../engine/storage/core'
import { IMPORT_AUDIT_KEY } from './storage-keys'
import { readConsent, requireConsent } from './privacy-consent'
import type { DataAction, SensitiveField } from './privacy-consent'
import { SENSITIVE_FIELDS } from './privacy-consent'

export type AuditDirection = DataAction
export type AuditStatus = 'active' | 'revoked'

/** 被导入记录在存储中的定位信息；id 与 externalId 至少给一个。 */
export interface AuditRecordRef {
  /** 记录所在 KV 键，如 hf:body:metrics */
  key: string
  id?: string
  externalId?: string
}

export interface DataAuditBatch {
  id: string
  direction: AuditDirection
  /** 导入来源 / 导出目标，如 csv、apple-health、本地文件 */
  source: string
  fields: SensitiveField[]
  count: number
  createdAt: string
  /** 授权最近变更时刻；null = 不可能发生（recordBatch 会先过门禁） */
  consentUpdatedAt: string | null
  status: AuditStatus
  revokedAt: string | null
  records: AuditRecordRef[]
  note?: string
}

export interface RecordBatchInput {
  direction: AuditDirection
  source: string
  fields: readonly SensitiveField[]
  count: number
  records?: readonly AuditRecordRef[]
  note?: string
}

export interface RevokeResult {
  batch: DataAuditBatch
  /** 实际从 KV 移除的记录数 */
  removed: number
  /** 移除失败的 KV 键；非空时批次保持 active，不谎报撤销成功 */
  failedKeys: string[]
  revoked: boolean
}

function normalizeRecords(raw: unknown): AuditRecordRef[] {
  if (!Array.isArray(raw)) return []
  const out: AuditRecordRef[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const r = item as Partial<AuditRecordRef>
    if (typeof r.key !== 'string' || !r.key) continue
    const ref: AuditRecordRef = { key: r.key }
    if (typeof r.id === 'string') ref.id = r.id
    if (typeof r.externalId === 'string') ref.externalId = r.externalId
    if (ref.id || ref.externalId) out.push(ref)
  }
  return out
}

/** 脏数据一律丢弃该批次，不让未知字段悄悄通过审计。 */
function normalizeBatch(raw: unknown): DataAuditBatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const b = raw as Partial<DataAuditBatch>
  if (typeof b.id !== 'string' || !b.id) return null
  if (b.direction !== 'import' && b.direction !== 'export') return null
  const fields = Array.isArray(b.fields)
    ? b.fields.filter((f): f is SensitiveField => SENSITIVE_FIELDS.includes(f as SensitiveField))
    : []
  const count = typeof b.count === 'number' && Number.isFinite(b.count)
    ? Math.max(0, Math.floor(b.count))
    : 0
  const batch: DataAuditBatch = {
    id: b.id,
    direction: b.direction,
    source: typeof b.source === 'string' && b.source ? b.source : 'unknown',
    fields,
    count,
    createdAt: typeof b.createdAt === 'string' ? b.createdAt : '',
    consentUpdatedAt: typeof b.consentUpdatedAt === 'string' ? b.consentUpdatedAt : null,
    status: b.status === 'revoked' ? 'revoked' : 'active',
    revokedAt: typeof b.revokedAt === 'string' ? b.revokedAt : null,
    records: normalizeRecords(b.records),
  }
  if (typeof b.note === 'string') batch.note = b.note
  return batch
}

function readBatches(): DataAuditBatch[] {
  const raw = storage.getKV<unknown>(IMPORT_AUDIT_KEY, null)
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? JSON.parse(raw) : []
  if (!Array.isArray(list)) return []
  return list.map(normalizeBatch).filter((b): b is DataAuditBatch => b !== null)
}

function writeBatches(batches: readonly DataAuditBatch[]): void {
  storage.setKV(IMPORT_AUDIT_KEY, batches.map((b) => ({ ...b })))
}

function newBatchId(now: string): string {
  return `batch_${Date.parse(now) || 0}_${Math.random().toString(36).slice(2, 8)}`
}

/** 读 KV 里的记录数组；兼容数组和 JSON 字符串两种存量形态。 */
function readRows(key: string): unknown[] {
  const raw = storage.getKV<unknown>(key, null)
  const rows = Array.isArray(raw) ? raw : typeof raw === 'string' ? JSON.parse(raw) : []
  return Array.isArray(rows) ? rows : []
}

function recordMatches(row: unknown, ids: Set<string>, externalIds: Set<string>): boolean {
  if (!row || typeof row !== 'object') return false
  const r = row as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id : null
  let externalId: string | null = typeof r.externalId === 'string' ? r.externalId : null
  if (!externalId && r.rawRef && typeof r.rawRef === 'object') {
    const rawRef = r.rawRef as Record<string, unknown>
    if (typeof rawRef.externalId === 'string') externalId = rawRef.externalId
  }
  return !!(id && ids.has(id)) || !!(externalId && externalIds.has(externalId))
}

/** 按 KV 键分组删除；只写发生变化的键，避免无谓的全库落盘。 */
function removeRecords(refs: readonly AuditRecordRef[]): { removed: number; failedKeys: string[] } {
  const byKey = new Map<string, { ids: Set<string>; externalIds: Set<string> }>()
  for (const ref of refs) {
    let bucket = byKey.get(ref.key)
    if (!bucket) {
      bucket = { ids: new Set(), externalIds: new Set() }
      byKey.set(ref.key, bucket)
    }
    if (ref.id) bucket.ids.add(ref.id)
    if (ref.externalId) bucket.externalIds.add(ref.externalId)
  }

  let removed = 0
  const failedKeys: string[] = []
  for (const [key, bucket] of byKey) {
    try {
      const rows = readRows(key)
      const next = rows.filter((row) => {
        const hit = recordMatches(row, bucket.ids, bucket.externalIds)
        if (hit) removed++
        return !hit
      })
      if (next.length !== rows.length) storage.setKV(key, next)
    } catch {
      failedKeys.push(key)
    }
  }
  return { removed, failedKeys }
}

/** 按日倒序返回审计批次；传 direction 可只看该方向。 */
export function listAuditBatches(direction?: AuditDirection): DataAuditBatch[] {
  // 建立 Vue 响应式依赖：导入面板写入批次会递增 storageVersion，
  // 审计面板的 computed 需要立刻看到新批次，而不是等页面刷新。
  void storageVersion.value
  const batches = readBatches()
  return (direction ? batches.filter((b) => b.direction === direction) : batches)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}

/**
 * 记录一次导入/导出。先过硬授权门禁，再落审计；未授权直接抛错，
 * 调用方不得在 catch 里吞掉后继续搬运数据。
 */
export function recordBatch(input: RecordBatchInput, now = new Date().toISOString()): DataAuditBatch {
  requireConsent(input.direction, input.fields)
  const consent = readConsent()
  const batch: DataAuditBatch = {
    id: newBatchId(now),
    direction: input.direction,
    source: input.source || 'unknown',
    fields: [...input.fields],
    count: typeof input.count === 'number' && Number.isFinite(input.count)
      ? Math.max(0, Math.floor(input.count))
      : 0,
    createdAt: now,
    consentUpdatedAt: consent.updatedAt,
    status: 'active',
    revokedAt: null,
    records: normalizeRecords(input.records),
  }
  if (input.note) batch.note = input.note
  const batches = readBatches()
  batches.unshift(batch)
  writeBatches(batches)
  return batch
}

export function recordImportBatch(
  input: Omit<RecordBatchInput, 'direction'>,
  now?: string,
): DataAuditBatch {
  return recordBatch({ ...input, direction: 'import' }, now)
}

export function recordExportBatch(
  input: Omit<RecordBatchInput, 'direction'>,
  now?: string,
): DataAuditBatch {
  return recordBatch({ ...input, direction: 'export' }, now)
}

/**
 * 整批撤销：只接受 import 批次，按 records 引用删除已导入的行，再标记 revoked。
 * export 批次不可撤销（文件已离设备），UI 不得给出虚假的"撤回"按钮。
 */
export function revokeImportBatch(id: string, now = new Date().toISOString()): RevokeResult | null {
  const batches = readBatches()
  const index = batches.findIndex(
    (b) => b.id === id && b.direction === 'import' && b.status === 'active',
  )
  if (index < 0) return null

  const batch = batches[index]
  const { removed, failedKeys } = removeRecords(batch.records)
  if (failedKeys.length) {
    return { batch, removed, failedKeys, revoked: false }
  }
  batches[index] = { ...batch, status: 'revoked', revokedAt: now }
  writeBatches(batches)
  return { batch: batches[index], removed, failedKeys: [], revoked: true }
}
