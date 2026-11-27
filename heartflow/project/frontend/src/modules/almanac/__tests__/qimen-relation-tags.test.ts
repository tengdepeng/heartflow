import { describe, expect, it } from 'vitest'
import { qimenOf, relationTagsOf, type QimenRelations } from '../qimen'

/** 构造全真/全假关系量，验证标签与字段一一对应（不依赖具体日期） */
function rel(overrides: Partial<QimenRelations> = {}): QimenRelations {
  return {
    heavenEarth: null, isFuyin: false, starPalace: null, gatePalace: null,
    isGatePo: false, isGateZhi: false, isXunkong: false, isYima: false,
    heavenStemTomb: false, isJixing: false,
    ...overrides,
  }
}

describe('奇门关系量角标口径（面板/壁纸共享 · TDD 红灯）', () => {
  it('未实现共享函数时红灯：导出必须是函数', () => {
    expect(typeof relationTagsOf).toBe('function')
  })

  it('七类客观关系量各自出标签，顺序稳定', () => {
    const all = rel({
      isFuyin: true, isGatePo: false, isGateZhi: true, isXunkong: true,
      isYima: true, heavenStemTomb: true, isJixing: true,
    })
    const tags = relationTagsOf(all)
    expect(tags).toEqual(['伏吟', '门制', '空亡', '驿马', '入墓', '击刑'])
    expect(relationTagsOf(rel({ isGatePo: true }))).toEqual(['门迫'])
    expect(relationTagsOf(rel())).toEqual([])
  })

  it('门迫与门制互斥：不可同宫双标', () => {
    const both = rel({ isGatePo: true, isGateZhi: true })
    const tags = relationTagsOf(both)
    expect(tags.includes('门迫') && tags.includes('门制')).toBe(false)
  })

  it('真实盘九宫：标签集合与 relations 字段逐宫一致，中宫恒无空亡/伏吟角标', () => {
    for (let h = 0; h < 24; h += 3) {
      const q = qimenOf(new Date(2026, 10, 27, h, 0, 0))
      for (const c of q.cells) {
        const tags = relationTagsOf(c.relations)
        const r = c.relations
        expect(tags.includes('伏吟')).toBe(r.isFuyin)
        expect(tags.includes('门迫')).toBe(r.isGatePo)
        expect(tags.includes('门制')).toBe(r.isGateZhi)
        expect(tags.includes('空亡')).toBe(r.isXunkong)
        expect(tags.includes('驿马')).toBe(r.isYima)
        expect(tags.includes('入墓')).toBe(r.heavenStemTomb)
        expect(tags.includes('击刑')).toBe(r.isJixing)
        if (c.n === 5) {
          expect(tags.includes('空亡')).toBe(false)
          expect(tags.includes('伏吟')).toBe(false)
        }
      }
    }
  })
})
