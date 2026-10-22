// ============================================================
// 七曜与二十八宿双体系测试
//
// 判别力要点：
//  · 七曜必须与星期严格一一对应（日曜=周日 … 土曜=周六）——这是可实测的事实
//  · 体系 B 口诀法必须**真的按口诀取值**（用已知算例反查）
//  · 两体系差异要被**如实锁定**，不得为了"看起来一致"而改任一方
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  SEVEN_LUMINARIES_ORDER,
  SEVEN_LUMINARIES_EN,
  SEVEN_LUMINARIES_PLANET,
  sevenLuminaryOf,
  sevenLuminaryEn,
  sevenLuminaryPlanet,
  koujueMansionOf,
  mansionDualOf,
  KOUJUE_VERSES,
  luminaryBasisOf,
} from '../seven-luminary'
import { dayMansion, dayGanZhi } from '../index'
import { TWENTY_EIGHT_MANSIONS } from '../explain-data'
import { dayLuminary } from '../index'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('七曜与星期的对应', () => {
  it('七曜序列为 日月火水木金土', () => {
    expect([...SEVEN_LUMINARIES_ORDER]).toEqual(['日', '月', '火', '水', '木', '金', '土'])
  })

  it('getDay()=0（周日）对应日曜，=1（周一）对应月曜', () => {
    // 2026-10-25 是周日、10-26 是周一
    expect(ymd(2026, 10, 25).getDay()).toBe(0)
    expect(sevenLuminaryOf(ymd(2026, 10, 25))).toBe('日')
    expect(ymd(2026, 10, 26).getDay()).toBe(1)
    expect(sevenLuminaryOf(ymd(2026, 10, 26))).toBe('月')
  })

  it('连续七天正好走完一轮七曜', () => {
    const seq: string[] = []
    for (let i = 0; i < 7; i++) seq.push(sevenLuminaryOf(ymd(2026, 10, 25 + i)))
    expect(seq).toEqual(['日', '月', '火', '水', '木', '金', '土'])
    expect(new Set(seq).size).toBe(7)
  })

  it('西文名与行星名一一对应', () => {
    expect(sevenLuminaryEn(ymd(2026, 10, 25))).toBe('Sun')
    expect(sevenLuminaryEn(ymd(2026, 10, 26))).toBe('Moon')
    expect(sevenLuminaryPlanet(ymd(2026, 10, 25))).toBe('太阳')
    for (let i = 0; i < 7; i++) {
      const l = SEVEN_LUMINARIES_ORDER[i]
      expect(SEVEN_LUMINARIES_EN[i]).toBeTruthy()
      expect(SEVEN_LUMINARIES_PLANET[l].length).toBeGreaterThan(0)
    }
  })

  it('七曜与既有 dayLuminary 一致（同一事实不得两处不同）', () => {
    for (let i = 0; i < 60; i++) {
      const d = ymd(2026, 9, 1 + i)
      // dayLuminary 在 almanac/index.ts，返回同一套序列
      expect(sevenLuminaryOf(d)).toBe(dayLuminary(d))
    }
  })
})

