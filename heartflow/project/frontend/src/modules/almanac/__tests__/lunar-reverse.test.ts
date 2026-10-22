import { describe, it, expect } from 'vitest'
import { lunarToSolarDate, toLunarDate, lunarMonthLastDay, monthDays } from '../lunar'

function key(d: Date | null): string {
  if (!d) return 'NULL'
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

describe('lunarToSolarDate 反向推算', () => {
  it('正月初一 = 春节：2024-02-10 / 2025-01-29 / 2026-02-17', () => {
    expect(key(lunarToSolarDate(2024, 1, 1))).toBe('2024-02-10')
    expect(key(lunarToSolarDate(2025, 1, 1))).toBe('2025-01-29')
    expect(key(lunarToSolarDate(2026, 1, 1))).toBe('2026-02-17')
  })

  it('与 toLunarDate 严格互逆（1900-2100 全范围抽样）', () => {
    let checked = 0
    for (let y = 1900; y <= 2100; y += 1) {
      for (const [m, d] of [[1, 1], [5, 5], [8, 15], [12, 30]] as const) {
        // 只在目标日确实存在时才验（腊月可能只有 29 天）
        if (d > monthDays(y, m)) continue
        const solar = lunarToSolarDate(y, m, d)
        expect(solar).not.toBeNull()
        if (!solar) continue
        const back = toLunarDate(solar)
        expect(back).not.toBeNull()
        expect(back!.year).toBe(y)
        expect(back!.month).toBe(m)
        expect(back!.day).toBe(d)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(700)
  })

  it('同一农历日的公历日必须随年份漂移（而非固定公历日）', () => {
    // 春节公历日在 1/21 ~ 2/21 之间浮动；若实现退化成「固定公历日」这三条会相同
    const keys = [2023, 2024, 2025, 2026, 2027].map((y) => key(lunarToSolarDate(y, 1, 1)))
    expect(new Set(keys).size).toBe(5)
  })

  it('端午（五月初五）公历日在 5 月下旬至 6 月下旬浮动', () => {
    const keys = [2024, 2025, 2026].map((y) => key(lunarToSolarDate(y, 5, 5)))
    for (const k of keys) {
      const m = Number(k.slice(5, 7))
      expect(m === 5 || m === 6).toBe(true)
    }
    expect(new Set(keys).size).toBe(3)
  })

  it('越界与不存在的日期返回 null（不溢出到下月冒充）', () => {
    expect(lunarToSolarDate(2024, 13, 1)).toBeNull()
    expect(lunarToSolarDate(2024, 1, 0)).toBeNull()
    expect(lunarToSolarDate(2024, 1, 31)).toBeNull()
    expect(lunarToSolarDate(1899, 1, 1)).toBeNull()
    expect(lunarToSolarDate(2101, 1, 1)).toBeNull()
  })

  it('不存在的闰月返回 null（2024 年无闰月）', () => {
    // 2024 年闰月为 0（无闰月）→ 任何 isLeap 请求都应落空
    expect(lunarToSolarDate(2024, 2, 1, true)).toBeNull()
  })

  it('真实闰月（2023 年闰二月）可反查且与正向互逆', () => {
    const solar = lunarToSolarDate(2023, 2, 1, true)
    expect(solar).not.toBeNull()
    const back = toLunarDate(solar!)
    expect(back!.isLeapMonth).toBe(true)
    expect(back!.month).toBe(2)
    expect(back!.day).toBe(1)
  })
})

describe('lunarMonthLastDay（供「除夕」这类按月长定义的节日）', () => {
  it('返回该月最后一天日号（29 或 30）', () => {
    expect(lunarMonthLastDay(2024, 1)).toBe(monthDays(2024, 1))
    expect(lunarMonthLastDay(2024, 12)).toBe(monthDays(2024, 12))
  })

  it('除夕 = 腊月最后一天 = 次年正月初一前一天', () => {
    for (const y of [2024, 2025, 2026]) {
      const lastDay = lunarMonthLastDay(y, 12)
      const chuxi = lunarToSolarDate(y, 12, lastDay)!
      const nextNY = lunarToSolarDate(y + 1, 1, 1)!
      const diff = Math.round((nextNY.getTime() - chuxi.getTime()) / 86400000)
      expect(diff).toBe(1)
    }
  })
})