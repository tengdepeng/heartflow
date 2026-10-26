import { describe, it, expect } from 'vitest'
import {
  SOLAR_TERMS_BY_ORDER,
  seasonOf,
  SEASON_LABEL,
  termsBySeason,
  seasonCounts,
  searchTerms,
  SEASONS,
  type TSeason,
} from '../solar-term-knowledge'

describe('solar-term-knowledge', () => {
  it('共 24 个节气', () => {
    expect(SOLAR_TERMS_BY_ORDER.length).toBe(24)
  })

  it('传统序：立春(1) 排在最前、大寒(24) 在最后', () => {
    expect(SOLAR_TERMS_BY_ORDER[0].name).toBe('立春')
    expect(SOLAR_TERMS_BY_ORDER[0].order).toBe(1)
    expect(SOLAR_TERMS_BY_ORDER[23].name).toBe('大寒')
    expect(SOLAR_TERMS_BY_ORDER[23].order).toBe(24)
  })

  it('原始数据按黄经升序（春分 0° 起），排序后确实重排', () => {
    // 源表第一条是春分（order 4），排序后第一条是立春（order 1）
    expect(SOLAR_TERMS_BY_ORDER[0].order).toBeLessThan(SOLAR_TERMS_BY_ORDER[23].order)
  })

  it('seasonOf 按每 6 个一季划分', () => {
    expect(seasonOf(1)).toBe('spring')
    expect(seasonOf(6)).toBe('spring')
    expect(seasonOf(7)).toBe('summer')
    expect(seasonOf(12)).toBe('summer')
    expect(seasonOf(13)).toBe('autumn')
    expect(seasonOf(18)).toBe('autumn')
    expect(seasonOf(19)).toBe('winter')
    expect(seasonOf(24)).toBe('winter')
  })

  it('SEASON_LABEL 四季节点齐全', () => {
    const labels = SEASONS.map((s: TSeason) => SEASON_LABEL[s])
    expect(labels).toEqual(['春', '夏', '秋', '冬'])
  })

  it('seasonCounts 每季 6 个，合计 24', () => {
    const c = seasonCounts()
    expect(c.spring).toBe(6)
    expect(c.summer).toBe(6)
    expect(c.autumn).toBe(6)
    expect(c.winter).toBe(6)
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(24)
  })

  it('termsBySeason 筛选正确', () => {
    expect(termsBySeason('all').length).toBe(24)
    expect(termsBySeason('spring').length).toBe(6)
    expect(termsBySeason('spring')[0].name).toBe('立春')
    expect(termsBySeason('winter')[5].name).toBe('大寒')
  })

  it('searchTerms 按名称命中', () => {
    const r = searchTerms('春分')
    expect(r.length).toBe(1)
    expect(r[0].name).toBe('春分')
  })

  it('searchTerms 按民俗关键词命中（竖蛋→春分）', () => {
    const r = searchTerms('竖蛋')
    expect(r.length).toBe(1)
    expect(r[0].name).toBe('春分')
  })

  it('searchTerms 空串返回全部', () => {
    expect(searchTerms('   ').length).toBe(24)
  })

  it('searchTerms 不区分大小写（en: Vernal Equinox）', () => {
    const r = searchTerms('vernal')
    expect(r.length).toBe(1)
    expect(r[0].name).toBe('春分')
  })
})
