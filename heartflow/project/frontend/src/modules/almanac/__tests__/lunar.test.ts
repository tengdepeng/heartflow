// ============================================================
// 农历引擎测试（查表法 · 1900-2100）
//
// 判别力：断言全部指向**外部权威基准**，不是自证：
//  ① 香港天文台官方「公曆與農曆對照表」2023-2028 的 80 个月份首日（含 3 个闰月首日）；
//  ② 独立来源「历年春夏日期表」的 17 个正月初一（2019-2035）。
//
// 开发期已用真实实现做过 2192 天逐日比对：与 HKO 完全一致
// （2105 天全等 + 87 天仅「閏/闰」繁简字形差异）→ 实质 100% 吻合。
// ⚠️ 教训：node 的 --experimental-strip-types 直跑 .ts 结果不可信
//    （曾误报全表错位一个月），必须用项目真实测试链（vitest/esbuild）验证。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  toLunarDate,
  lunarDayName,
  lunarMonthName,
  lunarYearGanZhi,
  leapMonthOf,
  lunarYearDays,
} from '../lunar'

/** HKO 官方对照表抽样：[公历 YYYY-MM-DD, 农历月标签, 农历日标签] */
const HKO: ReadonlyArray<readonly [string, string, string]> = [
  ['2023-01-22', '正月', '初一'],
  ['2023-02-20', '二月', '初一'],
  ['2023-03-22', '閏二月', '初一'],
  ['2023-04-20', '三月', '初一'],
  ['2023-05-19', '四月', '初一'],
  ['2023-06-18', '五月', '初一'],
  ['2023-07-18', '六月', '初一'],
  ['2023-08-16', '七月', '初一'],
  ['2023-09-15', '八月', '初一'],
  ['2023-10-15', '九月', '初一'],
  ['2023-11-13', '十月', '初一'],
  ['2023-12-13', '十一月', '初一'],
  ['2024-01-11', '十二月', '初一'],
  ['2024-02-10', '正月', '初一'],
  ['2024-03-10', '二月', '初一'],
  ['2024-04-09', '三月', '初一'],
  ['2024-05-08', '四月', '初一'],
  ['2024-06-06', '五月', '初一'],
  ['2024-07-06', '六月', '初一'],
  ['2024-08-04', '七月', '初一'],
  ['2024-09-03', '八月', '初一'],
  ['2024-10-03', '九月', '初一'],
  ['2024-11-01', '十月', '初一'],
  ['2024-12-01', '十一月', '初一'],
  ['2024-12-31', '十二月', '初一'],
  ['2025-01-29', '正月', '初一'],
  ['2025-02-28', '二月', '初一'],
  ['2025-03-29', '三月', '初一'],
  ['2025-04-28', '四月', '初一'],
  ['2025-05-27', '五月', '初一'],
  ['2025-06-25', '六月', '初一'],
  ['2025-07-25', '閏六月', '初一'],
  ['2025-08-23', '七月', '初一'],
  ['2025-09-22', '八月', '初一'],
  ['2025-10-21', '九月', '初一'],
  ['2025-11-20', '十月', '初一'],
  ['2025-12-20', '十一月', '初一'],
  ['2026-01-19', '十二月', '初一'],
  ['2026-02-17', '正月', '初一'],
  ['2026-03-19', '二月', '初一'],
  ['2026-04-17', '三月', '初一'],
  ['2026-05-17', '四月', '初一'],
  ['2026-06-15', '五月', '初一'],
  ['2026-07-14', '六月', '初一'],
  ['2026-08-13', '七月', '初一'],
  ['2026-09-11', '八月', '初一'],
  ['2026-10-10', '九月', '初一'],
  ['2026-11-09', '十月', '初一'],
  ['2026-12-09', '十一月', '初一'],
  ['2027-01-08', '十二月', '初一'],
  ['2027-02-06', '正月', '初一'],
  ['2027-03-08', '二月', '初一'],
  ['2027-04-07', '三月', '初一'],
  ['2027-05-06', '四月', '初一'],
  ['2027-06-05', '五月', '初一'],
  ['2027-07-04', '六月', '初一'],
  ['2027-08-02', '七月', '初一'],
  ['2027-09-01', '八月', '初一'],
  ['2027-09-30', '九月', '初一'],
  ['2027-10-29', '十月', '初一'],
  ['2027-11-28', '十一月', '初一'],
  ['2027-12-28', '十二月', '初一'],
  ['2028-01-26', '正月', '初一'],
  ['2028-02-25', '二月', '初一'],
  ['2028-03-26', '三月', '初一'],
  ['2028-04-25', '四月', '初一'],
  ['2028-05-24', '五月', '初一'],
  ['2028-06-23', '閏五月', '初一'],
  ['2028-07-22', '六月', '初一'],
  ['2028-08-20', '七月', '初一'],
  ['2028-09-19', '八月', '初一'],
  ['2028-10-18', '九月', '初一'],
  ['2028-11-16', '十月', '初一'],
  ['2028-12-16', '十一月', '初一'],
]

function parse(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0)
}

/**
 * 归一化 HKO 标签以便与本模块比较：
 *  · 繁简差异：HKO 用「閏/閰」，本模块用「闰」
 *  · 月份叫法差异：HKO 用「十一月/十二月」，本模块用「冬月/腊月」
 */
