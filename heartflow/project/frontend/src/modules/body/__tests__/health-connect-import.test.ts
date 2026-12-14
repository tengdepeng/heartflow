// ============================================================
// body 域 · Health Connect JSON 导入测试（#120）
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  importHealthConnectJson,
  previewHealthConnectJson,
} from '../health-import'
import { setFieldConsent } from '../privacy-consent'
import { revokeImportBatch } from '../import-audit'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import { BODY_STORAGE_KEYS } from '../types'
import type { BodyMetric } from '../types'

const NOW = '2026-03-15T02:00:00.000Z'
const SOURCE = 'health-connect'

const OFFICIAL = JSON.stringify({
  records: [
    {
      recordType: 'WeightRecord',
      time: '2026-03-15T08:00:00+08:00',
      weight: { inKilograms: 70.4 },
      metadata: { id: 'hc-w1' },
    },
    {
      recordType: 'BloodPressureRecord',
      time: '2026-03-15T09:00:00+08:00',
      systolic: { inMillimetersOfMercury: 118 },
      diastolic: { inMillimetersOfMercury: 78 },
      metadata: { id: 'hc-bp1' },
    },
    {
      recordType: 'BloodGlucoseRecord',
      time: '2026-03-15T07:30:00+08:00',
      level: { inMillimolesPerLiter: 5.4 },
      metadata: { id: 'hc-g1' },
    },
  ],
})

const FLAT = JSON.stringify([
  { type: 'Weight', Time: '2026-03-16T08:00:00+08:00', weightKg: 70.1, id: 'flat-w1' },
  { type: 'BloodPressure', Time: '2026-03-16T09:00:00+08:00', systolic: 122, diastolic: 82, id: 'flat-bp1' },
])

const METRICS = JSON.stringify({
  metrics: [
    {
      name: 'body_mass',
      units: 'kg',
      data: [{ qty: 71.0, date: '2026-03-17 08:00:00 +0800', source: 'Scale' }],
    },
    {
      name: 'blood_pressure',
      units: 'mmHg',
      data: [{ date: '2026-03-17 09:00:00 +0800', systolic: 124, diastolic: 84, source: 'BP' }],
    },
  ],
})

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

describe('Health Connect JSON 预览', () => {
  it('识别官方 WeightRecord / BloodPressureRecord / BloodGlucoseRecord', () => {
    const preview = previewHealthConnectJson(OFFICIAL, { source: SOURCE })
    expect(preview.issues).toHaveLength(0)
    expect(preview.rows).toHaveLength(3)
    expect(preview.rows.map((r) => r.template)).toEqual(['weight', 'bloodPressure', 'cgm'])
    expect(preview.rows[0]).toMatchObject({ externalId: 'hc-w1', primary: 70.4, unit: 'kg', localDate: '2026-03-15' })
    expect(preview.rows[1]).toMatchObject({ externalId: 'hc-bp1', primary: 118, secondary: 78 })
    expect(preview.rows[2]).toMatchObject({ externalId: 'hc-g1', primary: 5.4, unit: 'mmol/L' })
  })

  it('兼容扁平字段与第三方 metrics 数组', () => {
    const flat = previewHealthConnectJson(FLAT, { source: SOURCE })
    expect(flat.rows).toHaveLength(2)
    expect(flat.rows[0]).toMatchObject({ externalId: 'flat-w1', primary: 70.1 })

    const m = previewHealthConnectJson(METRICS, { source: SOURCE })
    expect(m.rows).toHaveLength(2)
    expect(m.rows[0]).toMatchObject({ primary: 71, unit: 'kg' })
    expect(m.rows[1]).toMatchObject({ primary: 124, secondary: 84 })
  })

  it('血压缺一项时逐行报错，不臆造', () => {
    const json = JSON.stringify([{ type: 'BloodPressure', Time: '2026-03-15T09:00:00+08:00', systolic: 120 }])
    const preview = previewHealthConnectJson(json)
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('不完整')
  })

  it('非法 JSON 给出明确提示', () => {
    const preview = previewHealthConnectJson('not-json')
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('JSON')
  })

  it('空数组给出明确提示', () => {
    const preview = previewHealthConnectJson('[]')
    expect(preview.rows).toHaveLength(0)
    expect(preview.issues[0].message).toContain('未识别到可导入')
  })
})

describe('Health Connect JSON 导入落地', () => {
  it('未授权时抛错，不写数据', () => {
    expect(() => importHealthConnectJson(OFFICIAL, { source: SOURCE })).toThrow()
    expect(metrics()).toHaveLength(0)
  })

  it('授权后写入 3 条指标，保留 rawRef 与审计', () => {
    grantAll()
    const result = importHealthConnectJson(OFFICIAL, { source: SOURCE })

    expect(result.format).toBe('health-connect')
    expect(result.imported).toHaveLength(3)
    expect(metrics()).toHaveLength(3)
    expect(metrics()[0]).toMatchObject({ type: 'weight', externalId: 'hc-w1', value: 70.4 })
    expect(metrics()[0].rawRef).toEqual({
      source: SOURCE, externalId: 'hc-w1', row: 1, template: 'weight',
    })
    expect(metrics()[1]).toMatchObject({ type: 'custom', value: 118, note: '舒张压 78 mmHg' })
    expect(result.batch.source).toBe(SOURCE)

    const second = importHealthConnectJson(OFFICIAL, { source: SOURCE })
    expect(second.imported).toHaveLength(0)
    expect(second.duplicates.sort()).toEqual(['hc-bp1', 'hc-g1', 'hc-w1'])
    expect(metrics()).toHaveLength(3)
  })

  it('审计批次可整批撤销', () => {
    grantAll()
    const result = importHealthConnectJson(OFFICIAL, { source: SOURCE })
    expect(revokeImportBatch(result.batch.id)?.removed).toBe(3)
    expect(metrics()).toHaveLength(0)
  })
})
