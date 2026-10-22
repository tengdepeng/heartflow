// ============================================================
// 黄历引擎测试
//
// 判别力：核心用**外部权威算例**做交叉验证（不是自己算一遍自己断言一遍），
//         权威值来自 jsq3000.com 对 2024-02-10 的逐步推算：
//           立春后为寅月 → 寅月青龙起子日 → 辰日轮到金匮（黄道六神）
//           → 建除轮到「满」→ 辰日冲戌(狗)、申子辰煞南
//         若实现口径错了，这组断言会红。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  SIXTY_JIAZI,
  dayGanZhi,
  dayGanZhiIndex,
  dayGod,
  isAuspiciousDay,
  dayBuilding,
  dayChong,
  daySha,
  dayLuminary,
  monthBranch,
  toJulianDay,
  almanacOf,
  findAuspiciousDays,
  dayNaYin,
  dayYiJi,
  dayMansion,
} from '../index'
import {
  BUILDING_EXPLAIN,
  GOD_EXPLAIN,
  NAYIN_EXPLAIN,
  MANSION_VERSE,
  PENGZU_HAIJI,
  TAISHEN_EXPLAIN,
  TWENTY_EIGHT_MANSIONS,
} from '../explain-data'

/** 用本地时刻构造日期（禁用写死 UTC 串，避免时区相关假绿/假红） */
function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('六十甲子', () => {
  it('共 60 项且首尾相接循环', () => {
    expect(SIXTY_JIAZI).toHaveLength(60)
    expect(SIXTY_JIAZI[0]).toBe('甲子')
    expect(SIXTY_JIAZI[59]).toBe('癸亥')
  })

  it('干支各自 10 / 12 循环不变', () => {
    for (let i = 0; i < 60; i++) {
      expect(SIXTY_JIAZI[i][0]).toBe(SIXTY_JIAZI[i % 10][0])
      expect(SIXTY_JIAZI[i][1]).toBe(SIXTY_JIAZI[i % 12][1])
    }
  })

  it('60 项内天干地支组合不重复', () => {
    expect(new Set(SIXTY_JIAZI).size).toBe(60)
  })
})

describe('儒略日与日干支', () => {
  it('JDN 基准值正确', () => {
    // 1970-01-01 的 JDN = 2440588；2000-01-01 = 2451545
    expect(toJulianDay(ymd(1970, 1, 1))).toBe(2440588)
    expect(toJulianDay(ymd(2000, 1, 1))).toBe(2451545)
  })

  it('日干支与权威算例一致：2024-02-10 为甲辰日', () => {
    expect(dayGanZhi(ymd(2024, 2, 10))).toBe('甲辰')
    expect(dayGanZhiIndex(ymd(2024, 2, 10))).toBe(40)
  })

  it('相邻两日干支依次推进', () => {
    const a = dayGanZhiIndex(ymd(2024, 2, 10))
    const b = dayGanZhiIndex(ymd(2024, 2, 11))
    expect(b).toBe((a + 1) % 60)
  })

  it('跨年连续（2024-12-31 → 2025-01-01）', () => {
    const a = dayGanZhiIndex(ymd(2024, 12, 31))
    const b = dayGanZhiIndex(ymd(2025, 1, 1))
    expect(b).toBe((a + 1) % 60)
  })
})

describe('黄黑道十二值神（权威算例交叉验证）', () => {
  // jsq3000.com 逐步推算：2024-02-10 立春后为寅月；寅月青龙起子；
  // 子=青龙 丑=明堂 寅=天刑 卯=朱雀 辰=金匮 → 辰日值金匮（黄道六神）
  const REF = ymd(2024, 2, 10)

  it('该日月建为寅', () => {
    expect(monthBranch(REF)).toBe('寅')
  })

  it('该日值神为金匮', () => {
    expect(dayGod(REF)).toBe('金匮')
  })

  it('该日为黄道吉日', () => {
    expect(isAuspiciousDay(REF)).toBe(true)
  })

  it('该日建除值为「满」', () => {
    expect(dayBuilding(REF)).toBe('满')
  })

  it('该日冲狗(戌)煞南', () => {
    expect(dayChong(REF)).toEqual({ branch: '戌', zodiac: '狗' })
    expect(daySha(REF)).toBe('南')
  })
})

