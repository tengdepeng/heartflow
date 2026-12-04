// ============================================================
// D5 · 浏览器侧端侧增强编排（Node 测试不 import 本模块）
// ------------------------------------------------------------
// dataURL 同源、无 taint；解码失败 / 无 canvas → resolve 原串，绝不抛异常。
// 纯卷积算法在 photo-enhance.ts，本文件只做 getImageData → 卷积 → putImageData → toDataURL。
// 全程本地，不联网、不加载模型。
// ============================================================

import { applyKernelToRgba, type EnhancePlan } from './photo-enhance'

/**
 * 对 dataURL 施加增强方案，输出新的 JPEG dataURL；失败静默返回原串。
 * 输出最长边限制由调用方按需缩放；此处保持源尺寸。
 */
export async function enhanceDataUrl(src: string, plan: EnhancePlan): Promise<string> {
  if (typeof src !== 'string' || !src || typeof document === 'undefined') return src
  return new Promise<string>((resolve) => {
    let done = false
    const finish = (value: string): void => {
      if (done) return
      done = true
      resolve(value)
    }
    try {
      const img = new Image()
      img.onload = () => {
        try {
          const w = Math.max(1, Math.round(img.naturalWidth || img.width || 1))
          const h = Math.max(1, Math.round(img.naturalHeight || img.height || 1))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (!ctx) { finish(src); return }
          ctx.drawImage(img, 0, 0)
          const imageData = ctx.getImageData(0, 0, w, h)
          const enhanced = applyKernelToRgba(imageData.data, plan.kernel, w, plan.divisor, plan.bias)
          imageData.data.set(enhanced)
          ctx.putImageData(imageData, 0, 0)
          const out = canvas.toDataURL('image/jpeg', 0.82)
          finish(typeof out === 'string' && out.startsWith('data:image/') ? out : src)
        } catch {
          finish(src)
        }
      }
      img.onerror = () => finish(src)
      img.src = src
    } catch {
      finish(src)
    }
  })
}
