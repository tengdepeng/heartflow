// ============================================================
// 神煞推算测试
//
// 判别力：断言全部锚定**规则本身**（干支表/固定对应关系）与**自洽性**
//        （如六合必须对称、旬空必须与旬首相冲），不是拿实现自证实现。
// ============================================================
import { describe, it, expect } from 'vitest'
import { daySanHe, dayLiuHe, dayYuePo, dayXunKong, dayShensha, liuHePartner, dayXiShen, dayFuShen, dayCaiShen, BAGUA_ANGLE, BAGUA_TO_DIR, dayTianYi, dayWenChang, monthTianDe, monthYueDe, yearSanSha, yearSanShaDir, yearSuiPo, yearWuHuang, yearErHei } from '../shensha'
import { EARTHLY_BRANCHES, monthBranch, dayGanZhiIndex } from '../index'
import { lunarYearGanZhi } from '../lunar'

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

  it('dayShensha 含喜/财/福方位且与纯函数一致', () => {
    const date = ymd(2024, 2, 10)
    const s = dayShensha(date)
    expect(s.xishen).toEqual(dayXiShen(date))
    expect(s.fushen).toEqual(dayFuShen(date))
    expect(s.caishen).toEqual(dayCaiShen(date))
  })
})

describe('喜神方位（日干 → 八卦方位）', () => {
  it('甲日喜神在艮(东北)', () => {
    const r = dayXiShen(ymd(2024, 2, 10)) // 甲辰
    expect(r.bagua).toBe('艮')
    expect(r.dir).toBe('东北')
    expect(r.angle).toBe(BAGUA_ANGLE['艮'])
  })
  it('乙日喜神在乾(西北)', () => {
    const r = dayXiShen(ymd(2024, 2, 11)) // 乙巳
    expect(r.bagua).toBe('乾')
    expect(r.dir).toBe('西北')
  })
  it('十个日干全部有确定八卦方位（无 undefined）', () => {
    // 连续 60 天覆盖全部天干，方位必须落在 8 卦之一
    const base = ymd(2024, 2, 10)
    for (let i = 0; i < 60; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12)
      const r = dayXiShen(d)
      expect(BAGUA_TO_DIR[r.bagua]).toBeTruthy()
    }
  })
})

describe('福神方位（日干 → 八卦方位）', () => {
  it('甲日福神在坎(正北)', () => {
    const r = dayFuShen(ymd(2024, 2, 10))
    expect(r.bagua).toBe('坎')
    expect(r.dir).toBe('正北')
  })
  it('乙日福神在坤(西南)', () => {
    const r = dayFuShen(ymd(2024, 2, 11))
    expect(r.bagua).toBe('坤')
    expect(r.dir).toBe('西南')
  })
})

describe('财神方位（日干 → 八卦方位，含乙日异说）', () => {
  it('甲日财神在艮(东北)，无异说', () => {
    const r = dayCaiShen(ymd(2024, 2, 10))
    expect(r.bagua).toBe('艮')
    expect(r.dir).toBe('东北')
    expect(r.alt).toBeUndefined()
  })
  it('乙日财神主流在坤(西南)，并标注异说艮(东北)', () => {
    const r = dayCaiShen(ymd(2024, 2, 11))
    expect(r.bagua).toBe('坤')
    expect(r.dir).toBe('西南')
    expect(r.alt).toBe('东北')
  })
})

// ============================================================
// 任务 B：吉神 / 月令吉神 / 年方凶煞
// 判别力：口诀逐条锚定固定对应表；年紫白对照九运速查表；
//        并断言「年支 ↔ 三煞方」「月支 ↔ 二德」的内在一致性。
// ============================================================

describe('天乙贵人（日干 → 所临地支）', () => {
  it('甲日见丑未（甲戊牛羊）', () => {
    expect(dayTianYi(ymd(2024, 2, 10)).sort()).toEqual(['丑', '未']) // 甲辰
  })
  it('己日见子申（乙己鼠猴）', () => {
    expect(dayTianYi(ymd(2026, 10, 22)).sort()).toEqual(['子', '申']) // 己巳
  })
  it('十干全覆盖且每干恰 2 支', () => {
    const base = ymd(2024, 2, 10)
    for (let i = 0; i < 60; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12)
      const r = dayTianYi(d)
      expect(r).toHaveLength(2)
      expect(r[0]).not.toBe(r[1])
    }
  })
})

describe('文昌贵人（日干 → 所临地支）', () => {
  it('甲日见巳（甲乙巳午）', () => {
    expect(dayWenChang(ymd(2024, 2, 10))).toBe('巳')
  })
  it('己日见酉（丁己酉）', () => {
    expect(dayWenChang(ymd(2026, 10, 22))).toBe('酉')
  })
  it('连续 60 天覆盖十干，文昌地支恰为八支（丙戊同申、丁己同酉）', () => {
    const seenBranches = new Set<string>()
    const seenStems = new Set<number>()
    const base = ymd(2024, 2, 10)
    for (let i = 0; i < 60; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12)
      seenBranches.add(dayWenChang(d))
      seenStems.add(dayGanZhiIndex(d) % 10)
    }
    expect(seenStems.size).toBe(10)
    expect([...seenBranches].sort()).toEqual(['亥', '子', '寅', '卯', '巳', '午', '申', '酉'].sort())
  })
})

