// ============================================================
// P1-6 · 字源字形演变时间轴（本地示意轮廓 + 文字简述回退）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  buildGlyphTimeline,
  GLYPH_STAGES,
  glyphEvolutionChars,
  hasGlyphEvolution,
} from '../glyph-evolution'
import { loadHanziAll } from '../hanzi-data'

describe('字形演变时间轴', () => {
  it('五阶段顺序固定，代表字均有本地 SVG 轮廓', () => {
    expect(GLYPH_STAGES.map(s => s.label)).toEqual(['甲骨文', '金文', '小篆', '隶书', '楷书'])
    const chars = glyphEvolutionChars()
    expect(chars.length).toBeGreaterThanOrEqual(8)
    for (const c of chars) {
      const tl = buildGlyphTimeline(c)
      expect(tl).toHaveLength(5)
      expect(tl.every(s => s.paths.length > 0)).toBe(true)
    }
  })

  it('代表字覆盖词典已收录字', () => {
    const db = new Set(loadHanziAll().map(e => e.char))
    const chars = glyphEvolutionChars()
    expect(chars.every(c => db.has(c))).toBe(true)
  })

  it('无数据字优雅回退文字简述，不空白不报错', () => {
    expect(hasGlyphEvolution('龘')).toBe(false)
    const tl = buildGlyphTimeline('龘', '象形，古文字简述')
    expect(tl).toHaveLength(5)
    expect(tl.every(s => s.paths.length === 0)).toBe(true)
    expect(tl[0].note).toBe('象形，古文字简述')
    expect(tl[1].note).toBe('暂无图形数据')
    expect(buildGlyphTimeline('龘')[0].note).toContain('暂无')
  })
})
