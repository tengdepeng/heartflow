// D1：滤镜强度（逐函数缩放）+ 覆盖度归一 + CSS filter 白名单（纯函数层，零 DOM）
import { describe, expect, it } from 'vitest'
import type { IPhotoImageEdit } from '../../../modules/anchor/photo-diary'
import {
  DEFAULT_ADJUST,
  editToCssFilter,
  isEditEmpty,
  normalizeEdit,
  normalizeFilterBlend,
  normalizeFilterIntensity,
  parseCssFilter,
  scaleCssFilter,
  setAdjust,
  setFilterBlend,
  setFilterIntensity,
  validateCssFilter,
} from '../photo-edit'

const NONE: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

describe('parseCssFilter 严格解析（fail-closed）', () => {
  it('合法串拆成函数 + 数值参数（含 deg / px 单位）', () => {
    expect(parseCssFilter('grayscale(1)')).toEqual([{ fn: 'grayscale', args: [1], units: [''] }])
    expect(parseCssFilter('sepia(0.35) saturate(1.15)')).toEqual([
      { fn: 'sepia', args: [0.35], units: [''] },
      { fn: 'saturate', args: [1.15], units: [''] },
    ])
    expect(parseCssFilter('hue-rotate(-12deg) blur(4px)')).toEqual([
      { fn: 'hue-rotate', args: [-12], units: ['deg'] },
      { fn: 'blur', args: [4], units: ['px'] },
    ])
  })

  it('none / 空串解析为空数组', () => {
    expect(parseCssFilter('none')).toEqual([])
    expect(parseCssFilter('')).toEqual([])
  })

  it('未知函数、url、expression、分号、括号不平衡、越界一律拒绝', () => {
    for (const evil of [
      'url(javascript:alert(1))',
      'expression(alert(1))',
      'grayscale(1); background:red',
      'grayscale(1',
      'grayscale(2)',
      'hue-rotate(12)',
      'bogus(1)',
      '<script> x',
    ]) {
      expect(parseCssFilter(evil)).toEqual([])
    }
  })
})

describe('validateCssFilter 白名单', () => {
  it('列举的函数 + 合法数值通过；none 通过', () => {
    expect(validateCssFilter('none')).toBe(true)
    expect(validateCssFilter('grayscale(1) sepia(0.35) saturate(1.15)')).toBe(true)
    expect(validateCssFilter('brightness(1.12) contrast(1.03)')).toBe(true)
    expect(validateCssFilter('hue-rotate(-12deg) blur(2px) invert(0.4) opacity(0.8)')).toBe(true)
  })

  it('恶意串与原型键一律拒绝（fail-closed）', () => {
    for (const evil of [
      '', 'toString', 'constructor', '__proto__', 'valueOf', 'hasOwnProperty',
      'url(http://evil)', 'expression(1)', 'grayscale(1);url(x)', 'grayscale(1',
      'grayscale(-1)', 'blur(-3px)', 'hue-rotate(400deg)', 'DROP_SHADOW(1px)',
    ]) {
      expect(validateCssFilter(evil)).toBe(false)
    }
    expect(validateCssFilter(null)).toBe(false)
    expect(validateCssFilter(123)).toBe(false)
  })
})

describe('scaleCssFilter 逐函数缩放边界 0 / 0.5 / 1', () => {
  it('intensity=1 原样返回（逐字节一致）', () => {
    expect(scaleCssFilter('grayscale(1) sepia(0.35)', 1)).toBe('grayscale(1) sepia(0.35)')
    expect(scaleCssFilter('none', 1)).toBe('none')
  })

  it('intensity=0 全部回到中性值', () => {
    expect(scaleCssFilter('grayscale(1)', 0)).toBe('grayscale(0)')
    expect(scaleCssFilter('sepia(0.35)', 0)).toBe('sepia(0)')
    expect(scaleCssFilter('saturate(1.15)', 0)).toBe('saturate(1)')
    expect(scaleCssFilter('hue-rotate(-12deg)', 0)).toBe('hue-rotate(0deg)')
    expect(scaleCssFilter('brightness(1.12)', 0)).toBe('brightness(1)')
    expect(scaleCssFilter('contrast(1.03)', 0)).toBe('contrast(1)')
    expect(scaleCssFilter('blur(4px)', 0)).toBe('blur(0px)')
    expect(scaleCssFilter('invert(0.4)', 0)).toBe('invert(0)')
    expect(scaleCssFilter('opacity(0.8)', 0)).toBe('opacity(1)')
  })

  it('intensity=0.5 线性折半，单位保留', () => {
    expect(scaleCssFilter('grayscale(1)', 0.5)).toBe('grayscale(0.5)')
    expect(scaleCssFilter('sepia(0.35)', 0.5)).toBe('sepia(0.175)')
    expect(scaleCssFilter('saturate(1.15)', 0.5)).toBe('saturate(1.075)')
    expect(scaleCssFilter('hue-rotate(-12deg)', 0.5)).toBe('hue-rotate(-6deg)')
  })

  it('无法解析的串原样返回（fail-safe，不破坏旧数据）', () => {
    expect(scaleCssFilter('url(http://evil)', 0.3)).toBe('url(http://evil)')
  })
})

