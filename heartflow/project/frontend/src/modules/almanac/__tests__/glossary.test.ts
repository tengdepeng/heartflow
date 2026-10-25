import { describe, it, expect } from 'vitest'
import { glossaryEntries, searchGlossary, filterByCategory, categoryCounts, CATEGORY_LABEL } from '../glossary'
import { SHENSHA_EXPLAIN } from '../explain-data'

describe('glossaryEntries', () => {
  const entries = glossaryEntries()

  it('aggregates the 356 entries that actually carry an explanation', () => {
    expect(entries).toHaveLength(356)
  })

  it('never hands out an entry with empty text (no blank cards on screen)', () => {
    for (const e of entries) expect(e.text.trim().length).toBeGreaterThan(0)
  })

  it('drops the 9 empty shensha entries out of the 201-entry source table', () => {
    const srcKeys = Object.keys(SHENSHA_EXPLAIN)
    const srcEmpty = srcKeys.filter((k) => !SHENSHA_EXPLAIN[k].trim())
    expect(srcKeys.length).toBe(201)
    expect(srcEmpty.length).toBe(9)
    expect(entries.filter((e) => e.category === 'shensha')).toHaveLength(192)
  })

  it('counts every category truthfully (only entries with text)', () => {
    const c = categoryCounts(entries)
    expect(c.building).toBe(12)
    expect(c.god).toBe(12)
    expect(c.nayin).toBe(30)
    expect(c.mansion).toBe(28)
    expect(c.pengzu).toBe(22)
    expect(c.taishen).toBe(60)
    expect(c.shensha).toBe(192)
  })

  it('gives every entry a category label', () => {
    for (const e of entries) expect(CATEGORY_LABEL[e.category]).toBeTruthy()
  })
})

describe('searchGlossary', () => {
  const entries = glossaryEntries()

  it('empty query means "show everything", not "show nothing"', () => {
    expect(searchGlossary(entries, '').length).toBe(356)
    expect(searchGlossary(entries, '   ').length).toBe(356)
  })

  it('matches on term name', () => {
    const hit = searchGlossary(entries, '青龙')
    expect(hit.some((e) => e.term === '青龙')).toBe(true)
  })

  it('matches on explanation text too', () => {
    const hit = searchGlossary(entries, '胎神')
    expect(hit.length).toBeGreaterThan(0)
  })

  it('returns nothing for a nonsense query', () => {
    expect(searchGlossary(entries, 'zzz-不存在的术语').length).toBe(0)
  })
})

describe('filterByCategory', () => {
  const entries = glossaryEntries()

  it('empty category list means all', () => {
    expect(filterByCategory(entries, []).length).toBe(356)
  })

  it('narrows to one category', () => {
    const nayin = filterByCategory(entries, ['nayin'])
    expect(nayin).toHaveLength(30)
    expect(nayin.every((e) => e.category === 'nayin')).toBe(true)
  })
})
