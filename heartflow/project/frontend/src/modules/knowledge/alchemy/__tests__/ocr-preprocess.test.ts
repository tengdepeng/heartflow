import { describe, expect, it } from 'vitest'
import { normalizeScale, stretchContrast, rotateForVerticalOcr, preprocessForOcr } from '../ocr-preprocess'

describe('OCR 图像预处理（纯函数）', () => {
  it('尺寸归一化：小图放大到大边 1600，大图缩到 2400，常规图不动', () => {
    expect(normalizeScale(800, 600)).toBe(2)
    expect(normalizeScale(4800, 3200)).toBeCloseTo(0.5)
    expect(normalizeScale(1800, 1200)).toBe(1)
    expect(normalizeScale(0, 0)).toBe(1)
  })

  it('对比度拉伸：端点拉开、中间保序、RGB 保持灰度、alpha 不动', () => {
    const data = new Uint8ClampedArray([
      10, 10, 10, 255,
      100, 100, 100, 255,
      200, 200, 200, 255,
      250, 250, 250, 255,
    ])
    stretchContrast(data)
    const grays = [data[0], data[4], data[8], data[12]]
    expect(grays[0]).toBe(0)
    expect(grays[3]).toBe(255)
    expect(grays[1]).toBeLessThan(grays[2])
    for (let i = 0; i < data.length; i += 4) {
      expect(data[i]).toBe(data[i + 1])
      expect(data[i + 1]).toBe(data[i + 2])
      expect(data[i + 3]).toBe(255)
    }
  })

  it('空数据不抛错', () => {
    expect(() => stretchContrast(new Uint8ClampedArray(0))).not.toThrow()
  })
})

describe('竖排旋转', () => {
  it('无 createImageBitmap 的环境原样透传，不伪造旋转', async () => {
    const input = new Blob(['x'])
    expect(await rotateForVerticalOcr(input)).toBe(input)
    expect(await preprocessForOcr(input)).toBe(input)
  })

  it('库内相对路径原样透传（由调用方先 resolve）', async () => {
    expect(await rotateForVerticalOcr('library/assets/page.png')).toBe('library/assets/page.png')
  })
})