describe('强度 / 覆盖度归一与可逆性', () => {
  it('归一：0~1 clamp，非法回默认 1', () => {
    expect(normalizeFilterIntensity(0.5)).toBe(0.5)
    expect(normalizeFilterIntensity(-2)).toBe(0)
    expect(normalizeFilterIntensity(9)).toBe(1)
    expect(normalizeFilterIntensity('x')).toBe(1)
    expect(normalizeFilterBlend(0.3)).toBe(0.3)
    expect(normalizeFilterBlend(NaN)).toBe(1)
    expect(normalizeFilterBlend(1.2)).toBe(1)
  })

  it('setFilterIntensity / setFilterBlend：中性即删字段，完全可逆', () => {
    const half = setFilterIntensity(NONE, 0.5)
    expect(half.filterIntensity).toBe(0.5)
    expect(setFilterIntensity(half, 1).filterIntensity).toBeUndefined()
    expect(setFilterIntensity(half, 1)).toEqual(NONE)

    const third = setFilterBlend(NONE, 0.3)
    expect(third.filterBlend).toBe(0.3)
    expect(setFilterBlend(third, 1)).toEqual(NONE)
  })
})

describe('normalizeEdit / isEditEmpty 纳入新字段', () => {
  it('neutral 归一后删除字段，非中性保留', () => {
    expect(normalizeEdit({ ...NONE, filterIntensity: 1, filterBlend: 1 })).toEqual(NONE)
    const e = normalizeEdit({ ...NONE, filterIntensity: 0.5, filterBlend: 0.3 })
    expect(e.filterIntensity).toBe(0.5)
    expect(e.filterBlend).toBe(0.3)
  })

  it('isEditEmpty 把两个新字段纳入判定', () => {
    expect(isEditEmpty(NONE)).toBe(true)
    expect(isEditEmpty(setFilterIntensity(NONE, 0.5))).toBe(false)
    expect(isEditEmpty(setFilterBlend(NONE, 0.3))).toBe(false)
    expect(isEditEmpty({ ...NONE, filterIntensity: 1, filterBlend: 1 })).toBe(true)
  })

  it('自定义 id 合法（u_ 前缀）保留，非法 id 归 none', () => {
    expect(normalizeEdit({ ...NONE, filter: 'u_custom1' }).filter).toBe('u_custom1')
    expect(normalizeEdit({ ...NONE, filter: 'toString' }).filter).toBe('none')
  })
})

describe('editToCssFilter 中性态零变化 + 消费强度', () => {
  it('旧数据（无新字段）输出与 D2/D3 逐字节一致', () => {
    expect(editToCssFilter(NONE)).toBe('none')
    const adjusted = setAdjust(NONE, { brightness: 1.1, contrast: 1.2, saturate: 0.8, exposure: 1.1, temperature: 0.5 })
    const f = editToCssFilter(adjusted)
    expect(f).toBe('brightness(1.21) contrast(1.2) saturate(0.8) sepia(0.2) hue-rotate(6deg)')
    expect(editToCssFilter({ ...adjusted, filterIntensity: 1, filterBlend: 1 })).toBe(f)
  })

  it('强度缩放整条合成串；filterBlend 不改 filter 字符串', () => {
    const base = setAdjust(NONE, { ...DEFAULT_ADJUST, saturate: 1.2 })
    const full = editToCssFilter(base)
    const half = editToCssFilter({ ...base, filterIntensity: 0.5 })
    expect(half).not.toBe(full)
    expect(half).toContain('saturate(1.1)')
    const blended = editToCssFilter({ ...base, filterBlend: 0.2 })
    expect(blended).toBe(full)
  })

  it('自定义预设 css 经参数注入，未注入或非法时归 none', () => {
    const e: IPhotoImageEdit = { ...NONE, filter: 'u_warm' }
    expect(editToCssFilter(e, { u_warm: 'sepia(0.4)' })).toBe('sepia(0.4) brightness(1) contrast(1) saturate(1)')
    expect(editToCssFilter(e)).toBe('none')
    expect(editToCssFilter(e, { u_warm: 'url(http://evil)' })).toBe('none')
  })
})
