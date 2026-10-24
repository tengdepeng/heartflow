import { describe, it, expect } from 'vitest'
import { motifOfSeason, seasonalMoodOf } from '../seasonal-mood'
import type { TMotif } from '../seasonal-mood'

describe('motifOfSeason', () => {
  it('maps each season to its motif', () => {
    expect(motifOfSeason('spring')).toBe('bamboo')
    expect(motifOfSeason('summer')).toBe('lotus')
    expect(motifOfSeason('autumn')).toBe('withered')
    expect(motifOfSeason('winter')).toBe('moon')
  })
})

describe('seasonalMoodOf', () => {
  const d = new Date(2026, 9, 24) // 固定日，避免依赖运行时刻

  it('fixed palette uses palette accent (ignores seasonal color)', () => {
    expect(seasonalMoodOf(d, 'vermilion').accent).toBe('#c5402e')
    expect(seasonalMoodOf(d, 'vermilion').accentRgb).toBe('197, 64, 46')
    expect(seasonalMoodOf(d, 'jade').accent).toBe('#6e9c8e')
    expect(seasonalMoodOf(d, 'gold').accent).toBe('#b07a3c')
    expect(seasonalMoodOf(d, 'moon').accent).toBe('#5c84a0')
  })

  it('"season" palette falls back to seasonal theme accent', () => {
    const m = seasonalMoodOf(d, 'season')
    expect(m.accent).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(m.accentRgb).toMatch(/^\d+, \d+, \d+$/)
    expect(['bamboo', 'lotus', 'withered', 'moon']).toContain(m.motif as TMotif)
    expect(m.palette).toBe('season')
  })

  it('unknown palette is treated as seasonal (never null)', () => {
    const m = seasonalMoodOf(d, 'nope')
    expect(m.accent).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(m.accentRgb).toMatch(/^\d+, \d+, \d+$/)
    expect(m.palette).toBe('nope')
  })

  it('returns a complete mood payload', () => {
    const m = seasonalMoodOf(d, 'jade')
    expect(m).toHaveProperty('season')
    expect(m).toHaveProperty('seasonLabel')
    expect(m).toHaveProperty('motif')
    expect(m).toHaveProperty('fromTerm')
  })
})
