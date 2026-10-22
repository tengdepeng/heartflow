// ============================================================
// 四柱八字排盘测试
//
// 判别力：断言全部锚定**规则本身**（五虎遁口诀逐条、立春换年界、五鼠遁、
//        六十甲子纳音表），不是拿实现自证实现。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  baziOf,
  yearPillar,
  monthPillar,
  dayPillar,
  hourPillar,
  yinMonthStem,
  ganzhiIndexOf,
  elementCount,
  stemElement,
  branchElement,
  nayinElement,
  FIVE_ELEMENTS,
} from '../bazi'
import { dayGanZhi, dayNaYin, monthBranch, nayinOfIndex, SIXTY_JIAZI, HEAVENLY_STEMS, EARTHLY_BRANCHES } from '../index'

function ymd(y: number, m: number, d: number, h = 12): Date {
  return new Date(y, m - 1, d, h, 0, 0)
}

describe('天干地支五行', () => {
  it('天干五行：甲乙木、丙丁火、戊己土、庚辛金、壬癸水', () => {
    expect(stemElement('甲')).toBe('木')
    expect(stemElement('乙')).toBe('木')
    expect(stemElement('丙')).toBe('火')
    expect(stemElement('丁')).toBe('火')
    expect(stemElement('戊')).toBe('土')
    expect(stemElement('己')).toBe('土')
    expect(stemElement('庚')).toBe('金')
    expect(stemElement('辛')).toBe('金')
    expect(stemElement('壬')).toBe('水')
    expect(stemElement('癸')).toBe('水')
  })

  it('地支本气五行：子水丑土寅木卯木辰土巳火午火未土申金酉金戌土亥水', () => {
    const expected = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水']
    EARTHLY_BRANCHES.forEach((b, i) => {
      expect(branchElement(b)).toBe(expected[i])
    })
  })

  it('纳音五行 = 纳音名末字（覆灯火→火、海中金→金）', () => {
    expect(nayinElement('覆灯火')).toBe('火')
    expect(nayinElement('海中金')).toBe('金')
    expect(nayinElement('大林木')).toBe('木')
  })
})

describe('五虎遁（年干 → 寅月天干）', () => {
  it('口诀逐条吻合：甲己丙作首、乙庚戊为头、丙辛寻庚、丁壬壬位、戊癸甲寅', () => {
    expect(yinMonthStem('甲')).toBe('丙')
    expect(yinMonthStem('己')).toBe('丙')
    expect(yinMonthStem('乙')).toBe('戊')
    expect(yinMonthStem('庚')).toBe('戊')
    expect(yinMonthStem('丙')).toBe('庚')
    expect(yinMonthStem('辛')).toBe('庚')
    expect(yinMonthStem('丁')).toBe('壬')
    expect(yinMonthStem('壬')).toBe('壬')
    expect(yinMonthStem('戊')).toBe('甲')
    expect(yinMonthStem('癸')).toBe('甲')
  })

  it('五组年干的寅月天干恰为丙戊庚壬甲五字（阳干循环）', () => {
    const set = new Set(HEAVENLY_STEMS.map((s) => yinMonthStem(s)))
    expect([...set].sort()).toEqual(['丙', '戊', '庚', '壬', '甲'].sort())
  })
})

describe('六十甲子序号', () => {
  it('由干支反查序号与六十甲子表自洽', () => {
    for (let i = 0; i < 60; i++) {
      const gz = SIXTY_JIAZI[i]
      expect(ganzhiIndexOf(gz[0], gz[1])).toBe(i)
    }
  })

  it('非法干支返回 -1（不臆造）', () => {
    expect(ganzhiIndexOf('甲', '甲')).toBe(-1)
  })
})

describe('年柱（立春换年）', () => {
  it('立春后（2024-02-10，寅月）年柱为本年干支甲辰', () => {
    const y = yearPillar(ymd(2024, 2, 10))
    expect(monthBranch(ymd(2024, 2, 10))).toBe('寅')
    expect(y.ganzhi).toBe('甲辰')
    expect(y.lichunYear).toBe(2024)
    expect(y.differsFromLunar).toBe(false)
  })

  it('立春前（2024-01-20，丑月）年柱为上一年干支癸卯', () => {
    const y = yearPillar(ymd(2024, 1, 20))
    expect(monthBranch(ymd(2024, 1, 20))).toBe('丑')
    expect(y.ganzhi).toBe('癸卯')
    expect(y.lichunYear).toBe(2023)
  })

  it('立春前后的年柱差一柱，并如实标注与正月初一口径不同', () => {
    const y = yearPillar(ymd(2024, 1, 20))
    expect(y.lunarYearGanZhi).toBe('甲辰') // 民俗口径（正月初一换年）
    expect(y.ganzhi).not.toBe(y.lunarYearGanZhi)
    expect(y.differsFromLunar).toBe(true)
  })

  it('年柱纳音取自立春年的六十甲子序号', () => {
    const y = yearPillar(ymd(2024, 2, 10))
    expect(y.nayin).toBe(nayinOfIndex(((2024 - 4) % 60 + 60) % 60))
    expect(y.nayinElement).toBe(nayinElement(y.nayin))
  })
})

