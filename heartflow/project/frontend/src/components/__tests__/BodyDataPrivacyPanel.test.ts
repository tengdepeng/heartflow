// ============================================================
// 身体数据授权面板组件测试（#117）
// ============================================================

import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import BodyDataPrivacyPanel from '../BodyDataPrivacyPanel.vue'
import { clearAll } from '../../engine/storage/core'
import { storage } from '../../engine/storage'
import { readConsent, setFieldConsent } from '../../modules/body/privacy-consent'
import { recordImportBatch } from '../../modules/body/import-audit'

const NOW = '2026-03-15T02:00:00.000Z'
const METRICS_KEY = 'hf:body:metrics'

beforeEach(() => { clearAll() })

describe('BodyDataPrivacyPanel', () => {
  it('默认全部未授权，未产生审计记录', async () => {
    const w = mount(BodyDataPrivacyPanel)
    await nextTick()
    expect(w.find('[data-test="body-data-privacy"]').exists()).toBe(true)
    expect(w.get('[data-test="bdp-empty"]').text()).toContain('还没有导入或导出记录')
    const input = w.get('[data-test="consent-import-weight"]')
    expect((input.element as HTMLInputElement).checked).toBe(false)
  })

  it('勾选字段立即落授权，取消后立即失效', async () => {
    const w = mount(BodyDataPrivacyPanel)
    await nextTick()
    await w.get('[data-test="consent-import-weight"]').setValue(true)
    expect(readConsent().import.weight).toBe(true)
    expect(w.get('[data-test="bdp-message"]').text()).toContain('导入授权已开启')

    await w.get('[data-test="consent-import-weight"]').setValue(false)
    expect(readConsent().import.weight).toBe(false)
  })

  it('撤销全部授权需要二次确认', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    setFieldConsent('export', 'cgm', true, NOW)
    const w = mount(BodyDataPrivacyPanel)
    await nextTick()

    await w.get('[data-test="revoke-all"]').trigger('click')
    expect(readConsent().import.weight).toBe(true)
    await w.get('[data-test="revoke-all-confirm"]').trigger('click')
    expect(readConsent().import.weight).toBe(false)
    expect(readConsent().export.cgm).toBe(false)
  })

  it('显示审计批次，并可整批移除导入记录', async () => {
    setFieldConsent('import', 'weight', true, NOW)
    storage.setKV(METRICS_KEY, [
      { id: 'm1', value: 70 },
      { id: 'm2', value: 71 },
    ])
    recordImportBatch({
      source: 'csv',
      fields: ['weight'],
      count: 2,
      records: [
        { key: METRICS_KEY, id: 'm1' },
        { key: METRICS_KEY, id: 'm2' },
      ],
    }, NOW)

    const w = mount(BodyDataPrivacyPanel)
    await nextTick()
    expect(w.findAll('[data-test="audit-batch"]')).toHaveLength(1)
    expect(w.text()).toContain('csv')
    await w.get('[data-test="revoke-batch"]').trigger('click')

    expect(storage.getKV<unknown[]>(METRICS_KEY, [])).toHaveLength(0)
    expect(w.text()).toContain('已移除 2 条导入记录')
    expect(w.text()).toContain('已撤销')
  })

  it('外部导入写入批次后无需刷新页面即可看到（跨组件响应式）', async () => {
    const w = mount(BodyDataPrivacyPanel)
    await nextTick()
    expect(w.find('[data-test="bdp-empty"]').exists()).toBe(true)

    // 模拟导入面板在另一个组件里写 KV（审计落库同样过硬授权门禁）
    setFieldConsent('import', 'weight', true, NOW)
    recordImportBatch({
      source: 'apple-health',
      fields: ['weight'],
      count: 1,
      records: [{ key: METRICS_KEY, id: 'external-1' }],
    }, NOW)
    await nextTick()

    expect(w.find('[data-test="bdp-empty"]').exists()).toBe(false)
    expect(w.findAll('[data-test="audit-batch"]')).toHaveLength(1)
    expect(w.text()).toContain('apple-health')
  })
})