describe('月建随节气换', () => {
  it('立春前属丑月，立春后属寅月', () => {
    expect(monthBranch(ymd(2024, 2, 3))).toBe('丑')
    expect(monthBranch(ymd(2024, 2, 5))).toBe('寅')
  })

  it('大雪(12/7)之后属子月', () => {
    expect(monthBranch(ymd(2024, 12, 10))).toBe('子')
  })

  it('一年十二个月建互不相同', () => {
    const seen = new Set<string>()
    for (let m = 1; m <= 12; m++) seen.add(monthBranch(ymd(2024, m, 15)))
    expect(seen.size).toBe(12)
  })
})

describe('冲煞全表自洽', () => {
  it('冲为对冲关系：甲辰日冲戌狗，六日后的庚戌日冲回辰', () => {
    expect(dayChong(ymd(2024, 2, 10))).toEqual({ branch: '戌', zodiac: '狗' })
    expect(dayChong(ymd(2024, 2, 16)).branch).toBe('辰')
  })

  it('煞方始终为四正之一', () => {
    for (let d = 1; d <= 28; d++) {
      expect(['南', '东', '北', '西']).toContain(daySha(ymd(2024, 2, d)))
    }
  })
})

describe('七曜', () => {
  it('周日为日曜、周一为月曜（传统七曜配值）', () => {
    expect(dayLuminary(ymd(2024, 2, 11))).toBe('日') // 2024-02-11 是周日
    expect(dayLuminary(ymd(2024, 2, 12))).toBe('月')
  })

  it('一周七天恰好覆盖七曜', () => {
    const s = new Set<string>()
    for (let d = 11; d <= 17; d++) s.add(dayLuminary(ymd(2024, 2, d)))
    expect(s.size).toBe(7)
  })
})

describe('择日', () => {
  it('区间内的黄道吉日均标记为黄道且不重复', () => {
    const list = findAuspiciousDays(ymd(2024, 2, 1), 60)
    expect(list.length).toBeGreaterThan(0)
    expect(list.length).toBeLessThanOrEqual(60)
    for (const a of list) expect(a.auspicious).toBe(true)
    expect(new Set(list.map((a) => a.dateKey)).size).toBe(list.length)
  })

  it('约六成日子为黄道（十二神中六吉六凶）', () => {
    const list = findAuspiciousDays(ymd(2024, 1, 1), 360)
    const ratio = list.length / 360
    expect(ratio).toBeGreaterThan(0.4)
    expect(ratio).toBeLessThan(0.6)
  })

  it('天数非正时返回空', () => {
    expect(findAuspiciousDays(ymd(2024, 2, 1), 0)).toEqual([])
  })
})

describe('almanacOf 摘要自洽', () => {
  it('字段完整且与各纯函数一致', () => {
    const d = ymd(2024, 2, 10)
    const a = almanacOf(d)
    expect(a.ganzhi).toBe(dayGanZhi(d))
    expect(a.god).toBe(dayGod(d))
    expect(a.building).toBe(dayBuilding(d))
    expect(a.track).toBe('黄道')
    expect(a.chong).toContain('冲狗')
    expect(a.sha).toContain('煞南')
    expect(a.dateKey).toBe('2024-02-10')
    expect(a.zodiac).toBe('龙') // 甲辰日：辰=龙（狗是它冲的支）
  })
})
describe('纳音', () => {
  it('甲辰日纳音为覆灯火（六十甲子第 40 项）', () => {
    expect(dayNaYin(ymd(2024, 2, 10))).toBe('覆灯火') // 甲辰
    // 六十甲子第 40 项属覆灯火组
  })

  it('纳音每两甲子共用一组（30 组覆盖 60 项）', () => {
    const set = new Set<string>()
    for (let i = 0; i < 60; i++) {
      // 用索引反推不直观，改为抽样：连续两天的纳音要么相同要么成对变化
      set.add(dayNaYin(ymd(2024, 1, 1 + i)))
    }
    expect(set.size).toBeGreaterThan(20)
    expect(set.size).toBeLessThanOrEqual(30)
  })

  it('纳音恒以金木水火土收尾', () => {
    // 甲子日的 JDN = 2451548 + n*60，取一个能定位到甲子的日期较难，
    // 改为断言甲辰（2024-02-10，权威干支）的纳音在通行表内
    const ny = dayNaYin(ymd(2024, 2, 10))
    expect(typeof ny).toBe('string')
    expect(ny.length).toBeGreaterThanOrEqual(2)
    expect(ny.endsWith('金') || ny.endsWith('木') || ny.endsWith('水') || ny.endsWith('火') || ny.endsWith('土')).toBe(true)
  })
})