describe('月柱（节令定支 + 五虎遁月干）', () => {
  it('甲年寅月为丙寅（甲己之年丙作首）', () => {
    const m = monthPillar(ymd(2024, 2, 10), '甲')
    expect(m.branch).toBe('寅')
    expect(m.ganzhi).toBe('丙寅')
  })

  it('甲年逐月顺推：丙寅 丁卯 戊辰 己巳 庚午 …（月支进一位、天干进一位）', () => {
    // 2024 年各节气月的月柱（甲年）
    const CASES: ReadonlyArray<readonly [number, number, string]> = [
      [2, 10, '丙寅'],
      [3, 10, '丁卯'],
      [4, 10, '戊辰'],
      [5, 10, '己巳'],
      [6, 10, '庚午'],
      [7, 10, '辛未'],
      [8, 10, '壬申'],
      [9, 10, '癸酉'],
      [10, 10, '甲戌'],
      [11, 10, '乙亥'],
      [12, 10, '丙子'],
      [1, 10, '丁丑'],
    ]
    for (const [m, d, expectGz] of CASES) {
      const p = monthPillar(ymd(2024, m, d), '甲')
      expect(p.ganzhi).toBe(expectGz)
    }
  })

  it('癸年腊月为乙丑（癸年正月甲寅，顺推十一 month）', () => {
    const p = monthPillar(ymd(2024, 1, 10), '癸')
    expect(p.ganzhi).toBe('乙丑')
  })
})

describe('日柱（与日干支同一引擎）', () => {
  it('日柱干支 = dayGanZhi，纳音 = dayNaYin', () => {
    const p = dayPillar(ymd(2024, 2, 10))
    expect(p.ganzhi).toBe(dayGanZhi(ymd(2024, 2, 10)))
    expect(p.ganzhi).toBe('甲辰')
    expect(p.nayin).toBe(dayNaYin(ymd(2024, 2, 10)))
  })
})

describe('时柱（五鼠遁）', () => {
  it('甲日子时为甲子、丙日子时为戊子（与 shichen.ts 同源）', () => {
    expect(hourPillar(ymd(2024, 2, 10, 0)).ganzhi).toBe('甲子')
    expect(hourPillar(ymd(2024, 2, 12, 0)).ganzhi).toBe('戊子')
  })

  it('午时（12:00）时支为午', () => {
    const p = hourPillar(ymd(2024, 2, 10, 12))
    expect(p.branch).toBe('午')
    expect(p.range).toBe('11:00-13:00')
  })

  it('子时跨夜：23:30 与 00:30 同属子时', () => {
    expect(hourPillar(ymd(2024, 2, 10, 23)).branch).toBe('子')
    expect(hourPillar(ymd(2024, 2, 10, 0)).branch).toBe('子')
  })

  it('十二时辰全覆盖且各时辰时支唯一', () => {
    const seen = new Set<string>()
    for (let h = 0; h < 24; h++) {
      seen.add(hourPillar(ymd(2024, 2, 10, h)).branch)
    }
    expect(seen.size).toBe(12)
  })
})

describe('五行分布', () => {
  it('统计四柱干支本气共 8 字，各元素之和为 8', () => {
    const c = elementCount([
      { stemElement: '木', branchElement: '土' },
      { stemElement: '火', branchElement: '木' },
      { stemElement: '木', branchElement: '土' },
      { stemElement: '金', branchElement: '火' },
    ])
    const total = FIVE_ELEMENTS.reduce((s, e) => s + c[e], 0)
    expect(total).toBe(8)
  })

  it('2024-02-10 12:00（甲辰日·甲辰年·丙寅月·庚午时）五行分布 = 木3 火2 土2 金1 水0', () => {
    const b = baziOf(ymd(2024, 2, 10, 12))
    expect(b.year.ganzhi).toBe('甲辰')
    expect(b.month.ganzhi).toBe('丙寅')
    expect(b.day.ganzhi).toBe('甲辰')
    expect(b.hour.ganzhi).toBe('庚午')
    expect(b.elements).toEqual({ 木: 3, 火: 2, 土: 2, 金: 1, 水: 0 })
  })
})

describe('聚合 baziOf', () => {
  it('四柱齐备且各柱纳音非空', () => {
    const b = baziOf(ymd(2024, 2, 10, 12))
    expect(b.year.ganzhi).toHaveLength(2)
    expect(b.month.ganzhi).toHaveLength(2)
    expect(b.day.ganzhi).toHaveLength(2)
    expect(b.hour.ganzhi).toHaveLength(2)
    for (const p of [b.year, b.month, b.day, b.hour]) {
      expect(p.nayin).not.toBe('')
      expect(p.nayinElement).toBe(nayinElement(p.nayin))
    }
  })

  it('口径提示不含评判性断言（只呈现不评判）', () => {
    const b = baziOf(ymd(2024, 2, 10, 12))
    const txt = b.notes.join(' ')
    expect(txt).not.toMatch(/身强|身弱|喜用神|忌神|大吉|凶/)
  })

  it('立春前的年柱差异被如实标注在 notes', () => {
    const b = baziOf(ymd(2024, 1, 20, 12))
    expect(b.year.differsFromLunar).toBe(true)
    expect(b.notes.join(' ')).toContain('立春前')
    expect(b.notes.join(' ')).toContain('癸卯')
  })
})
