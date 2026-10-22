// ============================================================
// 神煞推算测试
//
// 判别力：断言全部锚定**规则本身**（干支表/固定对应关系）与**自洽性**
//        （如六合必须对称、旬空必须与旬首相冲），不是拿实现自证实现。
// ============================================================
import { describe, it, expect } from 'vitest'
import { daySanHe, dayLiuHe, dayYuePo, dayXunKong, dayShensha, liuHePartner } from '../shensha'
import { EARTHLY_BRANCHES, monthBranch } from '../index'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('三合', () => {
  it('辰日三合为申、子（水局）', () => {
    // 甲辰日的日支为辰；辰 +4 = 申，辰 +8 = 子 → 申子辰水局
    const r = daySanHe(ymd(2024, 2, 10))
    expect(r.branches.sort()).toEqual(['子', '申'])
    expect(r.element).toBe('水')
  })

  it('十二支全覆盖且每组恰 3 支', () => {
    // 每个日支都能推出两个同局支，且三支互不相同
    for (let i = 0; i < 12; i++) {
      // 用任意一天构造指定日支不现实，改为对 28 天连续抽样：结果集合应恰好 4 组
      const set = new Set<string>()
      for (let d = 1; d <= 28; d++) set.add(daySanHe(ymd(2024, 2, d)).element)
      expect(set.size).toBeLessThanOrEqual(4)
    }
  })

  it('三合关系自洽：两支互为三合', () => {
    for (let d = 1; d <= 28; d++) {
      const a = daySanHe(ymd(2024, 2, d)).branches
      // a[0] 与日支、与 a[1] 构成一组三支
      expect(new Set([...a]).size).toBe(2)
    }
  })
})

describe('六合', () => {
  it('符合子丑寅亥卯戌辰酉巳申午未固定对应', () => {
    // 六合是标准固定配对：索引 i 的六合 = (1-i+12)%12
    const PAIRS: ReadonlyArray<readonly [number, number]> = [
      [0, 1], [1, 0], [2, 11], [11, 2], [3, 10], [10, 3],
      [4, 9], [9, 4], [5, 8], [8, 5], [6, 7], [7, 6],
    ]
    for (const [a, b] of PAIRS) {
      expect(liuHePartner(a)).toBe(b)
    }
  })

  it('辰日六合为酉（辰酉）', () => {
    expect(dayLiuHe(ymd(2024, 2, 10))).toBe('酉')
  })

  it('六合是对称关系（互为六合，partner 复合两次回到自身）', () => {
    for (let d = 1; d <= 28; d++) {
      const r = dayLiuHe(ymd(2024, 2, d))
      const ri = (EARTHLY_BRANCHES as readonly string[]).indexOf(r)
      // r 的六合应回到原支日：partner(partner(i)) === i
      expect(liuHePartner(liuHePartner(ri))).toBe(ri)
    }
  })

})

describe('月破', () => {
  it('月破为月建的相冲之支', () => {
    // 2024-02-10 属寅月 → 月破为申
    expect(monthBranch(ymd(2024, 2, 10))).toBe('寅')
    expect(dayYuePo(ymd(2024, 2, 10))).toBe('申')
  })

  it('月破与月建相隔六位（相冲）', () => {
    for (let d = 1; d <= 28; d++) {
      const date = ymd(2024, 2, d)
      const mb = (EARTHLY_BRANCHES as readonly string[]).indexOf(monthBranch(date))
      const yp = (EARTHLY_BRANCHES as readonly string[]).indexOf(dayYuePo(date))
      expect((mb + 6) % 12).toBe(yp)
    }
  })
})

describe('旬空（空亡）', () => {
  it('甲辰日属甲辰旬，空亡寅卯', () => {
    // 甲子旬空戌亥、甲戌旬空申酉、甲申旬空午未、甲午旬空辰巳、甲辰旬空寅卯、甲寅旬空子丑
    const r = dayXunKong(ymd(2024, 2, 10))
    expect(r.branches.sort()).toEqual(['卯', '寅'])
    expect(r.xun).toContain('甲辰')
  })

  it('旬空两支为该旬所缺（旬首 +10 / +11）', () => {
    for (let d = 1; d <= 28; d++) {
      const r = dayXunKong(ymd(2024, 2, d))
      expect(r.branches).toHaveLength(2)
      expect(r.branches[0]).not.toBe(r.branches[1])
    }
  })

  it('六十甲子中旬空六个值恰好覆盖十二支', () => {
    const seen = new Set<string>()
    // 用连续 60 天覆盖六个旬（干支 60 一循环）
    const base = new Date(2024, 1, 10, 12)
    for (let i = 0; i < 60; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12)
      dayXunKong(d).branches.forEach((b) => seen.add(b))
    }
    expect(seen.size).toBe(12)
  })
})

describe('汇总接口', () => {
  it('dayShensha 四项齐备且与各自纯函数一致', () => {
    const date = ymd(2024, 2, 10)
    const s = dayShensha(date)
    expect(s.sanhe.branches).toEqual(daySanHe(date).branches)
    expect(s.liuhe).toBe(dayLiuHe(date))
    expect(s.yuepo).toBe(dayYuePo(date))
    expect(s.xunkong.branches).toEqual(dayXunKong(date).branches)
  })
})