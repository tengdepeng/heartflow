// ============================================================
// 二十四节气精确层测试
//
// 判别力：断言指向**天文可验证的事实**，不是自证。
//  · 二十四节气黄经必须是 0/15/…/345 的完整序列（每 15°）
//  · 十二「节」黄经间隔 30°，与本项目月建十二地支链吻合（跨实现交叉验证）
//  · 权威交节日：立春 2/3-5、冬至 12/21-22、春分 3/20-22（区间应覆盖该日）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  SOLAR_TERMS_EXACT,
  solarTermOf,
  solarTermsInMonth,
  solarTermsOfYear,
  validateTermLongitudeChain,
  termRangeOf,
  solarTermMomentOf,
} from '../solar-term'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('节气数据完整性', () => {
  it('恰好 24 条', () => {
    expect(SOLAR_TERMS_EXACT).toHaveLength(24)
  })

  it('黄经覆盖 0..345 步长 15 的完整序列', () => {
    const lons = SOLAR_TERMS_EXACT.map((t) => t.solarLongitude).sort((a, b) => a - b)
    expect(lons).toEqual(Array.from({ length: 24 }, (_, i) => i * 15))
  })

  it('每条字段齐备且释义非空', () => {
    for (const t of SOLAR_TERMS_EXACT) {
      expect(t.name.length).toBeGreaterThan(0)
      expect(t.en.length).toBeGreaterThan(0)
      expect(t.desc.length).toBeGreaterThan(0)
      expect(t.rangeStart.month).toBeGreaterThanOrEqual(1)
      expect(t.rangeStart.month).toBeLessThanOrEqual(12)
      expect(t.rangeEnd.day).toBeGreaterThanOrEqual(t.rangeStart.day - 1)
      expect(t.midDay).toBeGreaterThanOrEqual(1)
      expect(t.midDay).toBeLessThanOrEqual(31)
    }
  })

  it('交节区间中点落在区间内', () => {
    for (const t of SOLAR_TERMS_EXACT) {
      const lo = t.rangeStart.day
      const hi = t.rangeEnd.day
      expect(t.midDay, `${t.name} 中点越界`).toBeGreaterThanOrEqual(lo)
      expect(t.midDay, `${t.name} 中点越界`).toBeLessThanOrEqual(hi)
    }
  })
})

describe('月建链交叉验证（跨实现）', () => {
  it('十二「节」黄经与月建十二地支链完全吻合（0 处不一致）', () => {
    // 这一条独立验证 almanac/index.ts 的 monthBranchIndex 所用的
    // 「立春→寅、惊蛰→卯 …」黄经映射 —— 两个文件互不引用，防自证
    expect(validateTermLongitudeChain()).toEqual([])
  })

  it('立春 315°、惊蛰 345°、清明 15°（已知权威黄经）', () => {
    const by = (n: string) => SOLAR_TERMS_EXACT.find((t) => t.name === n)!.solarLongitude
    expect(by('立春')).toBe(315)
    expect(by('惊蛰')).toBe(345)
    expect(by('清明')).toBe(15)
    expect(by('夏至')).toBe(90)
    expect(by('冬至')).toBe(270)
  })
})

describe('交节区间（权威日期）', () => {
  it('立春在 2 月 3-5 日', () => {
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === '立春')!
    expect(t.rangeStart.month).toBe(2)
    expect(t.rangeStart.day).toBeGreaterThanOrEqual(3)
    expect(t.rangeEnd.day).toBeLessThanOrEqual(5)
  })

  it('冬至在 12 月 21-22 日', () => {
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === '冬至')!
    expect(t.rangeStart.month).toBe(12)
    expect(t.rangeStart.day).toBeGreaterThanOrEqual(21)
    expect(t.rangeEnd.day).toBeLessThanOrEqual(23)
  })

  it('春分在 3 月 20-22 日', () => {
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === '春分')!
    expect(t.rangeStart.month).toBe(3)
    expect(t.rangeStart.day).toBeGreaterThanOrEqual(20)
    expect(t.rangeEnd.day).toBeLessThanOrEqual(22)
  })

  it('区间文本把起止都写全（月日都在内，不省月）', () => {
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === '立春')!
    const txt = termRangeOf(t).text
    expect(txt).toBe('2月3日－2月5日')
    expect(txt).toMatch(/^\d+月\d+日－\d+月\d+日$/)
  })
})

