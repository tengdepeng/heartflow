// ============================================================
// CSV 导入面板组件测试（#118）
// ============================================================

import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import HealthImportPanel from '../HealthImportPanel.vue'
import { clearAll } from '../../engine/storage/core'
import { storage } from '../../engine/storage'
import { setFieldConsent } from '../../modules/body/privacy-consent'
import { BODY_STORAGE_KEYS } from '../../modules/body/types'

const NOW = '2026-03-15T02:00:00.000Z'
const CSV = '日期,体重(kg),编号\n2026-03-15,70.1,w1\n'

beforeEach(() => { clearAll() })

describe('HealthImportPanel', () => {
  it('无授权时锁定导入按钮', async () => {
    const w = mount(HealthImportPanel)
    await nextTick()
    expect(w.find('[data-test="import-lock"]').exists()).toBe(true)
    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeDefined()
  })

  it('外部勾选授权后按钮自动解锁，不需要刷新页面', async () => {
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-text"]').setValue(CSV)
    await nextTick()
    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeDefined()

    setFieldConsent('import', 'weight', true, NOW)
    await nextTick()

    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeUndefined()
    expect(w.find('[data-test="import-lock"]').exists()).toBe(false)
  })

  it('授权后自动映射列、预览并导入，指标落本地', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-text"]').setValue(CSV)
    await nextTick()

    expect((w.get('[data-test="map-primary"]').element as HTMLSelectElement).value).toBe('体重(kg)')
    expect(w.get('[data-test="import-preview"]').text()).toContain('1 行有效记录')
    const btn = w.get('[data-test="import-submit"]')
    expect(btn.attributes('disabled')).toBeUndefined()

    await btn.trigger('click')

    const rows = storage.getKV<Array<{ id: string; value: number; externalId: string }>>(
      BODY_STORAGE_KEYS.metrics,
      [],
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ value: 70.1, externalId: 'w1' })
    expect(w.get('[data-test="import-result"]').text()).toContain('已导入 1 条')
  })

  it('切换模板后按新模板重新自动映射', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    setFieldConsent('import', 'bloodPressure', true, NOW)
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-text"]').setValue('date,systolic,diastolic\n2026-03-15,120,80\n')
    await nextTick()
    expect((w.get('[data-test="map-primary"]').element as HTMLSelectElement).value).toBe('')

    await w.get('[data-test="import-template"]').setValue('bloodPressure')
    await nextTick()
    expect((w.get('[data-test="map-primary"]').element as HTMLSelectElement).value).toBe('systolic')
    expect((w.get('[data-test="map-secondary"]').element as HTMLSelectElement).value).toBe('diastolic')
  })
})

describe('HealthImportPanel 多格式（#119 / #120）', () => {
  const APPLE = '<Record type="HKQuantityTypeIdentifierBodyMass" sourceName="秤" unit="kg" value="70.5" startDate="2026-03-15 08:00:00 +0800" UUID="aw1"/>'
  const CONNECT = JSON.stringify({ records: [
    { recordType: 'BloodPressureRecord', time: '2026-03-15T09:00:00+08:00', systolic: { inMillimetersOfMercury: 120 }, diastolic: { inMillimetersOfMercury: 80 }, metadata: { id: 'cbp1' } },
  ] })

  it('切到 Apple Health 后隐藏 CSV 列映射，按文件实际类型提示授权', async () => {
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-format"]').setValue('apple-health')
    await w.get('[data-test="import-text"]').setValue(APPLE)
    await nextTick()

    expect(w.find('[data-test="import-mapping"]').exists()).toBe(false)
    expect(w.get('[data-test="import-preview"]').text()).toContain('1 行有效记录')
    expect(w.get('[data-test="import-lock"]').text()).toContain('体重 / 体成分')
    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeDefined()
  })

  it('Apple Health 授权后导入，指标带 apple-health 来源', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-format"]').setValue('apple-health')
    await w.get('[data-test="import-text"]').setValue(APPLE)
    await nextTick()

    const btn = w.get('[data-test="import-submit"]')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')

    const rows = storage.getKV<Array<{ value: number; rawRef?: { source: string } }>>(BODY_STORAGE_KEYS.metrics, [])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ value: 70.5, rawRef: { source: 'manual-apple-health' } })
    expect(w.get('[data-test="import-result"]').text()).toContain('已导入 1 条')
  })

  it('Health Connect 多字段文件时只授权其中一项仍锁定', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    const w = mount(HealthImportPanel)
    await nextTick()
    await w.get('[data-test="import-format"]').setValue('health-connect')
    await w.get('[data-test="import-text"]').setValue(CONNECT)
    await nextTick()

    expect(w.get('[data-test="import-lock"]').text()).toContain('血压')
    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeDefined()

    setFieldConsent('import', 'bloodPressure', true, NOW)
    await nextTick()
    expect(w.get('[data-test="import-submit"]').attributes('disabled')).toBeUndefined()
    await w.get('[data-test="import-submit"]').trigger('click')

    const rows = storage.getKV<Array<{ value: number; rawRef?: { source: string } }>>(BODY_STORAGE_KEYS.metrics, [])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ value: 120, rawRef: { source: 'manual-health-connect' } })
  })
})
