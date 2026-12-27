// ============================================================
// 文档扫描面板 UI 测试（扫描全能王 · P0-2）
// 默认关 / 无文档保原图提示 / 校正→增强→OCR→照片索引闭环
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'
import { loadDocumentScan } from '../../modules/anchor/document-scan-store'
import { loadPhotoSearch, setPhotoSearchEnabled } from '../../modules/anchor/photo-search-index'
import DocumentScanPanel from '../DocumentScanPanel.vue'

const { scanMock, enhanceMock, recognizeMock } = vi.hoisted(() => ({
  scanMock: vi.fn(),
  enhanceMock: vi.fn(),
  recognizeMock: vi.fn(),
}))
vi.mock('../../modules/anchor/document-scan', () => ({ scanDocumentDataUrl: scanMock }))
vi.mock('../../modules/anchor/photo-enhance-canvas', () => ({ enhanceDataUrl: enhanceMock }))
vi.mock('../../modules/knowledge/alchemy/ocr', () => ({ recognizeImage: recognizeMock }))

const entries = [
  { date: '2026-12-27', images: ['data:image/jpeg;base64,AAAA'], captions: [''], tags: [[]] },
] as any

beforeEach(() => {
  clearAll()
  scanMock.mockReset()
  enhanceMock.mockReset()
  recognizeMock.mockReset()
})

describe('DocumentScanPanel', () => {
  it('默认关；开启后无文档边缘时保留原图并提示，不产生副本', async () => {
    const w = mount(DocumentScanPanel, { props: { entries } })
    expect(w.find('[data-test="scan-toggle"]').exists()).toBe(true)
    expect((w.find('[data-test="scan-toggle"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('[data-test="scan-hint"]').text()).toContain('默认关闭')

    await w.find('[data-test="scan-toggle"]').setValue(true)
    expect(loadDocumentScan().enabled).toBe(true)
    await w.find('[data-test="scan-source-0"]').trigger('click')

    scanMock.mockResolvedValue({ ok: false, keptOriginal: true, quad: null, dataUrl: 'data:image/jpeg;base64,AAAA', reason: '未检测到清晰的文档边缘，已保留原图' })
    await w.find('[data-test="scan-detect"]').trigger('click')
    await vi.waitFor(() => expect(w.find('[data-test="scan-message"]').text()).toContain('保留原图'))
    expect(loadDocumentScan().copies).toHaveLength(0)
  })

  it('校正成功 → 增强 → 归档副本 → OCR 写入既有照片检索索引', async () => {
    setPhotoSearchEnabled(true)
    recognizeMock.mockResolvedValue({ ok: true, text: '会议纪要', confidence: 88 })
    const quad = [
      { x: 10, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 70 }, { x: 10, y: 70 },
    ]
    scanMock.mockResolvedValue({ ok: true, keptOriginal: false, quad, dataUrl: 'data:image/jpeg;base64,RECT', width: 80, height: 60 })
    enhanceMock.mockResolvedValue('data:image/jpeg;base64,ENH')

    const w = mount(DocumentScanPanel, { props: { entries } })
    await w.find('[data-test="scan-toggle"]').setValue(true)
    await w.find('[data-test="scan-source-0"]').trigger('click')
    await w.find('[data-test="scan-archive"]').trigger('click')
    await vi.waitFor(() => expect(w.find('[data-test="scan-message"]').text()).toContain('已归档校正副本'))

    const saved = loadDocumentScan()
    expect(saved.copies).toHaveLength(1)
    expect(saved.copies[0].sourceKey).toBe('2026-12-27#0')
    expect(saved.copies[0].dataUrl).toBe('data:image/jpeg;base64,ENH')
    expect(saved.copies[0].quad).toEqual(quad)
    expect(loadPhotoSearch().docs.find(d => d.key === '2026-12-27#0')?.ocr).toBe('会议纪要')
    expect(enhanceMock).toHaveBeenCalledTimes(1)
  })
})
