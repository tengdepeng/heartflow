import { describe, it, expect } from 'vitest'
import {
  CHART_PALETTE_SCHEMES,
  DEFAULT_CHART_PALETTE,
  DEFAULT_CUSTOM_COLORS,
  cssColorToHex,
  derivePaletteFromAnchors,
  normalizeHex,
  resolveChartPalette,
} from '../chart-palette'

describe('chart-palette', () => {
  it('默认配色与原暖金逐字节一致，零行为变化', () => {
    expect(DEFAULT_CHART_PALETTE).toEqual([
      '#d4a574', '#e87030', '#80b8d0', '#8a9a7a', '#f0c040', '#c46a5a', '#9080b8', '#5ab8a0',
    ])
    expect(resolveChartPalette('default')).toEqual(DEFAULT_CHART_PALETTE)
  })

  it('提供 7 套方案，预设配色均为 8 色且锚点生效', () => {
    expect(CHART_PALETTE_SCHEMES.map((s) => s.key)).toEqual([
      'default', 'theme', 'vermilion', 'jade', 'gold', 'moon', 'custom',
    ])
    for (const key of ['vermilion', 'jade', 'gold', 'moon'] as const) {
      const pal = resolveChartPalette(key)
      expect(pal).toHaveLength(8)
      expect(pal.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
      expect(new Set(pal).size).toBeGreaterThanOrEqual(7)
    }
  })

  it('自定义三色与跟随主题都从锚点派生', () => {
    const custom = resolveChartPalette('custom', {
      custom: { primary: '#112233', secondary: '#445566', accent: '#778899' },
    })
    expect(custom[0]).toBe('#112233')
    expect(custom[2]).toBe('#445566')
    expect(custom[4]).toBe('#778899')
    const themed = resolveChartPalette('theme', { accent: '#aabbcc' })
    expect(themed[0]).toBe('#aabbcc')
    expect(themed).toHaveLength(8)
  })

  it('脏色值回退，rgb() 与短 hex 可归一化', () => {
    expect(normalizeHex('#abc', '#d4a574')).toBe('#aabbcc')
    expect(normalizeHex('rgb(212, 165, 116)', '#000000')).toBe('#d4a574')
    expect(normalizeHex('not-a-color', '#d4a574')).toBe('#d4a574')
    expect(cssColorToHex('', '#d4a574')).toBe('#d4a574')
    expect(derivePaletteFromAnchors([])[0]).toBe(DEFAULT_CUSTOM_COLORS.primary)
  })
})
