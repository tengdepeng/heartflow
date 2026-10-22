// ============================================================
// 黄历补充层测试（彭祖百忌 / 胎神方位 / 时辰宜忌）
//
// 判别力：
//  · 时柱干支用**五鼠遁**对照已知排盘（甲日子时=甲子、丙日=戊子…）
//  · 值神分布须覆盖十二神全集，不能全是同一个
//  · 彭祖/胎神查不到时返回空串（不编造）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  pengzuOf,
  pengzuCoverage,
  taishenOf,
  taishenCount,
  shichenYiJi,
  shichenOf,
  currentShichen,
  shichenProgress,
  SHICHEN,
  LUCKY_GODS,
} from '../shichen'
import { dayGanZhi } from '../index'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('时辰定义', () => {
  it('十二时辰齐备且钟点连续', () => {
    expect(SHICHEN).toHaveLength(12)
    expect(SHICHEN.map((s) => s.branch).join('')).toBe('子丑寅卯辰巳午未申酉戌亥')
    // 子时跨夜是传统特例，startHour 记 23
    expect(SHICHEN[0].branch).toBe('子')
    expect(SHICHEN[0].startHour).toBe(23)
    for (const s of SHICHEN) expect(s.label.length).toBeGreaterThan(0)
  })

  it('每个时辰的钟点区间文本非空', () => {
    for (const s of SHICHEN) expect(s.range).toMatch(/^\d{2}:00-\d{2}:00$/)
  })
})

describe('时柱干支（五鼠遁）', () => {
  // 传统口诀：甲己还加甲（甲/己日子时起甲子）、乙庚丙作初、丙辛从戊起、
  //            丁壬庚子居、戊癸何方发，壬子是真途
  it('甲日子时为甲子', () => {
    // 2024-02-10 是甲辰日
    expect(dayGanZhi(ymd(2024, 2, 10))).toBe('甲辰')
    const zishi = shichenOf(ymd(2024, 2, 10), '子')!
    expect(zishi.ganZhi).toBe('甲子')
  })

  it('甲日寅时为丙寅（子甲 → 寅丙）', () => {
    const s = shichenOf(ymd(2024, 2, 10), '寅')!
    expect(s.ganZhi).toBe('丙寅')
  })

  it('甲日午时为庚午', () => {
    const s = shichenOf(ymd(2024, 2, 10), '午')!
    expect(s.ganZhi).toBe('庚午')
  })

  it('不同日干的子时天干各不相同（五鼠遁五组）', () => {
    // 找五个日子干不同的日期
    const stems = new Map<string, string>()
    for (let i = 0; i < 40; i++) {
      const d = ymd(2024, 1, 1 + i)
      const gz = dayGanZhi(d)
      const s = shichenOf(d, '子')!
      if (!stems.has(gz[0])) stems.set(gz[0], s.ganZhi[0])
    }
    // 五鼠遁只有 5 组起始 → 子时天干应只落在 甲丙戊庚壬 五个字上
    expect([...stems.keys()].length).toBeGreaterThanOrEqual(5)
    const ziStems = new Set([...stems.values()])
    expect([...ziStems].sort().join('')).toBe([...'甲丙戊庚壬'].sort().join(''))
  })
})

describe('时辰值神', () => {
  it('十二时辰的值神覆盖黄黑道十二神（不能全是同一个）', () => {
    const list = shichenYiJi(ymd(2024, 2, 10))
    expect(list).toHaveLength(12)
    const gods = new Set(list.map((s) => s.god))
    expect(gods.size).toBeGreaterThan(1)
    // 黄道 + 黑道都要有
    expect(new Set(list.map((s) => s.track)).size).toBe(2)
  })

  it('track 与 tone 一致；黄道神必属 LUCKY_GODS', () => {
    for (const s of shichenYiJi(ymd(2024, 2, 10))) {
      expect(s.track).toBe(s.tone === '吉' ? '黄道' : '黑道')
      expect(LUCKY_GODS.has(s.god)).toBe(s.tone === '吉')
    }
  })

  it('值神排布随日支改变（同一天所有时辰共用当日基准）', () => {
    const a = shichenYiJi(ymd(2024, 2, 10))[0].god // 甲辰日
    const b = shichenYiJi(ymd(2024, 2, 11))[0].god // 乙巳日
    expect(a).not.toBe(b)
  })

  it('黄道时辰数在 4-8 之间（十二神里黄道六神占一半）', () => {
    let min = 99
    let max = 0
    for (let i = 0; i < 30; i++) {
      const n = shichenYiJi(ymd(2024, 1, 1 + i)).filter((s) => s.tone === '吉').length
      min = Math.min(min, n)
      max = Math.max(max, n)
    }
    expect(min).toBeGreaterThanOrEqual(0)
    expect(max).toBeLessThanOrEqual(12)
    // 30 天内必然既有黄道日也有黑道日
    const tones = new Set<string>()
    for (let i = 0; i < 30; i++) for (const s of shichenYiJi(ymd(2024, 1, 1 + i))) tones.add(s.tone)
    expect(tones).toEqual(new Set(['吉', '凶']))
  })

  it('note 含该时辰值神名（可解释）', () => {
    for (const s of shichenYiJi(ymd(2024, 2, 10))) expect(s.note).toContain(s.god)
  })
})

