// ============================================================
// 身体温室 · 跨域因素关联测试（INCR-595）
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  BODY_FACTOR_KEYS,
  BODY_FACTOR_META,
  BODY_FACTORS_DISCLAIMER,
  BODY_FACTORS_MIN_DAYS,
  BODY_FACTORS_MIN_RATED_DAYS,
  BODY_FACTORS_WINDOW_DAYS,
  collectDayFactors,
  bodyScoreByDay,
  factorImpact,
  rankFactors,
  analyzeBodyFactors,
  bodyFactorsInsight,
} from '../body-factors'
import type { BodyFactorEntry, BodySelfRating, FactorImpact } from '../body-factors'
import { getLocalDateKey } from '../../../utils/time'
import { checkNeutrality } from '../../constitution/neutrality-checker'

/** n 天前的本地日键（相对今天，保证落在默认窗口内） */
function dayKeyBefore(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return getLocalDateKey(d)
}

function entry(factor: BodyFactorEntry['factor'], n: number, amount: number): BodyFactorEntry {
  return { factor, date: dayKeyBefore(n), amount }
}

// ============================================================
// 聚合
// ============================================================

describe('collectDayFactors（按本地日历日聚合）', () => {
  it('聚合睡眠/运动/饮水/专注/情绪，同日同类累加、情绪取均价态', () => {
    const d1 = dayKeyBefore(1)
    const d2 = dayKeyBefore(2)
    const dfs = collectDayFactors([
      entry('sleep', 1, 480),
      entry('sleep', 1, 60),
      entry('exercise', 1, 30),
      entry('water', 2, 500),
      entry('focus', 2, 25),
      entry('emotion', 2, 1),
      entry('emotion', 2, -1),
    ])
    expect(dfs).toHaveLength(2)
    const a = dfs.find(d => d.date === d1)!
    expect(a.values.sleep).toBe(540)
    expect(a.values.exercise).toBe(30)
    expect(a.values.water).toBeUndefined()
    const b = dfs.find(d => d.date === d2)!
    expect(b.values.water).toBe(500)
    expect(b.values.focus).toBe(25)
    expect(b.values.emotion).toBe(0)
  })

  it('忽略非正数数量、未知因素与无效日期', () => {
    const dfs = collectDayFactors([
      entry('water', 0, 0),
      entry('sleep', 0, -5),
      { factor: 'exercise', date: 'bad-key', at: '', amount: 30 },
      { factor: 'unknown' as any, date: dayKeyBefore(0), amount: 10 },
    ])
    expect(dfs).toHaveLength(0)
  })

  it('可由 at 时间戳归属到本地日', () => {
    const d = new Date()
    d.setDate(d.getDate() - 3)
    d.setHours(12, 0, 0, 0)
    const dfs = collectDayFactors([{ factor: 'focus', at: d.toISOString(), amount: 40 }])
    expect(dfs).toHaveLength(1)
    expect(dfs[0].date).toBe(getLocalDateKey(d))
  })

  it('窗口外的记录被剔除，窗口内按日期升序', () => {
    const old = new Date()
    old.setDate(old.getDate() - 400)
    const dfs = collectDayFactors(
      [
        { factor: 'sleep', date: getLocalDateKey(old), amount: 480 },
        entry('sleep', 5, 400),
        entry('sleep', 1, 500),
      ],
      60,
    )
    expect(dfs.map(d => d.date)).toEqual([dayKeyBefore(5), dayKeyBefore(1)])
  })
})

describe('bodyScoreByDay（当日身体自评）', () => {
  it('同日多条取均值，非正数与非法日键忽略', () => {
    const m = bodyScoreByDay([
      { date: dayKeyBefore(1), score: 80 },
      { date: dayKeyBefore(1), score: 60 },
      { date: dayKeyBefore(2), score: 0 },
      { date: 'x', score: 50 },
    ])
    expect(m.get(dayKeyBefore(1))).toBe(70)
    expect(m.has(dayKeyBefore(2))).toBe(false)
  })
})

// ============================================================
// 关联与榜单
// ============================================================

function ratingsFrom(pairs: Array<[number, number]>): BodySelfRating[] {
  return pairs.map(([n, score]) => ({ date: dayKeyBefore(n), score }))
}

