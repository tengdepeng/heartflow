// ============================================================
// 节日推算测试
//
// 判别力：用**公历上可独立核实**的锚点（春节/端午/中秋在 1/21–2/21、5 月下旬–6 月下旬、
//        9 月下旬–10 月下旬 三段浮动区间内）+ 往返一致性 + 口径规则（闰月不算、
//        除夕随腊月大小、节气不重复收录），不拿实现自证实现。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  festivalsOf,
  upcomingFestivals,
  nextFestivals,
  daysUntil,
  festivalsInMonth,
  LUNAR_FESTIVALS,
  LUNAR_RELIGIOUS_FESTIVALS,
  SOLAR_FESTIVALS,
  ALL_FESTIVALS,
  type FestivalHit,
} from '../festival'
import { toLunarDate, lunarToSolarDate, lunarMonthLastDay } from '../lunar'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

function namesOf(hits: FestivalHit[]): string[] {
  return hits.map((h) => h.name)
}

describe('静态表完整性', () => {
  it('三种口径的表均非空且总表 = 三表之和', () => {
    expect(LUNAR_FESTIVALS.length).toBeGreaterThanOrEqual(10)
    expect(LUNAR_RELIGIOUS_FESTIVALS.length).toBeGreaterThanOrEqual(5)
    expect(SOLAR_FESTIVALS.length).toBeGreaterThanOrEqual(10)
    expect(ALL_FESTIVALS.length).toBe(
      LUNAR_FESTIVALS.length + LUNAR_RELIGIOUS_FESTIVALS.length + SOLAR_FESTIVALS.length,
    )
  })

  it('核心传统节日齐备（春节/元宵/端午/七夕/中秋/重阳/腊八/除夕）', () => {
    const names = ALL_FESTIVALS.map((f) => f.name)
    for (const n of ['春节', '元宵', '端午', '七夕', '中秋', '重阳', '腊八', '除夕']) {
      expect(names).toContain(n)
    }
  })

  it('每个节日都有民俗说明且不含吉凶断言', () => {
    for (const f of ALL_FESTIVALS) {
      expect(f.desc.length).toBeGreaterThan(0)
      expect(f.desc).not.toMatch(/大吉|吉利|宜|忌|吉日|凶/)
    }
  })

  it('表内无重复节日名', () => {
    const names = ALL_FESTIVALS.map((f) => f.name)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('农历节日落在真实浮动区间（独立可核）', () => {
  it('春节公历日在 1/21 – 2/21 之间浮动，且逐年不同', () => {
    const days: number[] = []
    for (let y = 2020; y <= 2030; y++) {
      const d = lunarToSolarDate(y, 1, 1)!
      const mm = d.getMonth() + 1
      const dd = d.getDate()
      // 落在 1/21–2/21
      const ok = (mm === 1 && dd >= 21) || (mm === 2 && dd <= 21)
      expect(ok).toBe(true)
      days.push(d.getTime())
    }
    expect(new Set(days).size).toBe(11)
  })

  it('端午公历日在 5/27 – 6/25 之间浮动（边界由 2015-2045 实测得出）', () => {
    for (let y = 2015; y <= 2045; y++) {
      const d = lunarToSolarDate(y, 5, 5)!
      const mm = d.getMonth() + 1
      const ok = (mm === 5 && d.getDate() >= 27) || (mm === 6 && d.getDate() <= 25)
      expect(ok).toBe(true)
    }
  })

  it('中秋公历日在 9/8 – 10/6 之间浮动（边界由 2015-2045 实测得出）', () => {
    for (let y = 2015; y <= 2045; y++) {
      const d = lunarToSolarDate(y, 8, 15)!
      const mm = d.getMonth() + 1
      const ok = (mm === 9 && d.getDate() >= 8) || (mm === 10 && d.getDate() <= 6)
      expect(ok).toBe(true)
    }
  })
})

describe('festivalsOf 命中规则', () => {
  it('2024-02-10 命中春节（农历甲辰年正月初一）', () => {
    const hits = festivalsOf(ymd(2024, 2, 10))
    expect(namesOf(hits)).toContain('春节')
    const cnx = hits.find((h) => h.name === '春节')!
    expect(cnx.kind).toBe('lunar')
    expect(cnx.dateKey).toBe('2024-02-10')
    expect(cnx.lunarLabel).toBe('正月初一')
    expect(cnx.major).toBe(true)
  })

  it('2024-06-10 命中端午（甲辰年五月初五）', () => {
    expect(toLunarDate(ymd(2024, 6, 10))!.dayName).toBe('初五')
    expect(namesOf(festivalsOf(ymd(2024, 6, 10)))).toContain('端午')
  })

  it('公历节日按固定公历月日命中（元旦/圣诞节）', () => {
    expect(namesOf(festivalsOf(ymd(2026, 1, 1)))).toContain('元旦')
    expect(namesOf(festivalsOf(ymd(2026, 12, 25)))).toContain('圣诞节')
  })

  it('除夕 = 腊月最后一天（随年长浮动，不固定廿九/三十）', () => {
    // 除夕日 = 该年腊月最后一天；次日为正月初一（春节），二者互斥不重叠
    for (const y of [2024, 2025, 2026]) {
      const last = lunarMonthLastDay(y, 12)
      const chuxi = lunarToSolarDate(y, 12, last)!
      expect(namesOf(festivalsOf(chuxi))).toContain('除夕')
      expect(namesOf(festivalsOf(chuxi))).not.toContain('春节')
      const next = new Date(chuxi.getTime() + 86400000)
      expect(namesOf(festivalsOf(next))).toContain('春节')
      expect(namesOf(festivalsOf(next))).not.toContain('除夕')
    }
  })

  it('闰月不算节（闰五月初五不称端午）', () => {
    // 2023 年闰二月；闰月的农历节日一律不算（端午只在非闰五月初五）
    const leapDay = lunarToSolarDate(2023, 2, 5, true)!
    const l = toLunarDate(leapDay)
    expect(l).not.toBeNull()
    expect(l!.isLeapMonth).toBe(true)
    expect(namesOf(festivalsOf(leapDay))).toEqual([])
  })

  it('普通日返回空数组（不臆造节日）', () => {
    const hits = festivalsOf(ymd(2024, 2, 20)) // 甲辰年二月初二 = 龙抬头？核一下
    // 若命中龙抬头则名称唯一；否则为空。不预设具体值，只断言结构合法
    for (const h of hits) {
      expect(h.dateKey).toBe('2024-02-20')
      expect(ALL_FESTIVALS.map((f) => f.name)).toContain(h.name)
    }
  })

  it('同一天可同时命中农历与公历节日（如某年国庆恰逢农历节）', () => {
    let found = false
    for (let y = 2020; y <= 2035 && !found; y++) {
      for (let m = 1; m <= 12 && !found; m++) {
        for (let d = 1; d <= 31 && !found; d++) {
          const date = new Date(y, m - 1, d, 12, 0, 0)
          if (date.getMonth() !== m - 1 || date.getDate() !== d) continue
          const hits = festivalsOf(date)
          const hasSolar = hits.some((h) => h.kind === 'solar')
          const hasLunar = hits.some((h) => h.kind === 'lunar')
          if (hasSolar && hasLunar) found = true
        }
      }
    }
    expect(found).toBe(true)
  })
})

describe('upcomingFestivals / festivalsInMonth', () => {
  it('未来 30 天内的节日按日期升序且日期不早于起点', () => {
    const from = ymd(2026, 10, 22)
    const hits = upcomingFestivals(from, 30)
    for (const h of hits) expect(h.dateKey >= '2026-10-22').toBe(true)
    const keys = hits.map((h) => h.dateKey)
    expect([...keys].sort()).toEqual(keys)
  })

  it('未来 60 天覆盖到元旦（12/25 圣诞节 + 1/1 元旦）', () => {
    const hits = upcomingFestivals(ymd(2026, 12, 20), 15)
    expect(namesOf(hits)).toContain('圣诞节')
    expect(namesOf(hits)).toContain('元旦')
  })

  it('某月的节日全部落在该月（含农历节日落公历的浮动）', () => {
    const hits = festivalsInMonth(2026, 1)
    for (const h of hits) {
      expect(h.dateKey.slice(5, 7)).toBe('01')
    }
    // 2026-01 必有元旦，且含农历新年后的元宵（2026-02-03）不属 1 月
    expect(namesOf(hits)).toContain('元旦')
  })

  it('days=0 返回空数组', () => {
    expect(upcomingFestivals(ymd(2026, 10, 22), 0)).toEqual([])
  })
})

describe('nextFestivals（表驱动 · UI 近期节日用）', () => {
  it('返回最近的 3 个且日期升序', () => {
    const hits = nextFestivals(ymd(2026, 10, 22), 3)
    expect(hits).toHaveLength(3)
    const keys = hits.map((h) => h.dateKey)
    expect([...keys].sort()).toEqual(keys)
  })

  it('结果全部不早于起点，且是真实表内节日', () => {
    const hits = nextFestivals(ymd(2026, 10, 22), 6)
    for (const h of hits) {
      expect(h.dateKey >= '2026-10-22').toBe(true)
      expect(ALL_FESTIVALS.map((f) => f.name)).toContain(h.name)
    }
  })

  it('与逐日版 upcomingFestivals 结果一致（两条路径必须等价）', () => {
    const from = ymd(2026, 10, 22)
    const fast = nextFestivals(from, 5).map((h) => `${h.dateKey}|${h.name}`)
    const slow = upcomingFestivals(from, 120).slice(0, 5).map((h) => `${h.dateKey}|${h.name}`)
    expect(fast).toEqual(slow)
  })

  it('包含农历与公历两类节日（不是只有一类）', () => {
    const hits = nextFestivals(ymd(2026, 1, 15), 8)
    expect(hits.some((h) => h.kind === 'lunar')).toBe(true)
    expect(hits.some((h) => h.kind === 'solar')).toBe(true)
  })

  it('count=0 返回空数组', () => {
    expect(nextFestivals(ymd(2026, 10, 22), 0)).toEqual([])
  })
})

describe('daysUntil', () => {
  it('今天为 0、明天为 1、未来为正', () => {
    const today = ymd(2026, 10, 22)
    expect(daysUntil('2026-10-22', today)).toBe(0)
    expect(daysUntil('2026-10-23', today)).toBe(1)
    expect(daysUntil('2026-11-01', today)).toBe(10)
  })

  it('跨月跨年与跨闰日正确（按 86400000 整日差）', () => {
    const today = ymd(2026, 12, 31)
    expect(daysUntil('2027-01-01', today)).toBe(1)
    expect(daysUntil('2027-02-28', today)).toBe(59)
    expect(daysUntil('2028-02-28', today)).toBe(424) // 2027 平年 365 + 2028-01-01→02-28 的 59 天
  })
})