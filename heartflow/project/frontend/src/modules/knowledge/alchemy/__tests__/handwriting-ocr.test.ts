import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OcrResultItem } from '@paddleocr/paddleocr-js'

const { state, create } = vi.hoisted(() => {
  const state = {
    createCalls: [] as any[],
    predictCalls: [] as any[],
    items: [] as OcrResultItem[],
    failCreate: false,
    failPredict: false,
    disposed: 0,
  }
  const engine = {
    predict: async (_blob: unknown, params: unknown) => {
      state.predictCalls.push(params)
      if (state.failPredict) throw new Error('predict boom')
      return [{ items: state.items }]
    },
    dispose: async () => { state.disposed += 1 },
  }
  const create = vi.fn(async (opts: any) => {
    state.createCalls.push(opts)
    if (state.failCreate) throw new Error('create boom')
    return engine
  })
  return { state, create }
})

vi.mock('@paddleocr/paddleocr-js', () => ({ PaddleOCR: { create } }))

function item(text: string, x: number, y: number, score = 0.9): OcrResultItem {
  return { text, score, poly: [[x, y], [x + 10, y], [x + 10, y + 10], [x, y + 10]] }
}

let mod: typeof import('../handwriting-ocr')

beforeEach(async () => {
  vi.resetModules()
  state.createCalls.length = 0
  state.predictCalls.length = 0
  state.items = []
  state.failCreate = false
  state.failPredict = false
  state.disposed = 0
  create.mockClear()
  mod = await import('../handwriting-ocr')
})

describe('handwriting-ocr 纯函数', () => {
  it('同行字框聚类后直接相连，跨行才换行', () => {
    // 二/三 同一行(y=20)：按 x 相连成「二三」；一 在下一行
    const items = [item('三', 300, 20), item('二', 100, 20), item('一', 100, 100)]
    expect(mod.ocrItemsToText(items)).toBe('二三\n一')
    // 竖排：右列(x=300)在前，左列(x=100)的二/一纵向相连
    expect(mod.ocrItemsToText(items, true)).toBe('三\n二一')
  })

  it('同行字框 y 有漂移仍归为同一行（真机竖排手写的碎片化回归）', () => {
    const items = [
      item('中', 100, 20), item('國', 200, 26), item('傳', 300, 18), item('統', 400, 30),
    ]
    expect(mod.ocrItemsToText(items)).toBe('中國傳統')
  })

  it('空结果与空文本不生成占位内容', () => {
    expect(mod.ocrItemsToText([], true)).toBe('')
    expect(mod.ocrItemsToText([item('', 0, 0)], false)).toBe('')
  })

  it('排序不修改入参', () => {
    const items = [item('b', 200, 0), item('a', 0, 0)]
    const snapshot = items.map(i => i.text)
    mod.orderOcrItems(items)
    expect(items.map(i => i.text)).toEqual(snapshot)
  })
})

describe('handwriting-ocr 本地引擎', () => {
  it('用本地 tar 与本地 ORT 创建引擎，模型不走网络默认值', async () => {
    state.items = [item('中', 10, 20, 0.8), item('国', 80, 20, 0.8), item('文', 10, 60, 0.6), item('学', 80, 60, 0.6)]
    const r = await mod.recognizeHandwriting(new Blob(['x']), 'handwrite')
    expect(r.ok).toBe(true)
    expect(r.text).toBe('中国\n文学')
    expect(r.lines).toBe(4)
    expect(r.confidence).toBe(70)
    expect(state.createCalls).toHaveLength(1)
    const opts = state.createCalls[0]
    expect(opts.textDetectionModelName).toBe('PP-OCRv5_mobile_det')
    expect(opts.textRecognitionModelName).toBe('PP-OCRv5_mobile_rec')
    expect(opts.textDetectionModelAsset.url).toMatch(/\/ocr\/paddle\/PP-OCRv5_mobile_det_onnx\.tar$/)
    expect(opts.textRecognitionModelAsset.url).toMatch(/\/ocr\/paddle\/PP-OCRv5_mobile_rec_onnx\.tar$/)
    expect(opts.ortOptions.backend).toBe('wasm')
    expect(opts.ortOptions.wasmPaths).toMatch(/\/ocr\/ort\/$/)
    expect(opts.ortOptions.numThreads).toBe(1)
  })

  it('竖排模式保留 lang 标记；旋转后的检测框按横排顺序拼接', async () => {
    state.items = [item('甲', 300, 0), item('乙', 300, 40), item('丙', 100, 0)]
    const r = await mod.recognizeHandwriting(new Blob(['x']), 'handwrite_vert')
    expect(r.lang).toBe('handwrite_vert')
    // 图片已逆时针转 90°，框是横排：丙甲(y=0 同行相连) → 乙(y=40 换行)
    expect(r.text).toBe('丙甲\n乙')
  })

  it('引擎创建失败返回失败结果，不抛异常；下次可重试', async () => {
    state.failCreate = true
    const first = await mod.recognizeHandwriting(new Blob(['x']))
    expect(first.ok).toBe(false)
    expect(first.error).toContain('create boom')
    state.failCreate = false
    state.items = [item('重试成功', 0, 0)]
    const second = await mod.recognizeHandwriting(new Blob(['x']))
    expect(second.ok).toBe(true)
    expect(state.createCalls).toHaveLength(2)
  })

  it('dispose 会释放已创建的会话', async () => {
    await mod.recognizeHandwriting(new Blob(['x']))
    await mod.disposeHandwritingOcr()
    expect(state.disposed).toBe(1)
  })
})