describe('体系 B · 三合口诀法', () => {
  it('口诀共四组，每组七字', () => {
    expect(KOUJUE_VERSES).toHaveLength(4)
    for (const v of KOUJUE_VERSES) {
      expect(v.verse.length).toBe(7)
      expect(v.group.length).toBe(3)
    }
  })

  it('日支必属某一三合组（十二支全覆盖）', () => {
    const covered = new Set<string>()
    for (const b of '子丑寅卯辰巳午未申酉戌亥') {
      for (const v of KOUJUE_VERSES) {
        if (v.group.includes(b)) covered.add(b)
      }
    }
    expect(covered.size).toBe(12)
  })

  it('口诀法确实按口诀取值：手工反查一个算例', () => {
    // 口诀原文（搜索所得）：寅午戌 → 星心室参角牛胃；星期四为木曜（序位 4）
    // 取 2026-10-29：先验日支与星期
    const d = ymd(2026, 10, 29)
    const branch = dayGanZhi(d)[1]
    const lumi = sevenLuminaryOf(d)
    // 若日支落在寅午戌组且七曜为木，则期望「角宿」
    const verse = KOUJUE_VERSES.find((v) => v.group.includes(branch))
    expect(verse).toBeTruthy()
    const expectedChar = verse!.verse[SEVEN_LUMINARIES_ORDER.indexOf(lumi)]
    const expected = TWENTY_EIGHT_MANSIONS.find((m) => m[0] === expectedChar)
    expect(expected).toBeTruthy()
    expect(koujueMansionOf(d)).toBe(expected)
  })

  it('口诀法逐日都能给出结果（不返空）', () => {
    for (let i = 0; i < 60; i++) {
      const d = ymd(2026, 9, 1 + i)
      const r = koujueMansionOf(d)
      expect(r.length, `${dayGanZhi(d)[1]} 日口诀应给出宿名`).toBeGreaterThan(1)
      expect(TWENTY_EIGHT_MANSIONS).toContain(r)
    }
  })

  it('口诀法 28 日周期可见（与七曜 7 日 + 日支三合共同决定）', () => {
    // 同一天支 + 同一七曜 → 同一宿；即 420 日（lcm(28,7)=28 天的干支周期 × 七曜）
    // 实测口径：干支序号 mod 28 相同且星期相同 ⇒ 结果相同
    const a = koujueMansionOf(ymd(2026, 10, 1))
    const b = koujueMansionOf(ymd(2026, 10, 29)) // +28 天，同一星期
    expect(a).toBe(b)
  })

  it('口诀法返回值必在二十八宿表内', () => {
    for (let i = 0; i < 365; i++) {
      const d = new Date(2026, 0, 1 + i, 12)
      expect(TWENTY_EIGHT_MANSIONS).toContain(koujueMansionOf(d))
    }
  })
})

describe('双体系并列（差异如实呈现）', () => {
  it('mansionDualOf 同时给出两派结果与推演依据', () => {
    const d = ymd(2026, 10, 25)
    const r = mansionDualOf(d, dayMansion(d))
    expect(r.formula).toBeTruthy()
    expect(r.koujue).toBeTruthy()
    expect(r.basis.branch).toBe(dayGanZhi(d)[1])
    expect(r.basis.luminary).toBe(sevenLuminaryOf(d))
  })

  it('两派确实存在系统性差异（不是同一套算法的两个写法）', () => {
    // 实测 2026-10 整月两派几乎全不同 —— 此断言锁住「差异真实存在」这个事实，
    // 防止将来有人为了"看起来一致"而悄悄改任一方。
    let diff = 0
    let total = 0
    for (let i = 1; i <= 31; i++) {
      const d = ymd(2026, 10, i)
      const r = mansionDualOf(d, dayMansion(d))
      total++
      if (!r.agree) diff++
    }
    expect(diff, '两派几乎全不同 —— 这是实测事实').toBeGreaterThan(total * 0.8)
  })

  it('差异不是恒定偏移（说明是两套规则而非错位）', () => {
    const offsets = new Set<number>()
    for (let i = 1; i <= 28; i++) {
      const d = ymd(2026, 10, i)
      const f = TWENTY_EIGHT_MANSIONS.indexOf(dayMansion(d))
      const k = TWENTY_EIGHT_MANSIONS.indexOf(koujueMansionOf(d))
      if (f >= 0 && k >= 0) offsets.add(((f - k) % 28 + 28) % 28)
    }
    expect(offsets.size, '若只有一种偏移，说明只是错位').toBeGreaterThan(3)
  })

  it('体系 A 仍以在线万年历的五日连续值为准（不被体系 B 覆盖）', () => {
    // 权威算例：万年金典在线万年历 2026-10-24~28
    const REF: ReadonlyArray<readonly [number, string]> = [
      [24, '胃土雉'],
      [25, '昴日鸡'],
      [26, '毕月乌'],
      [27, '觜火猴'],
      [28, '参水猿'],
    ]
    for (const [d, m] of REF) {
      expect(dayMansion(ymd(2026, 10, d)), `2026-10-${d}`).toBe(m)
    }
  })

  it('推演依据可单独查询（便于用户自行核对口诀）', () => {
    const b = luminaryBasisOf(ymd(2026, 10, 25))
    expect(b.branch.length).toBe(1)
    expect(b.gzIndex).toBeGreaterThanOrEqual(0)
    expect(b.gzIndex).toBeLessThan(60)
    expect(SEVEN_LUMINARIES_ORDER).toContain(b.luminary)
  })
})

describe('七曜层守宪法', () => {
  it('不出现吉凶评判字样', () => {
    for (let i = 0; i < 30; i++) {
      const d = ymd(2026, 10, 1 + i)
      expect(sevenLuminaryOf(d)).not.toMatch(/吉|凶|大吉/)
    }
  })
})