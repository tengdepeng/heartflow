// ============================================================
// body 域 · Apple Health XML 导入测试（#119）
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  importAppleHealthXml,
  previewAppleHealthXml,
} from '../health-import'
import { setFieldConsent } from '../privacy-consent'
import { revokeImportBatch } from '../import-audit'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import { BODY_STORAGE_KEYS } from '../types'
import type { BodyMetric } from '../types'

const NOW = '2026-03-15T02:00:00.000Z'
const SOURCE = 'apple-health'

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="zh_CN">
 <ExportDate value="2026-03-15 10:00:00 +0800"/>
 <Me HKCharacteristicTypeIdentifierDateOfBirth="1990-01-01"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="体重秤" unit="kg" value="70.2" startDate="2026-03-15 08:00:00 +0800" endDate="2026-03-15 08:00:00 +0800" UUID="W-1"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="体重秤" unit="lb" value="154" startDate="2026-03-16 08:00:00 +0800" endDate="2026-03-16 08:00:00 +0800" UUID="W-2"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="血压计" unit="mmHg" value="120" startDate="2026-03-15 09:00:00 +0800" endDate="2026-03-15 09:00:00 +0800" UUID="BP-S"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" sourceName="血压计" unit="mmHg" value="80" startDate="2026-03-15 09:00:00 +0800" endDate="2026-03-15 09:00:00 +0800" UUID="BP-D"/>
 <Record type="HKQuantityTypeIdentifierBloodGlucose" sourceName="血糖仪" unit="mg/dL" value="90" startDate="2026-03-15 07:30:00 +0800" endDate="2026-03-15 07:30:00 +0800" UUID="G-1"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" value="HKCategoryValueSleepAnalysisAsleep" startDate="2026-03-14 23:00:00 +0800" endDate="2026-03-15 07:00:00 +0800" UUID="S-1"/>
</HealthData>`

beforeEach(() => {
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
})
afterEach(() => { vi.useRealTimers() })

function grantAll(): void {
  for (const field of ['weight', 'bloodPressure', 'cgm'] as const) {
    setFieldConsent('import', field, true, NOW)
  }
}

function metrics(): BodyMetric[] {
  return storage.getKV<BodyMetric[]>(BODY_STORAGE_KEYS.metrics, [])
}

describe('Apple Health XML 预览', () => {
  it('识别体重 / 血压 / 血糖，忽略睡眠等无关类型', () => {
    const preview = previewAppleHealthXml(XML, { source: SOURCE })
    expect(preview.issues).toHaveLength(0)
    expect(preview.rows).toHaveLength(4)
    expect(preview.rows.map((r) => r.template)).toEqual(['weight', 'weight', 'bloodPressure', 'cgm'])
    expect(preview.rows[0]).toMatchObject({ externalId: 'W-1', primary: 70.2, unit: 'kg', localDate: '2026-03-15' })
    expect(preview.rows[2]).toMatchObject({ externalId: 'BP-S', primary: 120, secondary: 80, unit: 'mmHg' })
    expect(preview.rows[3].primary).toBe(5)
  })

  it('磅转 kg，mg/dL 血糖转 mmol/L 并保留原始值', () => {
    const preview = previewAppleHealthXml(XML, { source: SOURCE })
    expect(preview.rows[1].primary).toBeCloseTo(69.853)
    expect(preview.rows[1].unit).toBe('kg')
    expect(preview.rows[1].note).toContain('154 lb')
    expect(preview.rows[3].primary).toBe(5)
    expect(preview.rows[3].unit).toBe('mmol/L')
    expect(preview.rows[3].note).toContain('90 mg/dL')
  })

  it('收缩压缺同刻舒张压时逐行报错，不臆造', () => {
    const xml = '<Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="血压计" unit="mmHg" value="130" startDate="2026-03-15 09:00:00 +0800" UUID="S-only"/>'
    const preview = previewAppleHealthXml(xml)
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('缺少同刻舒张压')
  })

  it('空文件给出明确提示', () => {
    const preview = previewAppleHealthXml('<HealthData></HealthData>')
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('未识别到可导入')
  })
})

describe('Apple Health XML 导入落地', () => {
  it('未授权时抛错，不写数据', () => {
    expect(() => importAppleHealthXml(XML, { source: SOURCE })).toThrow()
    expect(metrics()).toHaveLength(0)
  })

  it('只授权部分字段时按实际行门禁，缺一即全批拒绝', () => {
    setFieldConsent('import', 'weight', true, NOW)
    expect(() => importAppleHealthXml(XML, { source: SOURCE })).toThrow()
    expect(metrics()).toHaveLength(0)
  })

  it('授权后写入 4 条指标，保留 rawRef 与审计', () => {
    grantAll()
    const result = importAppleHealthXml(XML, { source: SOURCE })

    expect(result.format).toBe('apple-health')
    expect(result.imported).toHaveLength(4)
    expect(metrics()).toHaveLength(4)
    expect(metrics()[0]).toMatchObject({ type: 'weight', externalId: 'W-1', value: 70.2 })
    expect(metrics()[0].rawRef).toEqual({
      source: SOURCE, externalId: 'W-1', row: 1, template: 'weight',
    })
    expect(metrics()[2]).toMatchObject({ type: 'custom', value: 120, note: '舒张压 80 mmHg' })
    expect(result.batch.source).toBe(SOURCE)
    expect(result.batch.fields.sort()).toEqual(['bloodPressure', 'cgm', 'weight'])

    const second = importAppleHealthXml(XML, { source: SOURCE })
    expect(second.imported).toHaveLength(0)
    expect(second.duplicates.sort()).toEqual(['BP-S', 'G-1', 'W-1', 'W-2'])
    expect(metrics()).toHaveLength(4)
  })

  it('审计批次可整批撤销', () => {
    grantAll()
    const result = importAppleHealthXml(XML, { source: SOURCE })
    expect(revokeImportBatch(result.batch.id)?.removed).toBe(4)
    expect(metrics()).toHaveLength(0)
  })
})
