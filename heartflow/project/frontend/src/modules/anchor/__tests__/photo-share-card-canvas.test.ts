// F4 · 浏览器渲染壳：用 canvas 桩验证编排与错误路径，不伪造像素正确性
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PNG = 'data:image/png;base64,AAAA'
const OUT = 'data:image/png;base64,BBBB'

const ctx = vi.hoisted(() => ({
  fillRect: vi.fn(),
  drawImage: vi.fn(),
  fillText: vi.fn(),
  fillStyle: '',
  font: '',
  textBaseline: '',
}))

let createElementSpy: ReturnType<typeof vi.spyOn> | null = null

class FakeImage {
  decoding = ''
  naturalWidth = 1200
  naturalHeight = 800
  width = 1200
  height = 800
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_value: string) {
    queueMicrotask(() => this.onload?.())
  }
}

class BrokenImage extends FakeImage {
  set src(_value: string) {
    queueMicrotask(() => this.onerror?.())
  }
}

function installCanvas(): void {
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: () => OUT,
  }
  const original = document.createElement.bind(document)
  createElementSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
    (tag === 'canvas' ? canvas : original(tag)) as never,
  )
}

describe('photo-share-card-canvas · F4', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    installCanvas()
    vi.stubGlobal('Image', FakeImage)
  })

  afterEach(() => {
    createElementSpy?.mockRestore()
    vi.unstubAllGlobals()
  })

  async function load() {
    return import('../photo-share-card-canvas')
  }

  it('合法输入返回 PNG dataURL，图片只绘制一次，页脚如实声明未上传', async () => {
    const m = await load()
    const out = await m.renderPhotoShareCard({ image: PNG, date: '2026-12-06', caption: '晨光' })
    expect(out).toBe(OUT)
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)
    expect(ctx.fillText.mock.calls.some((args) => String(args[0]).includes('未上传'))).toBe(true)
  })

  it('非法图片与图片加载失败都拒绝，不产生画布输出', async () => {
    const m = await load()
    await expect(m.renderPhotoShareCard({ image: 'https://evil.example/x.png', date: '2026-12-06' }))
      .rejects.toThrow('照片数据不合法')
    expect(ctx.drawImage).not.toHaveBeenCalled()

    vi.stubGlobal('Image', BrokenImage)
    await expect(m.renderPhotoShareCard({ image: PNG, date: '2026-12-06' }))
      .rejects.toThrow('照片加载失败')
  })
})
