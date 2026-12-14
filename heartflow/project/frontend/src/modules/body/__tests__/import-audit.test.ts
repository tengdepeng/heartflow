// ============================================================
// body 域 · 导入/导出审计与整批撤销测试（#117）
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listAuditBatches,
  recordExportBatch,
  recordImportBatch,
  revokeImportBatch,
} from '../import-audit'
import {
  ConsentRequiredError,
  revokeAllConsent,
  setFieldConsent,
} from '../privacy-consent'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'

const METRICS_KEY = 'hf:body:metrics'
const CREATED_AT = '2026-03-15T02:00:00.000Z'

const ROWS = [
  { id: 'm1', externalId: 'csv-1', value: 70 },
  { id: 'm2', externalId: 'csv-2', value: 71 },
  { id: 'm3', externalId: 'manual-3', value: 72 },
]

beforeEach(() => {
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(CREATED_AT))
  storage.setKV(METRICS_KEY, ROWS.map((r) => ({ ...r })))
})
afterEach(() => { vi.useRealTimers() })

describe('导入/导出审计批次', () => {
  it('未授权时记录批次直接抛错，不写审计', () => {
    expect(() => recordImportBatch({
      source: 'csv',
      fields: ['weight'],
      count: 1,
    }, CREATED_AT)).toThrow(ConsentRequiredError)
    expect(listAuditBatches()).toHaveLength(0)
  })

  it('授权后记录来源、时间戳、批次 id 与字段，并按方向筛选', () => {
    setFieldConsent('import', 'weight', true, CREATED_AT)
    setFieldConsent('import', 'cgm', true, CREATED_AT)

    const batch = recordImportBatch({
      source: 'csv',
      fields: ['weight', 'cgm'],
      count: 2,
      records: [
        { key: METRICS_KEY, id: 'm1', externalId: 'csv-1' },
        { key: METRICS_KEY, id: 'm2', externalId: 'csv-2' },
      ],
      note: '体重与血糖模板',
    }, CREATED_AT)

    expect(batch.id).toMatch(/^batch_/)
    expect(batch.source).toBe('csv')
    expect(batch.createdAt).toBe(CREATED_AT)
    expect(batch.consentUpdatedAt).toBe(CREATED_AT)
    expect(batch.fields).toEqual(['weight', 'cgm'])
    expect(batch.count).toBe(2)
    expect(batch.status).toBe('active')
    expect(batch.note).toBe('体重与血糖模板')
    expect(listAuditBatches('import')).toHaveLength(1)
    expect(listAuditBatches('export')).toHaveLength(0)
  })

  it('整批撤销按记录 id 删除已导入行，并标记批次 revoked', () => {
    setFieldConsent('import', 'weight', true, CREATED_AT)
    const batch = recordImportBatch({
      source: 'csv',
      fields: ['weight'],
      count: 2,
      records: [
        { key: METRICS_KEY, id: 'm1' },
        { key: METRICS_KEY, id: 'm2' },
      ],
    }, CREATED_AT)

    const result = revokeImportBatch(batch.id)

    expect(result?.revoked).toBe(true)
    expect(result?.removed).toBe(2)
    const rows = storage.getKV<Array<{ id: string }>>(METRICS_KEY, [])
    expect(rows.map((r) => r.id)).toEqual(['m3'])
    expect(listAuditBatches()[0].status).toBe('revoked')
    expect(listAuditBatches()[0].revokedAt).toBe(CREATED_AT)
    expect(revokeImportBatch(batch.id)).toBeNull()
  })

  it('可用 externalId 定位记录，兼容 rawRef.externalId', () => {
    setFieldConsent('import', 'weight', true, CREATED_AT)
    storage.setKV(METRICS_KEY, [
      { id: 'x1', rawRef: { externalId: 'csv-2' } },
      { id: 'x2', rawRef: { externalId: 'keep' } },
    ])
    const batch = recordImportBatch({
      source: 'csv',
      fields: ['weight'],
      count: 1,
      records: [{ key: METRICS_KEY, externalId: 'csv-2' }],
    }, CREATED_AT)

    const result = revokeImportBatch(batch.id)

    expect(result?.removed).toBe(1)
    expect(storage.getKV<Array<{ id: string }>>(METRICS_KEY, []).map((r) => r.id)).toEqual(['x2'])
  })

  it('导出批次只留审计，不提供整批撤销（文件已离设备）', () => {
    setFieldConsent('export', 'weight', true, CREATED_AT)
    const batch = recordExportBatch({
      source: '本地文件',
      fields: ['weight'],
      count: 1,
    }, CREATED_AT)

    expect(listAuditBatches('export')).toHaveLength(1)
    expect(revokeImportBatch(batch.id)).toBeNull()
    expect(listAuditBatches('export')[0].status).toBe('active')
  })

  it('撤销授权后不能再发起新导入', () => {
    setFieldConsent('import', 'weight', true, CREATED_AT)
    revokeAllConsent('import', CREATED_AT)

    expect(() => recordImportBatch({
      source: 'csv',
      fields: ['weight'],
      count: 1,
    }, CREATED_AT)).toThrow(ConsentRequiredError)
  })
})