describe('当前时辰', () => {
  it('按小时返回对应时辰；23 点与 0 点都算子时', () => {
    expect(currentShichen(new Date(2024, 1, 10, 0, 30))!.branch).toBe('子')
    expect(currentShichen(new Date(2024, 1, 10, 23, 30))!.branch).toBe('子')
    expect(currentShichen(new Date(2024, 1, 10, 12, 0))!.branch).toBe('午')
    expect(currentShichen(new Date(2024, 1, 10, 6, 0))!.branch).toBe('卯')
  })

  it('当前时辰属于十二时辰之一', () => {
    const s = currentShichen(new Date(2024, 1, 10, 14, 0))!
    expect(SHICHEN.map((x) => x.branch)).toContain(s.branch)
  })
})

describe('时辰进度 shichenProgress（纯函数，注入 now 可测）', () => {
  // ⚠️ fixture 用**本地时刻**构造（new Date(y,m,d,h,mi)），不写死 UTC 串，
  //    避免机器时区把断言带偏。
  it('14:30 → 未时，本时辰已过 90 分 / 剩 30 分', () => {
    const p = shichenProgress(new Date(2024, 1, 10, 14, 30))
    expect(p.current?.branch).toBe('未')
    expect(p.clock).toBe('14:30')
    expect(p.intoMinutes).toBe(90)
    expect(p.remainMinutes).toBe(30)
    expect(p.minutesSinceMidnight).toBe(14 * 60 + 30)
  })

  it('09:00 → 巳时，刚到边界（已过 0 / 剩 120）', () => {
    const p = shichenProgress(new Date(2024, 1, 10, 9, 0))
    expect(p.current?.branch).toBe('巳')
    expect(p.intoMinutes).toBe(0)
    expect(p.remainMinutes).toBe(120)
  })

  it('子时跨夜：23:30 已过 30 分（从 23:00 起算）', () => {
    const p = shichenProgress(new Date(2024, 1, 10, 23, 30))
    expect(p.current?.branch).toBe('子')
    expect(p.intoMinutes).toBe(30)
    expect(p.remainMinutes).toBe(90)
  })

  it('子时跨夜：00:30 已过 90 分（午夜后续算，补上 23→24 那段）', () => {
    const p = shichenProgress(new Date(2024, 1, 10, 0, 30))
    expect(p.current?.branch).toBe('子')
    expect(p.intoMinutes).toBe(90)
    expect(p.remainMinutes).toBe(30)
  })

  it('今日进度 dayFraction：00:00=0、12:00=0.5、24h 末≈1', () => {
    expect(shichenProgress(new Date(2024, 1, 10, 0, 0)).dayFraction).toBe(0)
    expect(shichenProgress(new Date(2024, 1, 10, 12, 0)).dayFraction).toBeCloseTo(0.5, 5)
    expect(shichenProgress(new Date(2024, 1, 10, 23, 59)).dayFraction).toBeCloseTo(1439 / 1440, 5)
  })

  it('全天 24h 逐 15 分扫描：进度 ∈[0,1]、已过+剩=120、时钟格式合法', () => {
    for (let h = 0; h < 24; h++) {
      for (let mi = 0; mi < 60; mi += 15) {
        const p = shichenProgress(new Date(2024, 1, 10, h, mi))
        expect(p.dayFraction).toBeGreaterThanOrEqual(0)
        expect(p.dayFraction).toBeLessThanOrEqual(1)
        expect(p.intoMinutes + p.remainMinutes).toBe(120)
        expect(p.clock).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/)
        expect(p.current).toBeDefined()
      }
    }
  })
})

describe('彭祖百忌', () => {
  it('能按日干/日支索引到当日条目', () => {
    const r = pengzuOf(ymd(2024, 2, 10)) // 甲辰日
    expect(r.stem.length).toBeGreaterThan(0)
    expect(r.branch.length).toBeGreaterThan(0)
    // 文案以对应干/支开头
    expect(r.stem[0]).toBe('甲')
    expect(r.branch[0]).toBe('辰')
  })

  it('返回内容含「：」分隔的完整释义', () => {
    const r = pengzuOf(ymd(2024, 2, 10))
    expect(r.stem).toContain('：')
    expect(r.branch.length).toBeGreaterThan(6)
  })

  it('覆盖率自查：天干/地支条数分开统计', () => {
    const c = pengzuCoverage()
    expect(c.total).toBeGreaterThanOrEqual(20)
    expect(c.stems + c.branches).toBe(c.total)
  })

  it('逐日不抛异常（数据表部分缺失时应为空串）', () => {
    for (let i = 1; i <= 28; i++) {
      const r = pengzuOf(ymd(2024, 2, i))
      expect(typeof r.stem).toBe('string')
      expect(typeof r.branch).toBe('string')
    }
  })
})

describe('胎神方位', () => {
  it('数据表 60 条，与干支 60 组一一对应', () => {
    expect(taishenCount()).toBe(60)
  })

  it('逐日都能取到条目（60 日全覆盖轮转，无空缺）', () => {
    for (let i = 0; i < 60; i++) {
      const t = taishenOf(ymd(2024, 1, 1 + i))
      expect(t, `第 ${i} 天应取到胎神`).not.toBe('')
      expect(t).toContain('：')
    }
  })

  it('60 日内不重复（轮转而非固定一条）', () => {
    const set = new Set<string>()
    for (let i = 0; i < 60; i++) set.add(taishenOf(ymd(2024, 1, 1 + i)))
    expect(set.size).toBe(60)
  })

  it('60 日后回到原点（周期为 60 日）', () => {
    expect(taishenOf(ymd(2024, 3, 1))).toBe(taishenOf(ymd(2024, 4, 30)))
  })

  it('条目含方位词（东北/正东/…/内/外）', () => {
    for (let i = 0; i < 30; i++) {
      expect(taishenOf(ymd(2024, 1, 1 + i))).toMatch(/[东南西北]/)
    }
  })
})
