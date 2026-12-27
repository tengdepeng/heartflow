import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  importImageBook, isImageFile, naturalPageCompare, pagesToBlocks, pagesToText,
  sortImageFiles, type ImageBookPage,
} from '../book-image-import'

const { ocrState, mockIsOcrEnabled, mockSetOcrEnabled, mockGetOcrLang, mockRecognizeImage, mockPutMediaBlob } = vi.hoisted(() => {
  const ocrState = { enabled: false }
  return {
    ocrState,
    mockIsOcrEnabled: vi.fn(() => ocrState.enabled),
    mockSetOcrEnabled: vi.fn((v: boolean) => { ocrState.enabled = v }),
    mockGetOcrLang: vi.fn(() => 'chi_sim'),
    mockRecognizeImage: vi.fn(async (f: File, _lang?: string): Promise<{ ok: boolean; text: string; confidence: number; error?: string }> => ({ ok: true, text: `文字-${f.name}`, confidence: 88 })),
    mockPutMediaBlob: vi.fn(async (f: File) => `idb:${f.name}`),
  }
})

vi.mock('../../knowledge/alchemy/ocr', () => ({
  isOcrEnabled: (...a: any[]) => (mockIsOcrEnabled as any)(...a),
  setOcrEnabled: (...a: any[]) => (mockSetOcrEnabled as any)(...a),
  getOcrLang: (...a: any[]) => (mockGetOcrLang as any)(...a),
  recognizeImage: (...a: any[]) => (mockRecognizeImage as any)(...a),
}))

vi.mock('../../settings/media-blob-store', () => ({
  putMediaBlob: (...a: any[]) => (mockPutMediaBlob as any)(...a),
}))

function img(name: string): File {
  return new File(['IMG'], name, { type: 'image/png' })
}

describe('图片书导入（多图书页 → 可编辑正文）', () => {
  beforeEach(() => {
    ocrState.enabled = false
    vi.clearAllMocks()
    mockRecognizeImage.mockImplementation(async (f: File) => ({ ok: true, text: `文字-${f.name}`, confidence: 88 }))
  })

  it('页码自然排序：1 / 2 / 10 不会变成 1 / 10 / 2', () => {
    expect(naturalPageCompare('第2页.png', '第10页.png')).toBeLessThan(0)
    const sorted = sortImageFiles([img('第10页.png'), img('第1页.png'), img('第2页.png')])
    expect(sorted.map(f => f.name)).toEqual(['第1页.png', '第2页.png', '第10页.png'])
  })

  it('非图片文件被识别并跳过', () => {
    expect(isImageFile(img('p1.webp'))).toBe(true)
    expect(isImageFile(new File(['x'], 'note.txt', { type: 'text/plain' }))).toBe(false)
  })

  it('OCR 开关默认关闭时：不识别、不偷偷改设置，只给明确提示', async () => {
    const r = await importImageBook([img('p1.png')], { title: '书' })
    expect(r.pages).toHaveLength(0)
    expect(mockRecognizeImage).not.toHaveBeenCalled()
    expect(mockSetOcrEnabled).not.toHaveBeenCalled()
    expect(r.errors.join()).toContain('未开启')
  })

  it('用户主动勾选后：逐页识别，原图与文字成对，纯文本镜像只含真实文字', async () => {
    const progress: number[] = []
    const r = await importImageBook([img('p1.png'), img('p2.png')], {
      title: '中国传统文学', enableOcr: true, onProgress: (done) => progress.push(done),
    })
    expect(mockSetOcrEnabled).toHaveBeenCalledWith(true)
    expect(r.okCount).toBe(2)
    expect(r.failedCount).toBe(0)
    expect(progress).toEqual([1, 2])
    expect(r.blocks).toHaveLength(4)
    expect(r.blocks[0].type).toBe('image')
    expect(r.blocks[1].type).toBe('paragraph')
    expect(r.text).toBe('文字-p1.png\n\n文字-p2.png')
    expect(r.text).not.toContain('第 1 页')
  })

  it('单页识别失败：保留原图与空文字块，不中断其余页、不编造文字', async () => {
    mockRecognizeImage.mockImplementation(async (f: File) => (
      f.name === 'p2.png'
        ? { ok: false, text: '', confidence: 0, error: '未识别到文字' }
        : { ok: true, text: '第一页正文', confidence: 90 }
    ))
    const r = await importImageBook([img('p1.png'), img('p2.png'), img('p3.png')], { enableOcr: true })
    expect(r.okCount).toBe(2)
    expect(r.failedCount).toBe(1)
    expect(r.errors.join()).toContain('第 2 页')
    const failedImage = r.blocks[2]
    const failedPara = r.blocks[3]
    expect(failedImage.type).toBe('image')
    expect(JSON.stringify(failedImage)).toContain('idb:p2.png')
    expect(failedPara.type).toBe('paragraph')
    expect(failedPara.type === 'paragraph' && failedPara.text).toBe('')
    expect(r.text).not.toContain('未识别')
  })

  it('原图保存失败也不丢识别文字', async () => {
    mockPutMediaBlob.mockImplementation(async () => { throw new Error('IDB 不可用') })
    const r = await importImageBook([img('p1.png')], { enableOcr: true })
    expect(r.okCount).toBe(1)
    expect(r.text).toBe('文字-p1.png')
    expect(r.errors.join()).toContain('原图保存失败')
  })

  it('本次识别类型透传到识别器', async () => {
    await importImageBook([img('p.png')], { enableOcr: true, lang: 'chi_tra_vert' })
    expect(mockRecognizeImage.mock.calls[0][1]).toBe('chi_tra_vert')
  })

  it('低置信度页保留文字并提示校对，不计入失败', async () => {
    mockRecognizeImage.mockImplementation(async () => ({ ok: true, text: '疑似的字', confidence: 42 }))
    const r = await importImageBook([img('p.png')], { enableOcr: true })
    expect(r.okCount).toBe(1)
    expect(r.failedCount).toBe(0)
    expect(r.lowConfidenceCount).toBe(1)
    expect(r.text).toBe('疑似的字')
    expect(JSON.stringify(r.blocks[0])).toContain('置信度偏低')
  })

  it('纯函数不修改入参', () => {
    const pages: ImageBookPage[] = [{
      index: 0, fileName: 'p1.png', imageRef: 'idb:p1', text: '原文', ok: true, confidence: 90,
    }]
    const snapshot = JSON.stringify(pages)
    pagesToBlocks(pages)
    pagesToText(pages)
    expect(JSON.stringify(pages)).toBe(snapshot)
  })
})
