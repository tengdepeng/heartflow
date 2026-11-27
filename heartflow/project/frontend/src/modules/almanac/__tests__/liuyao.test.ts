// 六爻起卦单测：结构完整 + 动爻唯一 + 纳甲六亲六神齐全 + 确定性
import { describe, it, expect, vi } from 'vitest'
import { liuyaoOf } from '../liuyao'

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
