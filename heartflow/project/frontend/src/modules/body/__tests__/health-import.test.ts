// ============================================================
// body 域 · CSV 健康数据导入测试（#118）
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HEALTH_IMPORT_TEMPLATES,
  autoMap,
  detectDelimiter,
  fieldsForTemplate,
  importHealthCsv,
  parseCsv,
  previewHealthCsv,
} from '../health-import'
import { setFieldConsent } from '../privacy-consent'
import { revokeImportBatch } from '../import-audit'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import { BODY_STORAGE_KEYS } from '../types'
import type { BodyMetric } from '../types'

const NOW = '2026-03-15T02:00:00.000Z'

beforeEach(() => {
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
})
afterEach(() => { vi.useRealTimers() })

function grant(template: keyof typeof HEALTH_IMPORT_TEMPLATES): void {
  for (const field of fieldsForTemplate(template)) {
    setFieldConsent('import', field, true, NOW)
  }
}

function metrics(): BodyMetric[] {
  return storage.getKV<BodyMetric[]>(BODY_STORAGE_KEYS.metrics, [])
}

describe('CSV 解析与列映射', () => {
  it('支持 BOM、CRLF、引号逗号与字段内换行', () => {
    const csv = '\uFEFFdate,weight,note\r\n2026-03-15,70.2,"晨起, 空腹"\r\n2026-03-16,70.0,"两\n行备注"\r\n'
    const table = parseCsv(csv)
    expect(table.headers).toEqual(['date', 'weight', 'note'])
    expect(table.rows).toHaveLength(2)
    expect(table.rows[0][2]).toBe('晨起, 空腹')
    expect(table.rows[1][2]).toContain('两\n行备注')
  })

  it('按首行估算逗号 / 分号 / 制表符', () => {
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',')
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t')
  })

  it('三个模板都能自动识别常见表头', () => {
    expect(autoMap(['日期', '体重(kg)', '体脂率'], 'weight')).toMatchObject({
      measuredAt: '日期',
      primary: '体重(kg)',
      secondary: '体脂率',
    })
    expect(autoMap(['date', 'systolic', 'diastolic', 'pulse'], 'bloodPressure')).toMatchObject({
      measuredAt: 'date',
      primary: 'systolic',
      secondary: 'diastolic',
      note: 'pulse',
    })
    expect(autoMap(['time', 'glucose', 'unit'], 'cgm')).toMatchObject({
      measuredAt: 'time',
      primary: 'glucose',
      unit: 'unit',
    })
  })
})

describe('CSV 预览', () => {
  const csv = 'date,weight,bodyFat,id\n2026-03-15,70.2,22.1,w1\n2026-03-16,not-a-number,22.0,w2\n'

  it('解析有效行并逐行报告错误，不写存储', () => {
    const preview = previewHealthCsv(csv, { template: 'weight', source: 'csv' })
    expect(preview.rows).toHaveLength(1)
    expect(preview.rows[0]).toMatchObject({ externalId: 'w1', primary: 70.2, localDate: '2026-03-15' })
    expect(preview.rows[0].secondary).toBe(22.1)
    expect(preview.issues).toEqual([{ row: 3, message: '体重 不是有效数字' }])
    expect(metrics()).toHaveLength(0)
  })

  it('缺少必填列映射时给出明确提示', () => {
    const preview = previewHealthCsv('foo,bar\n1,2\n', { template: 'weight' })
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('测量时间')
    expect(preview.issues[0].message).toContain('体重')
  })
})

describe('导入落地、去重与审计', () => {
  const csv = 'date,weight,bodyFat,id\n2026-03-15,70.2,22.1,w1\n2026-03-16,70.0,22.0,w2\n'

  it('未授权时导入直接抛错，不写任何数据', () => {
    expect(() => importHealthCsv(csv, { template: 'weight', source: 'csv' })).toThrow()
    expect(metrics()).toHaveLength(0)
  })

  it('授权后写入指标、保留 rawRef，并留下审计批次', () => {
    grant('weight')
    const result = importHealthCsv(csv, { template: 'weight', source: 'csv' })

    expect(result.imported).toHaveLength(2)
    expect(result.duplicates).toHaveLength(0)
    expect(metrics()).toHaveLength(2)
    expect(metrics()[0]).toMatchObject({
      type: 'weight',
      value: 70.2,
      unit: 'kg',
      date: '2026-03-15',
      externalId: 'w1',
      note: '体脂 22.1%',
    })
    expect(metrics()[0].rawRef).toEqual({
      source: 'csv', externalId: 'w1', row: 2, template: 'weight',
    })
    expect(result.batch.source).toBe('csv')
    expect(result.batch.count).toBe(2)
    expect(result.batch.records).toHaveLength(2)

    const second = importHealthCsv(csv, { template: 'weight', source: 'csv' })
    expect(second.imported).toHaveLength(0)
    expect(second.duplicates).toEqual(['w1', 'w2'])
    expect(metrics()).toHaveLength(2)
  })

  it('同一 externalId 换来源视为新记录（去重键含 source）', () => {
    grant('weight')
    importHealthCsv(csv, { template: 'weight', source: 'csv' })
    const result = importHealthCsv(csv, { template: 'weight', source: 'other-import' })
    expect(result.imported).toHaveLength(2)
    expect(metrics()).toHaveLength(4)
  })

  it('血压与 CGM 模板保留各自单位与细节', () => {
    grant('bloodPressure')
    grant('cgm')
    const bp = importHealthCsv(
      'date,systolic,diastolic,pulse\n2026-03-15,120,80,72\n',
      { template: 'bloodPressure', source: 'bp-csv' },
    )
    const cgm = importHealthCsv(
      'time,glucose,unit\n2026-03-15T08:00:00Z,5.6,mmol/L\n',
      { template: 'cgm', source: 'cgm-csv' },
    )
    expect(bp.imported[0]).toMatchObject({ unit: 'mmHg', value: 120, note: '舒张压 80 mmHg · 72' })
    expect(cgm.imported[0]).toMatchObject({ unit: 'mmol/L', value: 5.6 })
  })

  it('审计批次可整批撤销，把导入行从指标里移除', () => {
    grant('weight')
    const result = importHealthCsv(csv, { template: 'weight', source: 'csv' })
    const revoke = revokeImportBatch(result.batch.id)
    expect(revoke?.removed).toBe(2)
    expect(metrics()).toHaveLength(0)
  })
})
