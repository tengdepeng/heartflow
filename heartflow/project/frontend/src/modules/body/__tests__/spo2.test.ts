// ============================================================
// P1-3 · 血氧 SpO2 指标与导入映射（本地记录与对照，无诊断建议）
// ============================================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import { BODY_METRIC_META, BODY_STORAGE_KEYS } from '../types'
import type { BodyMetric } from '../types'
import {
  HEALTH_IMPORT_TEMPLATES,
  autoMap,
  fieldsForTemplate,
  importHealthCsv,
  previewHealthCsv,
  previewAppleHealthXml,
  previewHealthConnectJson,
} from '../health-import'
import { setFieldConsent } from '../privacy-consent'
import { useHealthDashboard } from '../health-dashboard'

const NOW = '2026-03-15T04:00:00.000Z'

beforeEach(() => {
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
})
afterEach(() => { vi.useRealTimers() })

describe('血氧指标元数据与目标区间', () => {
  it('BODY_METRIC_META 覆盖 spo2 且旧指标不变', () => {
    expect(BODY_METRIC_META.spo2).toEqual({ label: '血氧', icon: '🩸', unit: '%', target: 97 })
    expect(BODY_METRIC_META.heart_rate.label).toBe('心率')
    expect(BODY_METRIC_META.sleep.unit).toBe('小时')
  })

  it('仪表盘输出血氧趋势与目标区间 95–100', () => {
    const metrics: BodyMetric[] = [
      { id: 'm1', type: 'spo2', value: 98, unit: '%', timestamp: '2026-03-14 08:00', date: '2026-03-14' },
      { id: 'm2', type: 'spo2', value: 96, unit: '%', timestamp: '2026-03-15 08:00', date: '2026-03-15' },
    ]
    const dash = useHealthDashboard().computeDashboard(metrics, [])
    const trend = dash.trends.find(t => t.type === 'spo2')
    expect(trend).toBeDefined()
    expect(trend!.label).toBe('血氧')
    expect(trend!.unit).toBe('%')
    expect(trend!.targetRange).toEqual([95, 100])
    expect(trend!.inRange).toBe(true)
    expect(trend!.currentValue).toBe(96)
  })
})

describe('血氧导入映射', () => {
  it('CSV 别名「血氧 / 氧饱和度 / SpO2」自动识别并落为 spo2 指标', () => {
    for (const f of fieldsForTemplate('spo2')) setFieldConsent('import', f, true, NOW)
    const csv = '测量时间,血氧,备注\n2026-03-15 08:00,98,晨起\n2026-03-15 12:00,97,午后'
    const pv = previewHealthCsv(csv, { template: 'spo2' })
    expect(pv.mapping.primary).toBe('血氧')
    const r = importHealthCsv(csv, { template: 'spo2', source: 'manual-csv' })
    expect(r.imported).toHaveLength(2)
    expect(r.imported[0].type).toBe('spo2')
    expect(r.imported[0].unit).toBe('%')
    expect(r.imported[0].value).toBe(98)
    const saved = storage.getKV<BodyMetric[]>(BODY_STORAGE_KEYS.metrics, [])
    expect(saved.some(m => m.type === 'spo2' && m.value === 97)).toBe(true)
  })

  it('列头别名 SpO2 / 氧饱和度经 autoMap 命中', () => {
    expect(autoMap(['日期', 'SpO2'], 'spo2').primary).toBe('SpO2')
    expect(autoMap(['日期', '氧饱和度'], 'spo2').primary).toBe('氧饱和度')
    expect(HEALTH_IMPORT_TEMPLATES.spo2.metricType).toBe('spo2')
  })

  it('Apple Health 血氧小数比例与 Health Connect 血氧均换算为百分数', () => {
    for (const f of fieldsForTemplate('spo2')) setFieldConsent('import', f, true, NOW)
    const xml = '<Records><Record type="HKQuantityTypeIdentifierOxygenSaturation" unit="%" value="0.98" startDate="2026-03-15 08:00:00 +0800" sourceName="手表" UUID="s1"/></Records>'
    const ap = previewAppleHealthXml(xml)
    expect(ap.rows).toHaveLength(1)
    expect(ap.rows[0].template).toBe('spo2')
    expect(ap.rows[0].primary).toBe(98)

    const hc = previewHealthConnectJson(JSON.stringify({ recordType: 'OxygenSaturationRecord', percentage: 0.97, time: '2026-03-15T08:00:00+08:00', id: 'hc1' }))
    expect(hc.rows).toHaveLength(1)
    expect(hc.rows[0].template).toBe('spo2')
    expect(hc.rows[0].primary).toBe(97)
  })
})
