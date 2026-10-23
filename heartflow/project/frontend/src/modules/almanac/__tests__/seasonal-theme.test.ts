import { describe, it, expect } from 'vitest'
import { seasonalThemeOf, seasonOfTerm } from '../seasonal-theme'

describe('seasonal-theme（包4 · 随令变）', () => {
  it('24 节气全部能映射到四季', () => {
    const all = [
      '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
      '立夏', '小满', '芒种', '夏至', '小暑', '大暑',
      '立秋', '处暑', '白露', '秋分', '寒露', '霜降',
      '立冬', '小雪', '大雪', '冬至', '小寒', '大寒',
    ]
    for (const t of all) {
      expect(seasonOfTerm(t), `${t} 应能定季`).not.toBeNull()
    }
  })

  it('未知/空节气返回 null（交由月份兜底）', () => {
    expect(seasonOfTerm('不存在的节气')).toBeNull()
    expect(seasonOfTerm('')).toBeNull()
    expect(seasonOfTerm(null)).toBeNull()
    expect(seasonOfTerm(undefined)).toBeNull()
  })

  it('四季归属正确', () => {
    expect(seasonOfTerm('立春')).toBe('spring')
    expect(seasonOfTerm('夏至')).toBe('summer')
    expect(seasonOfTerm('霜降')).toBe('autumn')
    expect(seasonOfTerm('冬至')).toBe('winter')
  })

  it('10-24（霜降）判为秋，主色赭金', () => {
    const t = seasonalThemeOf(new Date(2026, 9, 24))
    expect(t.season).toBe('autumn')
    expect(t.accent).toBe('#b07a3c')
    expect(t.accentRgb).toBe('176, 122, 60')
    expect(t.fromTerm).toBe(true)
  })

  it('四季各有明确主色且互不相同', () => {
    const seen = new Set<string>()
    for (const d of [new Date(2026, 3, 10), new Date(2026, 6, 10), new Date(2026, 9, 10), new Date(2026, 0, 10)]) {
      const t = seasonalThemeOf(d)
      expect(t.accent).toMatch(/^#[0-9a-f]{6}$/i)
      expect(t.accentRgb).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/)
      seen.add(t.accent)
    }
    expect(seen.size).toBe(4)
  })

  it('跨年边界（1 月）不返回空，走节气或月份兜底', () => {
    const t = seasonalThemeOf(new Date(2026, 0, 5))
    expect(t.season).toBeTruthy()
    expect(t.accent).toMatch(/^#/)
    // 1 月要么命中冬季节气（小寒/大寒/冬至），要么月份兜底为冬
    expect(t.season).toBe('winter')
  })

  it('常年逐日调用不抛错且恒有值（12 个月 × 每月 1/15 日）', () => {
    for (let m = 0; m < 12; m++) {
      for (const d of [1, 15]) {
        const t = seasonalThemeOf(new Date(2026, m, d))
        expect(t.accent, `${m + 1}月${d}日`).toMatch(/^#[0-9a-f]{6}$/i)
        expect(['spring', 'summer', 'autumn', 'winter']).toContain(t.season)
      }
    }
  })
})