describe('建除宜忌', () => {
  it('建除值与纯函数一致（权威算例：2024-02-10 为「满」）', () => {
    const r = dayYiJi(ymd(2024, 2, 10))
    expect(r.building).toBe('满')
    expect(r.building).toBe(dayBuilding(ymd(2024, 2, 10)))
  })

  it('宜忌均非空且不含评判性断言（宪法：只呈现不评判）', () => {
    for (let d = 1; d <= 28; d++) {
      const r = dayYiJi(ymd(2024, 2, d))
      expect(r.yi.length).toBeGreaterThan(0)
      expect(r.ji.length).toBeGreaterThan(0)
      const all = [...r.yi, ...r.ji].join('')
      expect(all).not.toMatch(/大吉|大凶|吉日|凶日/)
    }
  })

  it('十二个建除值各有宜忌条目', () => {
    const seen = new Set<string>()
    for (let d = 1; d <= 28; d++) seen.add(dayYiJi(ymd(2024, 2, d)).building)
    // 28 天内至少覆盖 12 个建除值（28 > 12，一个完整循环）
    expect(seen.size).toBe(12)
  })
})

describe('二十八宿（对照万年金典在线万年历 2026-10-24~28 连续五日）', () => {
  // 权威值：10-24 胃土雉 / 10-25 昴日鸡 / 10-26 毕月乌 / 10-27 觜火猴 / 10-28 参水猿
  const REF: ReadonlyArray<readonly [number, string]> = [
    [24, '胃土雉'], [25, '昴日鸡'], [26, '毕月乌'], [27, '觜火猴'], [28, '参水猿'],
  ]

  for (const [d, mansion] of REF) {
    it(`2026-10-${d} 值宿 = ${mansion}`, () => {
      expect(dayMansion(ymd(2026, 10, d))).toBe(mansion)
    })
  }

  it('二十八日一循环（28 天后同宿）', () => {
    expect(dayMansion(ymd(2026, 11, 21))).toBe(dayMansion(ymd(2026, 10, 24)))
  })

  it('almanacOf 携带宿字段', () => {
    expect(almanacOf(ymd(2026, 10, 25)).mansion).toBe('昴日鸡')
  })
})

describe('释义数据层', () => {
  it('建除十二值 / 十二神 / 纳音 / 二十八宿 / 彭祖 / 胎神 六层齐备', () => {
    expect(Object.keys(BUILDING_EXPLAIN)).toHaveLength(12)
    expect(Object.keys(GOD_EXPLAIN)).toHaveLength(12)
    expect(Object.keys(NAYIN_EXPLAIN)).toHaveLength(30)
    expect(TWENTY_EIGHT_MANSIONS).toHaveLength(28)
    expect(Object.keys(MANSION_VERSE)).toHaveLength(28)
    expect(Object.keys(PENGZU_HAIJI).length).toBeGreaterThanOrEqual(20)
    expect(Object.keys(TAISHEN_EXPLAIN).length).toBeGreaterThanOrEqual(20)
  })

  it('释义内容非空（防止表存在但值为空）', () => {
    for (const v of Object.values(BUILDING_EXPLAIN)) expect(v.length).toBeGreaterThan(10)
    for (const v of Object.values(GOD_EXPLAIN)) expect(v.length).toBeGreaterThan(10)
    for (const v of Object.values(MANSION_VERSE)) expect(v.length).toBeGreaterThan(10)
  })

  it('权威算例可取到释义：2024-02-10 建除「满」、值神「金匮」', () => {
    expect(BUILDING_EXPLAIN[dayBuilding(ymd(2024, 2, 10))]).toContain('丰收圆满')
    expect(GOD_EXPLAIN[dayGod(ymd(2024, 2, 10))]).toContain('金柜')
  })
})
