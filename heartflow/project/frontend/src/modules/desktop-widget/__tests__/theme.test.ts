// 系统桌面小组件配色三级级联：L1 全局 → L2 部件 → L3 独立，脏数据 fail-soft
import { describe, it, expect, beforeEach } from 'vitest'
import { storage } from '../../../engine/storage'
import {
  NATIVE_WIDGET_THEME_KEY,
  clearNativeWidgetPatch,
  readNativeWidgetPatch,
  resolveNativeWidgetTheme,
  textOn,
  writeNativeWidgetPatch,
} from '../theme'

const WIDGETS_KEY = 'hf:touchpoints:widgets'

function seedWidgetTheme(theme: { accent?: string; bg?: string; alpha?: number }): void {
  storage.setKV(WIDGETS_KEY, JSON.stringify([{ id: 'w1', type: 'quote', theme }]))
}

describe('系统小组件配色三级级联', () => {
  beforeEach(() => {
    clearNativeWidgetPatch()
    storage.setKV(WIDGETS_KEY, '[]')
  })

  it('无自定义时回退到默认深底配色', () => {
    const t = resolveNativeWidgetTheme()
    expect(t.bg).toMatch(/^#[0-9a-f]{6}$/i)
    expect(t.accent).toMatch(/^#[0-9a-f]{6}$/i)
    expect(t.text).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('L1 全局主题色读取 :root CSS 变量（风格包/环境编辑器来源）', () => {
    const root = document.documentElement
    const prevAccent = root.style.getPropertyValue('--accent')
    const prevBg = root.style.getPropertyValue('--bg-primary')
    try {
      root.style.setProperty('--accent', '#3a6ea5')
      root.style.setProperty('--bg-primary', '#f2ede4')
      const t = resolveNativeWidgetTheme()
      expect(t.accent).toBe('#3a6ea5')
      expect(t.bg).toBe('#f2ede4')
      expect(t.text).toBe('#1f1b16') // 浅底自动近墨
    } finally {
      root.style.setProperty('--accent', prevAccent)
      root.style.setProperty('--bg-primary', prevBg)
    }
  })

  it('L2 部件主题覆盖全局（accent + bg）', () => {
    seedWidgetTheme({ accent: '#6b9fc4', bg: '#1d2b2e' })
    const t = resolveNativeWidgetTheme()
    expect(t.accent).toBe('#6b9fc4')
    expect(t.bg).toBe('#1d2b2e')
    expect(t.text).toBe('#e8e8ed') // 深底自动推导暖白
  })

  it('L3 独立配色覆盖 L2，且缺字段时沿用下一级', () => {
    seedWidgetTheme({ accent: '#6b9fc4', bg: '#1d2b2e' })
    writeNativeWidgetPatch({ accent: '#c46a5a' })
    const t = resolveNativeWidgetTheme()
    expect(t.accent).toBe('#c46a5a') // L3 胜出
    expect(t.bg).toBe('#1d2b2e') // L3 未指定 → 沿用 L2
  })

  it('独立指定浅背景时正文自动翻近墨（对比度优先）', () => {
    writeNativeWidgetPatch({ bg: '#f2ede4' })
    const t = resolveNativeWidgetTheme()
    expect(t.bg).toBe('#f2ede4')
    expect(t.text).toBe('#1f1b16')
  })

  it('独立指定 text 时尊重用户选择，不再自动推导', () => {
    writeNativeWidgetPatch({ bg: '#f2ede4', text: '#123456' })
    expect(resolveNativeWidgetTheme().text).toBe('#123456')
  })

  it('脏存储 fail-soft：非法 hex / 非对象 / 数组都不污染结果', () => {
    storage.setKV(NATIVE_WIDGET_THEME_KEY, { bg: 'javascript:alert(1)', accent: 123 })
    expect(readNativeWidgetPatch()).toEqual({})
    expect(resolveNativeWidgetTheme().accent).toMatch(/^#[0-9a-f]{6}$/i)

    storage.setKV(NATIVE_WIDGET_THEME_KEY, ['oops'])
    expect(readNativeWidgetPatch()).toEqual({})

    storage.setKV(WIDGETS_KEY, '{bad json')
    expect(resolveNativeWidgetTheme().bg).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('原生卡片默认半透明，L2 显式透明与 L3 独立覆盖依次生效', () => {
    expect(resolveNativeWidgetTheme().alpha).toBe(0.74)

    seedWidgetTheme({ alpha: 0.5 })
    expect(resolveNativeWidgetTheme().alpha).toBe(0.5)

    writeNativeWidgetPatch({ alpha: 1 })
    expect(resolveNativeWidgetTheme().alpha).toBe(1)

    // 非法 alpha 不污染：回到 L2
    storage.setKV(NATIVE_WIDGET_THEME_KEY, { alpha: -3 })
    expect(resolveNativeWidgetTheme().alpha).toBe(0.5)
  })

  it('textOn 深/浅背景推导稳定', () => {
    expect(textOn('#181e30')).toBe('#e8e8ed')
    expect(textOn('#ffffff')).toBe('#1f1b16')
    expect(textOn('')).toBe('#e8e8ed')
  })

  it('清除独立配色后回到 L2', () => {
    seedWidgetTheme({ accent: '#5ab8a0' })
    writeNativeWidgetPatch({ accent: '#c46a5a' })
    expect(resolveNativeWidgetTheme().accent).toBe('#c46a5a')
    clearNativeWidgetPatch()
    expect(resolveNativeWidgetTheme().accent).toBe('#5ab8a0')
  })

  describe('柔光玻璃下发（ui:soft-glass-on）', () => {
    const SG_KEY = 'ui:soft-glass-on'
    beforeEach(() => storage.setKV(SG_KEY, false))

    it('默认关时不下发 softGlass（旧包体零行为变化）', () => {
      expect(resolveNativeWidgetTheme().softGlass).toBeUndefined()
    })

    it('开启后 tint 取三级级联后的实际 accent，sheen 按明度自适应', () => {
      storage.setKV(SG_KEY, true)
      writeNativeWidgetPatch({ accent: '#d4a15a' })
      const sg = resolveNativeWidgetTheme().softGlass!
      expect(sg.enabled).toBe(true)
      expect(sg.tint).toEqual([0xd4, 0xa1, 0x5a])
      // lum≈0.674 → sheen=0.75-0.674*0.5≈0.413
      expect(sg.sheen).toBeGreaterThan(0.25)
      expect(sg.sheen).toBeLessThan(0.75)
    })

    it('亮环境 sheen 更低、暗环境更高（压反射/提反射）', () => {
      storage.setKV(SG_KEY, true)
      writeNativeWidgetPatch({ accent: '#ffffff' })
      const bright = resolveNativeWidgetTheme().softGlass!.sheen
      writeNativeWidgetPatch({ accent: '#222222' })
      const dark = resolveNativeWidgetTheme().softGlass!.sheen
      expect(bright).toBeLessThan(dark)
      expect(bright).toBeGreaterThanOrEqual(0.25)
      expect(dark).toBeLessThanOrEqual(0.75)
    })
  })
})
