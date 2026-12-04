// ============================================================
// C4 · 浏览器侧 RGB 采样（Node 测试不 import 本模块）
// ------------------------------------------------------------
// dataURL 同源无 taint；解码失败 resolve 空数组，绝不抛异常打断界面。
// ============================================================

import type { RgbPixel } from './photo-attributes'

/** 把 dataURL 缩放采样为 size×size 的 RGB 数组（行优先） */
export async function sampleRgb(dataUrl: string, size: number = 8): Promise<RgbPixel[]> {
  if (typeof dataUrl !== 'string' || !dataUrl || typeof document === 'undefined') return []
  return new Promise<RgbPixel[]>((resolve) => {
    let done = false
    const finish = (pixels: RgbPixel[]): void => {
      if (done) return
      done = true
      resolve(pixels)
    }
    try {
      const img = new Image()
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = size
          canvas.height = size
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (!ctx) {
            finish([])
            return
          }
          ctx.drawImage(img, 0, 0, size, size)
          const data = ctx.getImageData(0, 0, size, size).data
          const pixels: RgbPixel[] = []
          for (let i = 0; i < data.length; i += 4) {
            pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] })
          }
          finish(pixels)
        } catch {
          finish([])
        }
      }
      img.onerror = () => finish([])
      img.src = dataUrl
    } catch {
      finish([])
    }
  })
}
