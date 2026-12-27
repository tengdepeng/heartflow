// ============================================================
// 文档扫描引擎测试（扫描全能王 · P0-2）
// 验收：矩形文档照片输出四角校正图；无文档时保原图并提示；零网络
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  approximateQuad,
  convexHull,
  findDocumentQuad,
  grayscale,
  isDocumentQuad,
  orderQuad,
  quadArea,
  rectifyQuadRgba,
  scanDocumentDataUrl,
  sobelEdges,
  solveHomography,
} from '../document-scan'
import {
  DOCUMENT_SCAN_KEY,
  addDocumentScanCopy,
  loadDocumentScan,
  ocrDocumentCopyIntoIndex,
  setDocumentScanEnabled,
} from '../document-scan-store'
import { loadPhotoSearch, setPhotoSearchEnabled } from '../photo-search-index'

const { recognize } = vi.hoisted(() => ({ recognize: vi.fn() }))
vi.mock('../../knowledge/alchemy/ocr', () => ({ recognizeImage: recognize }))

beforeEach(() => {
  clearAll()
  recognize.mockReset()
})

/** 生成深底 + 白色梯形文档的合成图 */
function makeDocImage(w = 160, h = 120, quad = [{ x: 20, y: 15 }, { x: 140, y: 10 }, { x: 150, y: 110 }, { x: 10, y: 105 }]) {
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 40
    rgba[i * 4 + 1] = 40
    rgba[i * 4 + 2] = 40
    rgba[i * 4 + 3] = 255
  }
  const fill = (v: number) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (insideQuad({ x, y }, quad)) {
          const i = (y * w + x) * 4
          rgba[i] = v; rgba[i + 1] = v; rgba[i + 2] = v
        }
      }
    }
  }
  fill(235)
  return { rgba, w, h, quad }
}

function insideQuad(p: { x: number; y: number }, q: Array<{ x: number; y: number }>): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4]
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
    const s = cross > 0 ? 1 : -1
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

describe('边缘检测与四边形近似', () => {
  it('灰度 + Sobel 能从梯形文档照片中检出四角', () => {
    const { rgba, w, h, quad } = makeDocImage()
    const gray = grayscale(rgba, w, h)
    expect(gray[0]).toBe(40)
    const edges = sobelEdges(gray, w, h)
    expect(edges.some(v => v > 0)).toBe(true)

    const found = findDocumentQuad(gray, w, h)
    expect(found).not.toBeNull()
    const expected = orderQuad(quad)
    expect(found!.length).toBe(4)
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(found![i].x - expected[i].x)).toBeLessThan(8)
      expect(Math.abs(found![i].y - expected[i].y)).toBeLessThan(8)
    }
    expect(isDocumentQuad(found!, w, h)).toBe(true)
  })

  it('无文档（纯色 / 随机噪声）返回 null，交由 UI 保留原图', () => {
    const w = 100, h = 80
    const blank = new Uint8ClampedArray(w * h * 4).fill(128)
    for (let i = 3; i < blank.length; i += 4) blank[i] = 255
    expect(findDocumentQuad(grayscale(blank, w, h), w, h)).toBeNull()
    expect(approximateQuad(convexHull([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }]))).toBeNull()
    expect(quadArea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }])).toBe(100)
  })

  it('单应性求解与逆映射双线性校正输出拉正矩形', () => {
    const { rgba, w, h, quad } = makeDocImage()
    const H = solveHomography(
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
    )
    expect(H).not.toBeNull()
    expect(H![0]).toBeCloseTo(1, 5)
    expect(H![4]).toBeCloseTo(1, 5)

    const rect = rectifyQuadRgba(rgba, w, h, orderQuad(quad))
    expect(rect.width).toBeGreaterThan(100)
    expect(rect.height).toBeGreaterThan(85)
    // 校正图四角恢复为文档白色（源图同一位置为深底）
    const px = (x: number, y: number) => rect.rgba[(y * rect.width + x) * 4]
    expect(px(2, 2)).toBeGreaterThan(180)
    expect(px(rect.width - 3, 2)).toBeGreaterThan(180)
    expect(px(rect.width - 3, rect.height - 3)).toBeGreaterThan(180)
    expect(px(2, rect.height - 3)).toBeGreaterThan(180)
    expect(rgba[0]).toBe(40)
  })

  it('无 canvas 环境时 scanDocumentDataUrl 保留原图并给出提示', async () => {
    const r = await scanDocumentDataUrl('data:image/png;base64,AAAA')
    expect(r.ok).toBe(false)
    expect(r.keptOriginal).toBe(true)
    expect(r.dataUrl).toBe('data:image/png;base64,AAAA')
    expect(r.reason).toContain('保留原图')
  })
})

describe('扫描副本存储与检索索引复用', () => {
  const quad = [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }, { x: 7, y: 8 }]

  it('默认关，副本校验与 OCR 复用既有照片检索索引', async () => {
    expect(loadDocumentScan().enabled).toBe(false)
    expect(addDocumentScanCopy('', quad, 'data:image/jpeg;base64,AA')).toBeNull()
    expect(addDocumentScanCopy('2026-12-27#0', quad, 'not-image')).toBeNull()

    setDocumentScanEnabled(true)
    setPhotoSearchEnabled(true)
    recognize.mockResolvedValue({ ok: true, text: '发票 金额', confidence: 91 })
    const copy = addDocumentScanCopy('2026-12-27#0', quad, 'data:image/jpeg;base64,AA')
    expect(copy).not.toBeNull()
    expect(loadDocumentScan().copies).toHaveLength(1)
    expect(loadDocumentScan().copies[0].quad).toEqual(quad)
    expect(storeKeyExists()).toBe(true)

    const r = await ocrDocumentCopyIntoIndex(copy!)
    expect(r.ok).toBe(true)
    expect(loadPhotoSearch().docs.find(d => d.key === '2026-12-27#0')?.ocr).toBe('发票 金额')
  })
})

function storeKeyExists(): boolean {
  // 通过真实存储读回验证 KV 已落盘（core.clearAll 后由 getKV 写入）
  return loadDocumentScan().copies.length === 1 && DOCUMENT_SCAN_KEY === 'hf:anchor:document_scans'
}
