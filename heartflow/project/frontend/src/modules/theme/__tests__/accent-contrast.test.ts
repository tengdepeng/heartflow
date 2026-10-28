// WCAG 对比度工具单测
//
// 核心命题：文字通道的达标色值应由**算法推导**，而不是人肉维护一张色值表 ——
// 换任何包色都自动达标。本测试锁定「算法推导结果 == 方案/原型实测达标值」。
import { describe, it, expect } from 'vitest'
import {
  contrastRatio,
  ensureContrast,
  hexToRgb,
  hexToTriplet,
  normalizeHex,
  relativeLuminance,
  rgbToHex,
} from '../accent-contrast'

/** 参考面：与 seasonal-accent-token-plan.md / 原型探针同一口径 */
const BG_DEEP = '#1a1612'
const BG_LIGHT = '#f7f6f2'
const TARGET = 4.6

describe('基础换算', () => {
  it('hexToRgb 解析 6 位与 3 位写法', () => {
    expect(hexToRgb('#c5402e')).toEqual({ r: 197, g: 64, b: 46 })
    expect(hexToRgb('c5402e')).toEqual({ r: 197, g: 64, b: 46 })
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 })
  })

  it('非法输入归一化为 #000000，不抛错', () => {
    expect(normalizeHex('not-a-color')).toBe('#000000')
    expect(normalizeHex('')).toBe('#000000')
    expect(() => hexToRgb(undefined as unknown as string)).not.toThrow()
  })

  it('triplet 通道串供 rgba() 组合', () => {
    expect(hexToTriplet('#c5402e')).toBe('197, 64, 46')
    expect(rgbToHex({ r: 197, g: 64, b: 46 })).toBe('#c5402e')
  })

  it('相对亮度：白=1，黑=0', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5)
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5)
  })

  it('对比度：黑白=21，同色=1', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 2)
    expect(contrastRatio('#c5402e', '#c5402e')).toBeCloseTo(1, 5)
  })
})

describe('四包色在深浅底的原始对比度（D7 分离的事实依据）', () => {
  it('四包无一能同时在深浅底达标 ⇒ 文字通道必须独立', () => {
    const packs = { vermilion: '#c5402e', jade: '#6e9c8e', gold: '#b07a3c', moon: '#5c84a0' }
    let bothPass = 0
    for (const hex of Object.values(packs)) {
      const d = contrastRatio(hex, BG_DEEP)
      const l = contrastRatio(hex, BG_LIGHT)
      if (d >= TARGET && l >= TARGET) bothPass++
    }
    expect(bothPass).toBe(0)
  })
})

describe('ensureContrast 推导结果 == 实测达标值', () => {
  const cases: Array<{ name: string; hex: string; bg: string; expectHex: string }> = [
    { name: '朱砂·深底提亮', hex: '#c5402e', bg: BG_DEEP, expectHex: '#ce5f4f' },
    { name: '朱砂·浅底已达标不动', hex: '#c5402e', bg: BG_LIGHT, expectHex: '#c5402e' },
    { name: '青绿·深底已达标不动', hex: '#6e9c8e', bg: BG_DEEP, expectHex: '#6e9c8e' },
    // 注：原型静态表曾取 #53766c（t=.242，实测 4.65，略保守）；
    //     算法取「最小改动量」原则 → #54766c（恰好达标 ≈4.60，更贴近原色相）。
    //     两者均达标，以算法推导值为准（单一真源）。
    { name: '青绿·浅底压深', hex: '#6e9c8e', bg: BG_LIGHT, expectHex: '#54766c' },
    { name: '金碧·深底已达标不动', hex: '#b07a3c', bg: BG_DEEP, expectHex: '#b07a3c' },
    { name: '金碧·浅底压深', hex: '#b07a3c', bg: BG_LIGHT, expectHex: '#946632' },
    { name: '月白·深底提亮', hex: '#5c84a0', bg: BG_DEEP, expectHex: '#5e86a1' },
    { name: '月白·浅底压深', hex: '#5c84a0', bg: BG_LIGHT, expectHex: '#50738c' },
    { name: '石榴红(夏)·深底提亮', hex: '#c9563c', bg: BG_DEEP, expectHex: '#cc6148' },
    { name: '石榴红(夏)·浅底压深', hex: '#c9563c', bg: BG_LIGHT, expectHex: '#b84f37' },
  ]

  for (const c of cases) {
    it(`${c.name} → ${c.expectHex} 且 ≥${TARGET}`, () => {
      const out = ensureContrast(c.hex, c.bg, TARGET)
      expect(out).toBe(c.expectHex)
      expect(contrastRatio(out, c.bg)).toBeGreaterThanOrEqual(TARGET)
    })
  }

  it('已达标时原样返回（零改动）', () => {
    expect(ensureContrast('#6e9c8e', BG_DEEP)).toBe('#6e9c8e')
    expect(ensureContrast('#000000', '#ffffff')).toBe('#000000')
  })

  it('推导结果取整后仍达标（无边界跌破）', () => {
    // 扫一批色值，确保取整保险生效：任何输出都必须真达标，而不是「差一点点」
    const samples = ['#c5402e', '#6e9c8e', '#b07a3c', '#5c84a0', '#c9563c', '#8a9a7a', '#d4a574']
    for (const s of samples) {
      for (const bg of [BG_DEEP, BG_LIGHT]) {
        expect(contrastRatio(ensureContrast(s, bg, TARGET), bg)).toBeGreaterThanOrEqual(TARGET)
      }
    }
  })
})