describe('factorImpact（有因素日 vs 无因素日）', () => {
  it('样本充足时给出均值与差值', () => {
    const dayFactors = collectDayFactors([entry('sleep', 1, 480), entry('sleep', 2, 480)])
    const scores = bodyScoreByDay(
      ratingsFrom([[1, 80], [2, 80], [3, 60], [4, 60], [5, 60], [6, 60]]),
    )
    const imp = factorImpact('sleep', dayFactors, scores)
    expect(imp.withDays).toBe(2)
    expect(imp.withoutDays).toBe(4)
    expect(imp.withFactor).toBe(80)
    expect(imp.withoutFactor).toBe(60)
    expect(imp.delta).toBe(20)
    expect(imp.hasSignal).toBe(true)
    expect(imp.label).toBe('睡眠')
  })

  it('任一侧样本不足时不给差值', () => {
    const dayFactors = collectDayFactors([entry('water', 1, 500)])
    const scores = bodyScoreByDay(ratingsFrom([[1, 80], [2, 60], [3, 60]]))
    const imp = factorImpact('water', dayFactors, scores)
    expect(imp.withDays).toBe(1)
    expect(imp.withoutDays).toBe(2)
    expect(imp.delta).toBeNull()
    expect(imp.hasSignal).toBe(false)
    expect(BODY_FACTORS_MIN_DAYS).toBe(2)
  })
})

describe('rankFactors（影响力榜）', () => {
  it('按 |delta| 降序、同差值按有效样本多者优先', () => {
    const mk = (factor: FactorImpact['factor'], delta: number | null, days: number): FactorImpact => ({
      factor, label: factor, withFactor: 0, withoutFactor: 0, delta,
      withDays: days, withoutDays: days, hasSignal: delta !== null,
    })
    const ranked = rankFactors([mk('sleep', 5, 3), mk('water', -12, 2), mk('focus', null, 1)])
    expect(ranked.map(r => r.factor)).toEqual(['water', 'sleep', 'focus'])
  })
})

describe('analyzeBodyFactors + bodyFactorsInsight', () => {
  it('一站式分析：聚合因素、对照自评、给出榜单', () => {
    const entries: BodyFactorEntry[] = [entry('sleep', 1, 480), entry('sleep', 2, 480)]
    const ratings = ratingsFrom([[1, 80], [2, 80], [3, 60], [4, 60], [5, 60], [6, 60]])
    const r = analyzeBodyFactors(entries, ratings)
    expect(r.ratedDays).toBe(6)
    expect(r.factorDays).toBe(2)
    expect(r.windowDays).toBe(BODY_FACTORS_WINDOW_DAYS)
    expect(r.impacts).toHaveLength(BODY_FACTOR_KEYS.length)
    expect(r.disclaimer).toBe(BODY_FACTORS_DISCLAIMER)

    const insight = bodyFactorsInsight(r)
    expect(insight).toContain('睡眠')
    expect(insight).toContain('仅供参考')
  })

  it('自评天数不足时给出积累提示', () => {
    const r = analyzeBodyFactors([entry('sleep', 1, 480)], ratingsFrom([[1, 80], [2, 60]]))
    expect(r.ratedDays).toBeLessThan(BODY_FACTORS_MIN_RATED_DAYS)
    expect(bodyFactorsInsight(r)).toContain('先积累')
  })
})

// ============================================================
// 中性文案（过 neutrality-checker）
// ============================================================

describe('中性文案（过 neutrality-checker）', () => {
  it('声明、因素标签与洞察描述均无中性命中', () => {
    const r = analyzeBodyFactors(
      [entry('sleep', 1, 480), entry('sleep', 2, 480)],
      ratingsFrom([[1, 80], [2, 80], [3, 60], [4, 60], [5, 60], [6, 60]]),
    )
    const texts = [
      BODY_FACTORS_DISCLAIMER,
      ...BODY_FACTOR_KEYS.map(k => BODY_FACTOR_META[k].label),
      bodyFactorsInsight(r),
      bodyFactorsInsight(analyzeBodyFactors([], ratingsFrom([[1, 80]]))),
    ]
    for (const t of texts) {
      expect(checkNeutrality(t).flag, t).toBe(false)
    }
  })
})
