// ============================================================
// 黄历月历 · 数据装配测试
//
// 判别力：断言锚定**外部权威基准**（HKO 官方对照表 / 独立春节表），
//        以及「装配层不得改写引擎输出」的一致性约束。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  buildMonthGrid,
  detailOf,
  shiftMonth,
  weekHeaderMondayFirst,
  weekHeaderSundayFirst,
} from '../calendar'
import { almanacOf } from '../index'

describe('月历网格', () => {
  it('固定 6 行 × 7 列 = 42 格', () => {
    const g = buildMonthGrid(2024, 2)
    expect(g).toHaveLength(42)
  })

  it('首格是当月 1 号所在周的周一（周一起始）', () => {
    const g = buildMonthGrid(2024, 2)
    // 2024-02-01 是周四 → 该周周一为 2024-01-29
    expect(g[0].dateKey).toBe('2024-01-29')
    expect(g[0].inMonth).toBe(false)
  })

  it('当月 1 号必然出现在网格中', () => {
    const g = buildMonthGrid(2024, 2)
    const first = g.find((c) => c.inMonth && c.day === 1)
    expect(first).toBeDefined()
    expect(first!.dateKey).toBe('2024-02-01')
  })

  it('网格日期严格连续（相邻差 1 天）', () => {
    const g = buildMonthGrid(2025, 5)
    for (let i = 1; i < g.length; i++) {
      const diff = (g[i].date.getTime() - g[i - 1].date.getTime()) / 86400000
      expect(diff).toBe(1)
    }
  })

  it('装配层不改写引擎输出（干支/值神/建除一致）', () => {
    const g = buildMonthGrid(2024, 2)
    for (const c of g) {
      const a = almanacOf(c.date)
      expect(c.ganzhi).toBe(a.ganzhi)
      expect(c.god).toBe(a.god)
      expect(c.track).toBe(a.track)
      expect(c.auspicious).toBe(a.auspicious)
      expect(c.building).toBe(a.building)
    }
  })

  it('农历在格内可用且初一显示月名（HKO：2024-02-10 为正月初一）', () => {
    const g = buildMonthGrid(2024, 2)
    const cell = g.find((c) => c.dateKey === '2024-02-10')
    expect(cell!.lunarDay).toBe(1)
    expect(cell!.lunarDayLabel).toBe('正月')
    // 非初一显示日名
    const other = g.find((c) => c.dateKey === '2024-02-20')
    expect(other!.lunarDayLabel).not.toMatch(/月$/)
  })

  it('跨年月份（2024-12）含 2025 年日期且 inMonth 标记正确', () => {
    const g = buildMonthGrid(2024, 12)
    const inMonth = g.filter((c) => c.inMonth)
    expect(inMonth).toHaveLength(31)
    expect(inMonth.every((c) => c.date.getFullYear() === 2024 && c.date.getMonth() === 11)).toBe(true)
  })

  it('今天标记唯一', () => {
    const now = new Date()
    const g = buildMonthGrid(now.getFullYear(), now.getMonth() + 1)
    expect(g.filter((c) => c.isToday).length).toBeLessThanOrEqual(1)
  })
})

describe('详情', () => {
  it('与引擎一致且含农历与宜忌（权威算例 2024-02-10）', () => {
    const d = detailOf(new Date(2024, 1, 10, 12))
    const a = almanacOf(new Date(2024, 1, 10, 12))
    expect(d.ganzhi).toBe(a.ganzhi)
    expect(d.god).toBe('金匮')
    expect(d.track).toBe('黄道')
    expect(d.building).toBe('满')
    expect(d.lunar!.label).toBe('甲辰年 正月初一')
    expect(d.yi.length).toBeGreaterThan(0)
    expect(d.ji.length).toBeGreaterThan(0)
    expect(d.summary).toContain('冲狗')
  })

  it('summary 不含评判性断言（宪法：只呈现不评判）', () => {
    for (let i = 1; i <= 28; i++) {
      const d = detailOf(new Date(2024, 1, i, 12))
      const all = d.summary + d.yi.join('') + d.ji.join('')
      expect(all).not.toMatch(/大吉|大凶|吉日|凶日|宜行|忌行/)
    }
  })
})

describe('月份偏移', () => {
  it('跨年正确（上一年 1 月 → 12 月）', () => {
    expect(shiftMonth(2024, 1, -1)).toEqual({ year: 2023, month: 12 })
  })
  it('下一年正确（12 月 → 次年 1 月）', () => {
    expect(shiftMonth(2024, 12, 1)).toEqual({ year: 2025, month: 1 })
  })
  it('同年加减', () => {
    expect(shiftMonth(2024, 6, -1)).toEqual({ year: 2024, month: 5 })
    expect(shiftMonth(2024, 6, 3)).toEqual({ year: 2024, month: 9 })
  })
})

describe('周表头（七曜 + 星期几）', () => {
  it('周一起始与周日起始各 7 项', () => {
    expect(weekHeaderMondayFirst()).toHaveLength(7)
    expect(weekHeaderSundayFirst()).toHaveLength(7)
  })

  it('周一起始：首列为月曜（星期一），末列为日曜（星期日）', () => {
    expect(weekHeaderMondayFirst()[0].luminary).toBe('月曜日')
    expect(weekHeaderMondayFirst()[0].weekday).toBe('（星期一）')
    expect(weekHeaderMondayFirst()[6].luminary).toBe('日曜日')
    expect(weekHeaderMondayFirst()[6].weekday).toBe('（星期日）')
  })

  it('周日起始：首列为日曜（星期日），末列为土曜（星期六）', () => {
    expect(weekHeaderSundayFirst()[0].luminary).toBe('日曜日')
    expect(weekHeaderSundayFirst()[0].weekday).toBe('（星期日）')
    expect(weekHeaderSundayFirst()[6].luminary).toBe('土曜日')
    expect(weekHeaderSundayFirst()[6].weekday).toBe('（星期六）')
  })

  it('七曜全名顺序为 日月火水木金土（周日起始时）', () => {
    expect(weekHeaderSundayFirst().map((h) => h.luminary)).toEqual([
      '日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日',
    ])
  })

  it('七曜与星期严格一一对应（dow 0=周日→日曜）', () => {
    for (const h of weekHeaderSundayFirst()) {
      expect(h.dow).toBeGreaterThanOrEqual(0)
      expect(h.dow).toBeLessThanOrEqual(6)
      expect(h.weekday).toBe(`（星期${'日一二三四五六'[h.dow]}）`)
      expect(h.luminary).toBe(`${'日月火水木金土'[h.dow]}曜日`)
    }
  })

  it('周末标记正确（周六/周日为 isRest）', () => {
    const rest = weekHeaderSundayFirst().filter((h) => h.isRest).map((h) => h.dow)
    expect(rest).toEqual([0, 6])
  })

  it('星期几带中文括号', () => {
    for (const h of weekHeaderSundayFirst()) {
      expect(h.weekday.startsWith('（')).toBe(true)
      expect(h.weekday.endsWith('）')).toBe(true)
    }
  })
})