describe('某日所属节气', () => {
  it('返回的节气字段齐备', () => {
    const r = solarTermOf(ymd(2024, 2, 10))
    expect(r).not.toBeNull()
    expect(r!.name.length).toBeGreaterThan(0)
    expect(r!.rangeText).toMatch(/月/)
    expect(typeof r!.isTermDay).toBe('boolean')
  })

  it('立春当日（2/4）isTermDay 为真', () => {
    // 立春区间含 2/3-2/5，取中点 2/4
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === '立春')!
    const r = solarTermOf(ymd(2024, t.rangeStart.month, t.midDay))
    expect(r!.isTermDay).toBe(true)
    expect(r!.name).toBe('立春')
  })

  it('同一天多次查询稳定（纯函数）', () => {
    const a = solarTermOf(ymd(2024, 6, 1))
    const b = solarTermOf(ymd(2024, 6, 1))
    expect(a!.name).toBe(b!.name)
    expect(a!.solarLongitude).toBe(b!.solarLongitude)
  })

  it('逐月查询不抛异常，全年每天都有节气归属', () => {
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d <= 28; d++) {
        const r = solarTermOf(ymd(2024, m, d))
        expect(r, `${m}/${d} 应有节气`).not.toBeNull()
        expect(r!.name.length).toBeGreaterThan(0)
      }
    }
  })

  it('一年里 24 个节气日都能被识别为 isTermDay', () => {
    let termDays = 0
    for (const t of SOLAR_TERMS_EXACT) {
      if (solarTermOf(ymd(2024, t.rangeStart.month, t.midDay))!.isTermDay) termDays++
    }
    expect(termDays).toBe(24)
  })
})

describe('按月/按年查询', () => {
  it('2 月含立春与雨水', () => {
    const names = solarTermsInMonth(2).map((t) => t.name)
    expect(names).toContain('立春')
    expect(names).toContain('雨水')
  })

  it('12 月含冬至与大雪', () => {
    const names = solarTermsInMonth(12).map((t) => t.name)
    expect(names).toContain('大雪')
    expect(names).toContain('冬至')
  })

  it('按年返回 24 条且按黄经升序', () => {
    const list = solarTermsOfYear()
    expect(list).toHaveLength(24)
    for (let i = 1; i < list.length; i++) {
      expect(list[i].solarLongitude).toBeGreaterThan(list[i - 1].solarLongitude)
    }
  })
})

describe('精确交节时刻（完整 VSOP87D）', () => {
  const byName = (n: string): (typeof SOLAR_TERMS_EXACT)[number] =>
    SOLAR_TERMS_EXACT.find((t) => t.name === n)!

  it('春分 2024 交节时刻 = 3月20日 11:06（北京时，紫金山发布值）', () => {
    const m = solarTermMomentOf(byName('春分'), ymd(2024, 3, 20))
    expect(m).not.toBeNull()
    expect(m!.text).toBe('2024-03-20 11:06')
    // 北京时数值 Date：getUTC* 读出的就是钟面值
    expect(m!.beijing.getUTCHours()).toBe(11)
  })

  it('跨年：12 月查小寒落在次年 1 月，1 月查冬至落在上年 12 月', () => {
    expect(solarTermMomentOf(byName('小寒'), ymd(2024, 12, 20))!.text).toMatch(/^2025-01-/)
    expect(solarTermMomentOf(byName('冬至'), ymd(2024, 1, 10))!.text).toMatch(/^2023-12-/)
  })

  it('同月节气取当年，不越界', () => {
    expect(solarTermMomentOf(byName('夏至'), ymd(2024, 6, 1))!.text).toMatch(/^2024-06-/)
  })

  it('超出 1900–2100 边界 fail-soft 返回 null', () => {
    expect(solarTermMomentOf(byName('春分'), ymd(1899, 3, 20))).toBeNull()
    expect(solarTermMomentOf(byName('春分'), ymd(2101, 3, 20))).toBeNull()
  })
})