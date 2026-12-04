// ============================================================
// D5 · 端侧锐化 / 去噪 / 去模糊（纯函数层 · 零 DOM · 零 IO）
// ------------------------------------------------------------
// 本模块只做三件事：
//  1. 强度归一（0=无增强，与「默认中性=原图」一致）；
//  2. 由 algo + strength 生成**确定性**卷积核（buildEnhancePlan）；
//  3. 纯卷积 applyKernelToRgba（输入输出都是 Uint8ClampedArray，便于 100% 单测）。
//
// 不解码图片、不碰 canvas、不写 KV、不联网。浏览器侧编排在 photo-enhance-canvas.ts。
// 强度 0 时三种算法都返回单位核 ⇒ 输出逐字节等于输入（零视觉变化）。
// ============================================================

/** 三种端侧增强算法（生成类 AI 消除/扩图/去反光不在此列，未实现） */
export type EnhanceAlgo = 'sharpen' | 'denoise' | 'deblur'

export const ENHANCE_ALGOS: readonly EnhanceAlgo[] = ['sharpen', 'denoise', 'deblur'] as const

export function isEnhanceAlgo(raw: unknown): raw is EnhanceAlgo {
  return typeof raw === 'string' && (ENHANCE_ALGOS as readonly string[]).indexOf(raw) >= 0
}

/** 默认强度：0 = 无增强（原图），与用户拍板的「默认中性=原图」一致 */
export const DEFAULT_ENHANCE_STRENGTH = 0

/** 强度归一：0~1，非法（NaN/Infinity/非数字/越界）回落默认 0 */
export function normalizeEnhanceStrength(raw: unknown): number {
  const v = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(v)) return DEFAULT_ENHANCE_STRENGTH
  return Math.min(1, Math.max(0, v))
}

/** 确定性增强方案：algo + strength → 3×3 卷积核 + 除数 + 偏置 */
export interface EnhancePlan {
  algo: EnhanceAlgo
  /** 归一后的强度 0~1 */
  strength: number
  /** 3×3 卷积核（行优先，中心 kernel[1][1]） */
  kernel: number[][]
  /** 卷积和除数；1 表示不再缩放 */
  divisor: number
  /** 卷积后加的偏置 */
  bias: number
}

const r4 = (n: number): number => {
  const v = Math.round(n * 10000) / 10000
  return v === 0 ? 0 : v // 归一化 -0 → 0，保证核确定性且 toEqual 稳定
}

/**
 * 生成确定性卷积方案（纯函数、同输入同输出）：
 * - sharpen：拉普拉斯 unsharp mask，中心 1+4s、上下左右 -s，和恒为 1（保亮度）；
 * - denoise：3×3 均值与原图按 s 混合，中心 1-s+s/9、其余 s/9，s=1 为纯均值去噪；
 * - deblur：8 邻域强化 unsharp，中心 1+8s、八邻 -s，s=0 单位核、强度高于 sharpen。
 * s=0 时三者都是单位核 [[0,0,0],[0,1,0],[0,0,0]] ⇒ 输出等于输入。
 */
export function buildEnhancePlan(algo: unknown, strength: unknown): EnhancePlan {
  const a: EnhanceAlgo = isEnhanceAlgo(algo) ? algo : 'sharpen'
  const s = normalizeEnhanceStrength(strength)
  let kernel: number[][]
  if (a === 'denoise') {
    const c = r4(1 - s + s / 9)
    const n = r4(s / 9)
    kernel = [[n, n, n], [n, c, n], [n, n, n]]
  } else if (a === 'deblur') {
    const c = r4(1 + 8 * s)
    const n = r4(-s)
    kernel = [[n, n, n], [n, c, n], [n, n, n]]
  } else {
    const c = r4(1 + 4 * s)
    const n = r4(-s)
    kernel = [[0, n, 0], [n, c, n], [0, n, 0]]
  }
  return { algo: a, strength: s, kernel, divisor: 1, bias: 0 }
}

/**
 * 纯卷积：把 kernel 施加到 RGBA 像素上（边缘按最近像素钳制扩展），alpha 原样保留。
 * 输入/输出都是长度一致的 Uint8ClampedArray；不修改入参；溢出由 Uint8ClampedArray 自动钳到 0..255。
 * @param width 图像宽度（像素）；非法时按单行处理。height 由 pixels.length/4/width 推得。
 */
export function applyKernelToRgba(
  pixels: Uint8ClampedArray,
  kernel: number[][],
  width: number = Math.max(1, Math.floor(pixels.length / 4)),
  divisor: number = 1,
  bias: number = 0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels.length)
  const size = kernel.length
  if (!size || pixels.length < 4) return pixels.length ? out : pixels
  const half = Math.floor(size / 2)
  const w = Number.isFinite(width) && width >= 1 ? Math.floor(width) : Math.max(1, Math.floor(pixels.length / 4))
  const height = Math.floor(pixels.length / 4 / w)
  const div = Number.isFinite(divisor) && divisor !== 0 ? divisor : 1
  const off = Number.isFinite(bias) ? bias : 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0
        for (let ky = 0; ky < size; ky++) {
          const row = kernel[ky] ?? []
          for (let kx = 0; kx < size; kx++) {
            const px = Math.min(w - 1, Math.max(0, x + kx - half))
            const py = Math.min(height - 1, Math.max(0, y + ky - half))
            const weight = row[kx] ?? 0
            sum += weight * pixels[(py * w + px) * 4 + ch]
          }
        }
        out[idx + ch] = sum / div + off
      }
      out[idx + 3] = pixels[idx + 3]
    }
  }
  return out
}