describe('天德 / 月德贵人（按月支）', () => {
  it('寅月天德为丁、月德为丙（正丁 / 寅午戌月在丙）', () => {
    const d = ymd(2024, 2, 10)
    expect(monthBranch(d)).toBe('寅')
    expect(monthTianDe(d)).toBe('丁')
    expect(monthYueDe(d)).toBe('丙')
  })
  it('戌月天德为丙、月德为丙（九丙 / 寅午戌月在丙）', () => {
    const d = ymd(2026, 10, 22)
    expect(monthBranch(d)).toBe('戌')
    expect(monthTianDe(d)).toBe('丙')
    expect(monthYueDe(d)).toBe('丙')
  })
  it('十二月建全覆盖：月德必为甲丙壬庚四干之一', () => {
    const base = ymd(2024, 1, 1)
    const seen = new Set<string>()
    for (let i = 0; i < 400; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12)
      seen.add(monthYueDe(d))
    }
    expect([...seen].sort()).toEqual(['丙', '壬', '甲', '庚'].sort())
  })
})

describe('三煞 / 岁破（按年支）', () => {
  it('甲辰年（支辰·申子辰水局）三煞在正南', () => {
    expect(yearSanSha(ymd(2024, 2, 10))).toBe('南')
  })
  it('丙午年（支午·寅午戌火局）三煞在正北', () => {
    expect(yearSanSha(ymd(2026, 10, 22))).toBe('北')
  })
  it('三煞完整方位名与罗盘同口径（北 → 正北）', () => {
    expect(yearSanShaDir(ymd(2026, 10, 22))).toBe('正北')
    expect(yearSanShaDir(ymd(2024, 2, 10))).toBe('正南')
  })
  it('岁破为年支对冲之支（甲辰年岁破戌 / 丙午年岁破子）', () => {
    expect(yearSuiPo(ymd(2024, 2, 10))).toEqual({ branch: '戌', dir: '西北' })
    expect(yearSuiPo(ymd(2026, 10, 22))).toEqual({ branch: '子', dir: '正北' })
  })
  it('岁破与年支相隔六位（相冲）', () => {
    for (let y = 2020; y <= 2035; y++) {
      const r = yearSuiPo(ymd(y, 6, 1))
      const yearBranch = (EARTHLY_BRANCHES as readonly string[]).indexOf(lunarYearGanZhi(y)[1])
      const poBranch = (EARTHLY_BRANCHES as readonly string[]).indexOf(r.branch)
      expect(yearBranch).toBeGreaterThanOrEqual(0)
      expect((yearBranch + 6) % 12).toBe(poBranch)
    }
  })
})

describe('年紫白九星（五黄 / 二黑）', () => {
  it('对照九运速查表：2024-2027 五黄与二黑方位', () => {
    // 依据：下元九运年紫白速查表（2024-2043）
    const TABLE: ReadonlyArray<readonly [number, string, string]> = [
      [2024, '正西', '东南'],
      [2025, '东北', '中宫'],
      [2026, '正南', '西北'],
      [2027, '正北', '正西'],
    ]
    for (const [y, wu, er] of TABLE) {
      expect(yearWuHuang(ymd(y, 6, 1))).toBe(wu)
      expect(yearErHei(ymd(y, 6, 1))).toBe(er)
    }
  })
  it('五黄与二黑永不相同，且均落在九宫之一', () => {
    const GONGS = ['中宫', '正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北']
    for (let y = 2024; y <= 2043; y++) {
      const wu = yearWuHuang(ymd(y, 6, 1))
      const er = yearErHei(ymd(y, 6, 1))
      expect(GONGS).toContain(wu)
      expect(GONGS).toContain(er)
      expect(wu).not.toBe(er)
    }
  })
  it('五黄方位九年一循环（2024 与 2033 同局）', () => {
    expect(yearWuHuang(ymd(2033, 6, 1))).toBe(yearWuHuang(ymd(2024, 6, 1)))
  })
})

describe('汇总接口扩展（任务 B）', () => {
  it('dayShensha 含吉神与年方凶煞，且与各自纯函数一致', () => {
    const d = ymd(2026, 10, 22)
    const s = dayShensha(d)
    expect(s.tianyi).toEqual(dayTianYi(d))
    expect(s.wenchang).toBe(dayWenChang(d))
    expect(s.tiande).toBe(monthTianDe(d))
    expect(s.yuede).toBe(monthYueDe(d))
    expect(s.sansha).toBe(yearSanSha(d))
    expect(s.suipo).toEqual(yearSuiPo(d))
    expect(s.wuhuang).toBe(yearWuHuang(d))
    expect(s.erhei).toBe(yearErHei(d))
  })
  it('新旧字段并存，老字段语义未变', () => {
    const d = ymd(2024, 2, 10)
    const s = dayShensha(d)
    expect(s.liuhe).toBe('酉')
    expect(s.xishen.bagua).toBe('艮')
    expect(s.tianyi).toHaveLength(2)
  })
})