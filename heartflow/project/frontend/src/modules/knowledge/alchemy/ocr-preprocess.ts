// ============================================================
// OCR 前的图像预处理（纯本地，零网络）
// ============================================================
// 拍照书页最常见的问题不是字太难，而是图太小、对比度太差、灰底发黄。
// 这里只做三件保守的事：归一化尺寸、灰度化、2%~98% 对比度拉伸。
// 不做硬二值化：tesseract 内部已有 Otsu，外部再切一刀容易吃掉细笔画
// （繁体字和手写字尤其伤）。
//
// 无 DOM / 无 createImageBitmap 的环境（如单测）原样透传，不造假。
// ============================================================

import { isLocalObjectUrl, readLocalBlob } from '../../../utils/local-blob'

/** 短边太小放大到这个尺度；过大则缩回，避免超大 bitmap 吃内存 */
const TARGET_MIN_SIDE = 1600
const TARGET_MAX_SIDE = 2400

/** 计算等比缩放系数，纯函数便于单测 */
export function normalizeScale(width: number, height: number): number {
  const longest = Math.max(width, height)
  if (!Number.isFinite(longest) || longest <= 0) return 1
  if (longest < TARGET_MIN_SIDE) return TARGET_MIN_SIDE / longest
  if (longest > TARGET_MAX_SIDE) return TARGET_MAX_SIDE / longest
  return 1
}

/**
 * 灰度 + 2%~98% 对比度拉伸，原地修改 ImageData.data。
 * 亮度用整数权重，避免浮点误差导致的平台差异。
 */
export function stretchContrast(data: Uint8ClampedArray): void {
  const pixels = Math.floor(data.length / 4)
  if (!pixels) return
  const hist = new Uint32Array(256)
  const lum = new Uint8Array(pixels)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8
    lum[p] = g
    hist[g] += 1
  }
  let acc = 0
  let lo = 0
  const cut = pixels * 0.02
  for (let i = 0; i < 256; i++) {
    acc += hist[i]
    if (acc >= cut) { lo = i; break }
  }
  acc = 0
  let hi = 255
  for (let i = 255; i >= 0; i--) {
    acc += hist[i]
    if (acc >= cut) { hi = i; break }
  }
  const span = Math.max(1, hi - lo)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let v = ((lum[p] - lo) * 255 / span) | 0
    if (v < 0) v = 0
    else if (v > 255) v = 255
    data[i] = v
    data[i + 1] = v
    data[i + 2] = v
  }
}

/**
 * 竖排手写/印刷专用：整页逆时针旋转 90° 再交给横排 OCR。
 *
 * 为什么这么做：PP-OCR 的 CTC 识别器按横排文字训练，直接吃竖列会得到散架的
 * 单字/乱码（真机实测竖排手写输出 "-"、"[]"）。逆时针转 90° 后：
 *   - 原竖列(上→下) 变成横行(左→右)，字符顺序天然正确；
 *   - 原右列在上、左列在下，正好是中文竖排的阅读顺序。
 * 无 DOM 环境原样透传，不造假。
 */
export async function rotateForVerticalOcr(
  input: string | File | Blob,
): Promise<string | File | Blob> {
  try {
    if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return input
    let blob: Blob
    if (typeof input === 'string') {
      if (!isLocalObjectUrl(input)) return input
      try {
        blob = await readLocalBlob(input)
      } catch {
        return input
      }
    } else {
      blob = input
    }

    const bitmap = await createImageBitmap(blob)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.height
      canvas.height = bitmap.width
      const ctx = canvas.getContext('2d')
      if (!ctx) return input
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      // 逆时针 90°：右上 ↔ 左上，竖列上→下变成横行左→右
      ctx.translate(0, bitmap.width)
      ctx.rotate(-Math.PI / 2)
      ctx.drawImage(bitmap, 0, 0)
      const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      return out ?? input
    } finally {
      bitmap.close?.()
    }
  } catch {
    return input
  }
}

/** 识别前准备：浏览器里做归一化 + 对比度拉伸；任何异常都原样返回，不阻断 OCR */
export async function preprocessForOcr(
  input: string | File | Blob,
): Promise<string | File | Blob> {
  try {
    if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return input
    let blob: Blob
    if (typeof input === 'string') {
      // 本地资源引用不在预处理范围（由调用方先 resolve 成 blob/data URL）
      if (!isLocalObjectUrl(input)) return input
      try {
        blob = await readLocalBlob(input)
      } catch {
        return input
      }
    } else {
      blob = input
    }

    const bitmap = await createImageBitmap(blob)
    try {
      const scale = normalizeScale(bitmap.width, bitmap.height)
      const w = Math.max(1, Math.round(bitmap.width * scale))
      const h = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return input
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, w, h)
      const image = ctx.getImageData(0, 0, w, h)
      stretchContrast(image.data)
      ctx.putImageData(image, 0, 0)
      const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      return out ?? input
    } finally {
      bitmap.close?.()
    }
  } catch {
    return input
  }
}
