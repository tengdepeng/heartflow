// ============================================================
// B6 · 浏览器侧 9×9 灰度采样（Node 测试不 import 本模块）
// ------------------------------------------------------------
// dataURL 同源、无 taint；解码失败 resolve 空数组，绝不抛异常打断批量扫描。
// ============================================================

/** 把 dataURL 解码并缩放到 size×size，返回行优先灰度数组（0..255） */
export async function sampleDataUrl(dataUrl: string, size: number = 9): Promise<number[]> {
  if (typeof dataUrl !== 'string' || !dataUrl || typeof document === 'undefined') return []
  return new Promise<number[]>((resolve) => {
    let done = false
    const finish = (gray: number[]): void => {
      if (done) return
      done = true
      resolve(gray)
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
          const pixels = ctx.getImageData(0, 0, size, size).data
          const gray: number[] = []
          for (let i = 0; i < pixels.length; i += 4) {
            gray.push(Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]))
          }
          finish(gray)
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
