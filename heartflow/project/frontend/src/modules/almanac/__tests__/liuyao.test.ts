// 六爻起卦单测：结构完整 + 动爻唯一 + 纳甲六亲六神齐全 + 确定性
import { describe, it, expect, vi } from 'vitest'
import { liuyaoOf, palaceOf } from '../liuyao'

/** 八卦三爻（测试内局部表，避免依赖模块私有常量） */
const Y: Record<string, readonly [number, number, number]> = {
  乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0],
  巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0],
}
const lines = (upper: string, lower: string): number[] => [...Y[lower]!, ...Y[upper]!]

describe('六爻（liuyaoOf）', () => {
  const samples = [
    new Date(2026, 0, 15, 8, 30),
    new Date(2026, 5, 8, 15, 20),
    new Date(2026, 10, 26, 11, 5),
  ]

  it('六爻自初至上齐全，动爻唯一', () => {
    for (const d of samples) {
      const c = liuyaoOf(d)
      expect(c.yao).toHaveLength(6)
      expect(c.yao.map((y) => y.n)).toEqual([1, 2, 3, 4, 5, 6])
      expect(c.yao.filter((y) => y.moving)).toHaveLength(1)
      expect(c.yao.find((y) => y.moving)?.n).toBe(c.movingAt)
    }
  })

  it('每爻纳甲/六亲/六神齐全，六亲取值合法', () => {
    const c = liuyaoOf(samples[0]!)
    for (const y of c.yao) {
      expect(y.naJia).toMatch(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/)
      expect(['父母', '兄弟', '子孙', '妻财', '官鬼']).toContain(y.sixQin)
      expect(['青龙', '朱雀', '勾陈', '腾蛇', '白虎', '玄武']).toContain(y.sixGod)
    }
  })

  it('世应各一，且相隔三爻', () => {
    for (const d of samples) {
      const c = liuyaoOf(d)
      const w = c.yao.find((y) => y.world)!.n
      const r = c.yao.find((y) => y.response)!.n
      expect(w).toBeGreaterThan(0)
      expect(((w - r + 6) % 6)).toBe(3)
    }
  })

  it('本卦/变卦有名称，动爻使卦发生变化', () => {
    for (const d of samples) {
      const c = liuyaoOf(d)
      expect(c.benGua).toBeTruthy()
      expect(c.bianGua).toBeTruthy()
      expect(c.benGua).not.toBe(c.bianGua)
    }
  })

  it('京房八宫推衍：乾宫本宫/一世~五世/游魂/归魂序列与世应正确', () => {
    // 《京房易传》乾宫八卦：乾为天、天风姤、天山遁、天地否、风地观、山地剥、火地晋、火天大有
    const cases: Array<[string, string, string, number, number]> = [
      ['乾', '乾', '本宫', 6, 3],
      ['乾', '巽', '1世', 1, 4],
      ['乾', '艮', '2世', 2, 5],
      ['乾', '坤', '3世', 3, 6],
      ['巽', '坤', '4世', 4, 1],
      ['艮', '坤', '5世', 5, 2],
      ['离', '坤', '游魂', 4, 1],
      ['离', '乾', '归魂', 3, 6],
    ]
    for (const [u, l, type, shi, ying] of cases) {
      expect(palaceOf(lines(u, l))).toMatchObject({ palace: '乾', element: '金', type, shi, ying })
    }
  })

  it('京房纳甲：下三爻用下卦、上三爻用上卦（旧实现六爻全用下卦）', () => {
    const stemByGua: Record<string, string> = {
      乾: '甲', 坤: '乙', 震: '庚', 巽: '辛', 坎: '戊', 离: '己', 艮: '丙', 兑: '丁',
    }
    for (const d of samples) {
      const c = liuyaoOf(d)
      for (const y of c.yao.slice(0, 3)) expect(y.naJia[0]).toBe(stemByGua[c.lower])
      for (const y of c.yao.slice(3)) expect(y.naJia[0]).toBe(stemByGua[c.upper])
    }
  })

  it('确定性 + 口径如实标注', () => {
    expect(liuyaoOf(samples[1]!)).toEqual(liuyaoOf(samples[1]!))
    const notes = liuyaoOf(samples[0]!).notes.join('')
    expect(notes).toContain('梅花易数')
    expect(notes).toContain('不判吉凶')
  })

  it('起卦只由传入时刻决定：系统时间变化不得改变农历月日', () => {
    const target = new Date(2026, 10, 26, 11, 5)
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(2026, 0, 15, 8, 30))
      const a = liuyaoOf(target)
      vi.setSystemTime(new Date(2026, 5, 8, 15, 20))
      const b = liuyaoOf(target)
      // 修复前农历取 todayLunar()，随系统时间漂移 ⇒ 两条卦不同
      expect(a).toEqual(b)
      expect(a.date).toEqual(target)
    } finally {
      vi.useRealTimers()
    }
  })
})
