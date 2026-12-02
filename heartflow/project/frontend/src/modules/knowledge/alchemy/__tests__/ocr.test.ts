import { beforeEach, describe, expect, it, vi } from 'vitest'

const kv = new Map<string, unknown>()
vi.mock('../../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => kv.set(k, v),
  },
}))

const recognize = vi.fn()
const terminate = vi.fn()
const createWorker = vi.fn(async () => ({ recognize, terminate }))

vi.mock('tesseract.js', () => ({ createWorker }))

import {
  getOcrLang,
  isOcrEnabled,
  recognizeImage,
  recognizeImages,
  setOcrEnabled,
  setOcrLang,
  terminateOcrWorker,
} from '../ocr'

beforeEach(async () => {
  // worker 是模块级单例，跨用例必须释放，否则前例的 worker 会污染后例
  await terminateOcrWorker()
  terminate.mockReset()
  kv.clear()
  recognize.mockReset()
  createWorker.mockReset()
  createWorker.mockImplementation(async () => ({ recognize, terminate }))
})

describe('alchemy/ocr 开关（默认关闭）', () => {
  it('默认 false，设置后 true，持久化到 KV', () => {
    expect(isOcrEnabled()).toBe(false)
    setOcrEnabled(true)
    expect(isOcrEnabled()).toBe(true)
    expect(kv.get('hf:alchemy:ocr-enabled')).toBe(true)
  })

  it('语言默认 chi_sim，可切 eng', () => {
    expect(getOcrLang()).toBe('chi_sim')
    setOcrLang('eng')
    expect(getOcrLang()).toBe('eng')
  })
})

describe('alchemy/ocr 识别', () => {
  it('未开启时不加载 worker，直接失败', async () => {
    const r = await recognizeImage('/tmp/a.png')
    expect(r.ok).toBe(false)
    expect(r.error).toContain('未开启')
    expect(createWorker).not.toHaveBeenCalled()
  })

  it('开启后识别成功，返回文本与置信度', async () => {
    setOcrEnabled(true)
    recognize.mockResolvedValueOnce({ data: { text: '  识别出的文字  ', confidence: 88.6 } })
    const r = await recognizeImage('/tmp/a.png')
    expect(r.ok).toBe(true)
    expect(r.text).toBe('识别出的文字')
    expect(r.confidence).toBe(89)
    expect(r.elapsedMs).toBeGreaterThanOrEqual(0)
  })

  it('识别空文本 fail-soft', async () => {
    setOcrEnabled(true)
    recognize.mockResolvedValueOnce({ data: { text: '   ', confidence: 0 } })
    const r = await recognizeImage('/tmp/empty.png')
    expect(r.ok).toBe(false)
    expect(r.error).toContain('未识别')
  })

  it('worker 抛错 fail-soft，不污染单例', async () => {
    setOcrEnabled(true)
    createWorker.mockRejectedValueOnce(new Error('wasm load failed'))
    const r = await recognizeImage('/tmp/a.png')
    expect(r.ok).toBe(false)
    expect(r.error).toContain('wasm load failed')
  })

  it('批量识别按序拼接，部分失败记录 errors', async () => {
    setOcrEnabled(true)
    // 第一条成功、第二条成功、第三条抛错
    recognize
      .mockResolvedValueOnce({ data: { text: '第一张', confidence: 90 } })
      .mockResolvedValueOnce({ data: { text: '第二张', confidence: 80 } })
      .mockRejectedValueOnce(new Error('bad image'))
    const r = await recognizeImages(['a.png', 'b.png', 'c.png'])
    expect(r.ok).toBe(true)
    expect(r.text).toContain('第一张')
    expect(r.text).toContain('第二张')
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]).toContain('第 3 张')
  })
})

describe('alchemy/ocr worker 生命周期', () => {
  it('terminate 后再次识别会重建 worker', async () => {
    setOcrEnabled(true)
    recognize.mockResolvedValue({ data: { text: '文字', confidence: 90 } })
    await recognizeImage('a.png')
    expect(createWorker).toHaveBeenCalledTimes(1)
    await terminateOcrWorker()
    expect(terminate).toHaveBeenCalledTimes(1)
    await recognizeImage('a.png')
    expect(createWorker).toHaveBeenCalledTimes(2)
  })
})
