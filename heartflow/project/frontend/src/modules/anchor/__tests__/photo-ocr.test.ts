// C3：照片 OCR → 本地索引，复用默认关的本地引擎
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import { loadPhotoSearch, setPhotoSearchEnabled } from '../photo-search-index'

const { recognize } = vi.hoisted(() => ({ recognize: vi.fn() }))
vi.mock('../../knowledge/alchemy/ocr', () => ({ recognizeImage: recognize }))

import { recognizePhotoIntoIndex, recognizePhotosIntoIndex } from '../photo-ocr'

beforeEach(() => {
  clearAll()
  recognize.mockReset()
})

describe('photo-ocr', () => {
  it('引擎未开启时失败不写入索引（沿用引擎自身门控）', async () => {
    recognize.mockResolvedValue({ ok: false, text: '', error: 'OCR 未开启' })
    const r = await recognizePhotoIntoIndex({ key: 'a#0', dataUrl: 'data:image/png;base64,x' })
    expect(r.ok).toBe(false)
    expect(loadPhotoSearch().docs).toHaveLength(0)
  })

  it('识别成功把文本写入 C2 索引，原始照片不改动', async () => {
    setPhotoSearchEnabled(true)
    recognize.mockResolvedValue({ ok: true, text: '门票 青岛', confidence: 90 })
    const r = await recognizePhotoIntoIndex({ key: 'a#0', dataUrl: 'data:image/png;base64,x' })
    expect(r.ok).toBe(true)
    expect(loadPhotoSearch().docs[0].ocr).toBe('门票 青岛')
    expect(loadPhotoSearch().docs[0]).not.toHaveProperty('images')
  })

  it('批量识别跳过已有文本，失败逐张记录不中断', async () => {
    setPhotoSearchEnabled(true)
    recognize
      .mockResolvedValueOnce({ ok: true, text: '有字' })
      .mockResolvedValueOnce({ ok: false, error: '未识别到文字' })
    const r = await recognizePhotosIntoIndex([
      { key: 'a#0', dataUrl: 'a' },
      { key: 'a#1', dataUrl: 'b' },
    ])
    expect(r.total).toBe(2)
    expect(r.ok).toBe(1)
    expect(r.failed).toBe(1)
    expect(r.errors[0]).toContain('a#1')
    expect(loadPhotoSearch().docs.find(d => d.key === 'a#1')).toBeUndefined()
  })

  it('limit 限制单次识别张数，避免一次性加载过多资源', async () => {
    setPhotoSearchEnabled(true)
    recognize.mockResolvedValue({ ok: true, text: 'x' })
    const items = Array.from({ length: 5 }, (_, i) => ({ key: `a#${i}`, dataUrl: 'x' }))
    const r = await recognizePhotosIntoIndex(items, 2)
    expect(r.total).toBe(2)
    expect(recognize).toHaveBeenCalledTimes(2)
  })
})
