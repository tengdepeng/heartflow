// D5：端侧增强纯函数层——强度归一、确定性核、纯卷积（不 import 浏览器侧 canvas 模块）
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ENHANCE_STRENGTH,
  applyKernelToRgba,
  buildEnhancePlan,
  isEnhanceAlgo,
  normalizeEnhanceStrength,
} from '../photo-enhance'

const IDENTITY = [[0, 0, 0], [0, 1, 0], [0, 0, 0]]

function rgba(pixels: number[]): Uint8ClampedArray {
  return new Uint8ClampedArray(pixels)
}

describe('强度归一 / 算法白名单', () => {
  it('默认中性 0，非法回默认', () => {
    expect(DEFAULT_ENHANCE_STRENGTH).toBe(0)
    expect(normalizeEnhanceStrength(undefined)).toBe(0)
    expect(normalizeEnhanceStrength('bad')).toBe(0)
    expect(normalizeEnhanceStrength(NaN)).toBe(0)
    expect(normalizeEnhanceStrength(Infinity)).toBe(0)
    expect(normalizeEnhanceStrength(-3)).toBe(0)
    expect(normalizeEnhanceStrength(5)).toBe(1)
  })

  it('0~1 clamp 与小数保留', () => {
    expect(normalizeEnhanceStrength(0.42)).toBe(0.42)
    expect(normalizeEnhanceStrength(1)).toBe(1)
    expect(normalizeEnhanceStrength(0)).toBe(0)
  })

  it('算法白名单 fail-closed', () => {
    expect(isEnhanceAlgo('sharpen')).toBe(true)
    expect(isEnhanceAlgo('denoise')).toBe(true)
    expect(isEnhanceAlgo('deblur')).toBe(true)
    for (const bad of ['bogus', 'toString', '', null, 1]) expect(isEnhanceAlgo(bad)).toBe(false)
  })
})

describe('buildEnhancePlan 确定性 + 强度边界', () => {
  it('同输入同输出（确定性）', () => {
    expect(buildEnhancePlan('sharpen', 0.5)).toEqual(buildEnhancePlan('sharpen', 0.5))
    expect(buildEnhancePlan('denoise', 0.3)).toEqual(buildEnhancePlan('denoise', 0.3))
    expect(buildEnhancePlan('denoise', 0.3).kernel).not.toEqual(buildEnhancePlan('deblur', 0.3).kernel)
  })

  it('强度 0 三算法都是单位核 ⇒ 输出等于输入', () => {
    for (const algo of ['sharpen', 'denoise', 'deblur'] as const) {
      const plan = buildEnhancePlan(algo, 0)
      expect(plan.kernel).toEqual(IDENTITY)
      expect(plan.strength).toBe(0)
    }
  })

  it('强度 1：sharpen 拉普拉斯、deblur 八邻强化、denoise 均值', () => {
    const sh = buildEnhancePlan('sharpen', 1)
    expect(sh.kernel).toEqual([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
    const db = buildEnhancePlan('deblur', 1)
    expect(db.kernel).toEqual([[-1, -1, -1], [-1, 9, -1], [-1, -1, -1]])
    const dn = buildEnhancePlan('denoise', 1)
    expect(dn.kernel[1][1]).toBeCloseTo(1 - 1 + 1 / 9, 4)
  })

  it('未知 algo 回落 sharpen，强度越界归一', () => {
    const p = buildEnhancePlan('bogus', -2)
    expect(p.algo).toBe('sharpen')
    expect(p.strength).toBe(0)
  })
})

describe('applyKernelToRgba 纯卷积', () => {
  it('单位核输出逐字节等于输入，且不修改入参', () => {
    const src = rgba([10, 20, 30, 255, 40, 50, 60, 255])
    const out = applyKernelToRgba(src, IDENTITY, 2)
    expect(Array.from(out)).toEqual(Array.from(src))
    expect(out).not.toBe(src)
    expect(Array.from(src)).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  })

  it('均值核平滑：中心像素取 3×3 均值，边缘钳制', () => {
    // 3×3 图，全灰 100，中心置 255；均值核中心 = (8*100+255)/9 ≈ 117
    const src = new Uint8ClampedArray(9 * 4)
    for (let i = 0; i < 9; i++) {
      src[i * 4] = 100; src[i * 4 + 1] = 100; src[i * 4 + 2] = 100; src[i * 4 + 3] = 255
    }
    src[4 * 4] = 255; src[4 * 4 + 1] = 255; src[4 * 4 + 2] = 255
    const mean = [[1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9]]
    const out = applyKernelToRgba(src, mean, 3)
    expect(out[4 * 4]).toBeCloseTo((8 * 100 + 255) / 9, 0)
    expect(out[4 * 4 + 3]).toBe(255)
  })

  it('锐化核提升亮点/压暗周边（3×3 中心亮）', () => {
    // 3×3 图，中心 200、其余 100：锐化中心 = 5*200 - 4*100 = 600 → 钳到 255
    const src = new Uint8ClampedArray(9 * 4)
    for (let i = 0; i < 9; i++) {
      const v = i === 4 ? 200 : 100
      src[i * 4] = v; src[i * 4 + 1] = v; src[i * 4 + 2] = v; src[i * 4 + 3] = 128
    }
    const plan = buildEnhancePlan('sharpen', 1)
    const out = applyKernelToRgba(src, plan.kernel, 3)
    expect(out[4 * 4]).toBe(255)
    expect(out[4 * 4 + 3]).toBe(128)
  })

  it('divisor/bias 生效；空输入返回空', () => {
    // 单像素 + 全 1 核：9 邻都钳制到自身 → sum=900，/9=100，+10=110
    const src = rgba([100, 100, 100, 255])
    const out = applyKernelToRgba(src, [[1, 1, 1], [1, 1, 1], [1, 1, 1]], 1, 9, 10)
    expect(out[0]).toBe(110)
    expect(Array.from(applyKernelToRgba(new Uint8ClampedArray(0), IDENTITY, 1))).toEqual([])
  })
})