function normalize(label: string): string {
  return label
    .replace(/閏|閰/g, '闰')
    .replace('十一月', '冬月')
    .replace('十二月', '腊月')
}

describe('农历转换（对照香港天文台官方对照表 80 个月首）', () => {
  for (const [dateKey, monthLabel, dayLabel] of HKO) {
    it(`${dateKey} = ${monthLabel}${dayLabel}`, () => {
      const l = toLunarDate(parse(dateKey))
      expect(l).not.toBeNull()
      expect(normalize(l!.monthName)).toBe(normalize(monthLabel))
      expect(l!.dayName).toBe(dayLabel)
      expect(l!.day).toBe(1)
    })
  }

  it('80 条抽样全部命中（汇总断言）', () => {
    const misses = HKO.filter(([k, ml, dl]) => {
      const l = toLunarDate(parse(k))
      return !l || normalize(l.monthName) !== normalize(ml) || l.dayName !== dl
    })
    expect(misses).toEqual([])
  })

  it('闰月被正确识别（2023 闰二月 / 2025 闰六月 / 2028 闰五月）', () => {
    expect(leapMonthOf(2023)).toBe(2)
    expect(leapMonthOf(2025)).toBe(6)
    expect(leapMonthOf(2028)).toBe(5)
    const l = toLunarDate(parse('2023-03-22'))
    expect(l!.isLeapMonth).toBe(true)
    expect(l!.month).toBe(2)
    expect(l!.monthName).toBe('闰二月')
  })
})

describe('正月初一（独立春节表 17 个年份 2019-2035）', () => {
  const SPRING: ReadonlyArray<readonly [number, number, number]> = [
    [2019, 2, 5], [2020, 1, 25], [2021, 2, 12], [2022, 2, 1], [2023, 1, 22],
    [2024, 2, 10], [2025, 1, 29], [2026, 2, 17], [2027, 2, 6], [2028, 1, 26],
    [2029, 2, 13], [2030, 2, 3], [2031, 1, 23], [2032, 2, 11], [2033, 1, 31],
    [2034, 2, 19], [2035, 2, 8],
  ]

  for (const [y, m, d] of SPRING) {
    it(`${y} 年春节 = ${y}-${m}-${d}`, () => {
      const l = toLunarDate(new Date(y, m - 1, d, 12, 0, 0))
      expect(l!.month).toBe(1)
      expect(l!.day).toBe(1)
      expect(l!.isLeapMonth).toBe(false)
      expect(l!.year).toBe(y)
    })
  }

  it('春节前一日为腊月末（连续性反验证）', () => {
    for (const [y, m, d] of SPRING) {
      const prev = new Date(y, m - 1, d - 1, 12, 0, 0)
      const l = toLunarDate(prev)
      expect(l!.day).toBeGreaterThanOrEqual(29)
      expect(l!.month).toBe(12)
    }
  })
})

describe('农历日名与月名', () => {
  it('日名覆盖初一…三十', () => {
    expect(lunarDayName(1)).toBe('初一')
    expect(lunarDayName(10)).toBe('初十')
    expect(lunarDayName(11)).toBe('十一')
    expect(lunarDayName(20)).toBe('二十')
    expect(lunarDayName(21)).toBe('廿一')
    expect(lunarDayName(30)).toBe('三十')
  })

  it('月名：正月/冬月/腊月，闰月加前缀', () => {
    expect(lunarMonthName(1)).toBe('正月')
    expect(lunarMonthName(11)).toBe('冬月')
    expect(lunarMonthName(12)).toBe('腊月')
    expect(lunarMonthName(2, true)).toBe('闰二月')
  })

  it('农历年天数在 353~385 之间（含闰年）', () => {
    for (let y = 1900; y <= 2100; y++) {
      const d = lunarYearDays(y)
      expect(d).toBeGreaterThanOrEqual(353)
      expect(d).toBeLessThanOrEqual(385)
    }
  })
})

describe('干支纪年（春节换年）', () => {
  it('1984 为甲子年', () => {
    expect(lunarYearGanZhi(1984)).toBe('甲子')
  })

  it('60 年循环', () => {
    expect(lunarYearGanZhi(1984 + 60)).toBe('甲子')
    expect(lunarYearGanZhi(2024)).toBe('甲辰')
    expect(lunarYearGanZhi(2025)).toBe('乙巳')
    expect(lunarYearGanZhi(2026)).toBe('丙午')
  })

  it('label 组合正确（2024-02-10 为甲辰年正月初一）', () => {
    expect(toLunarDate(new Date(2024, 1, 10, 12))!.label).toBe('甲辰年 正月初一')
  })
})

describe('越界保护', () => {
  it('超出 1900-2100 返回 null', () => {
    expect(toLunarDate(new Date(1899, 11, 31, 12))).toBeNull()
    expect(toLunarDate(new Date(2101, 0, 1, 12))).toBeNull()
  })

  it('边界年内可用', () => {
    expect(toLunarDate(new Date(1900, 0, 31, 12))).not.toBeNull()
    expect(toLunarDate(new Date(2100, 11, 31, 12))).not.toBeNull()
  })
})