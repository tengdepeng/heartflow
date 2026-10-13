// ============================================================
// 留光阁 · 目标截止日 单测（OCTA 对标候选 E）
// 关键不变量：
// - 本地日历日口径（禁 UTC 切日）：以「本地时刻」为真源构造 fixture，不用写死 UTC 串。
// - 非法日期静默拒绝（不编造）：2026-02-31 / 2026-13-01 等一律返 false。
// - 不编造：孤儿截止日被 pruneDeadlines 清除。
// - 只呈现不评判：文案只陈述天数，不含评价性措辞。
// ⚠️ 存储隔离：beforeEach 需 createMockStorage + invalidateCache + resetGoalDeadlines
//   （模块级 ref 首次 import 即初始化，替换 localStorage 不会重载）。
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import {
  setDeadline,
  getDeadline,
  deadlineView,
  deadlineOverview,
  daysUntil,
  urgencyOf,
  deadlineText,
  pruneDeadlines,
  resetGoalDeadlines,
} from '../goal-deadline'

/** 以「本地时刻」为真源构造日期（不写死 UTC 串） */
function localDate(offsetDays: number): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offsetDays)
  return d
}
function localKey(offsetDays: number): string {
  const d = localDate(offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetGoalDeadlines()
})

describe('留光阁 · 目标截止日（OCTA 候选 E）', () => {
  it('setDeadline 设置后可读回（本地日历日）', () => {
    expect(setDeadline('g1', localKey(5))).toBe(true)
    expect(getDeadline('g1')).toBe(localKey(5))
  })

  it('setDeadline 接受 ISO 前缀并归一到 YYYY-MM-DD', () => {
    expect(setDeadline('g2', '2027-03-09T10:20:00.000Z')).toBe(true)
    expect(getDeadline('g2')).toBe('2027-03-09')
  })

  it('setDeadline 传 null / 空串 = 清除', () => {
    setDeadline('g3', localKey(3))
    expect(setDeadline('g3', null)).toBe(true)
    expect(getDeadline('g3')).toBeUndefined()
    // 再清一次（已无）返 false，不报错
    expect(setDeadline('g3', null)).toBe(false)
    setDeadline('g4', localKey(3))
    expect(setDeadline('g4', '   ')).toBe(true)
    expect(getDeadline('g4')).toBeUndefined()
  })

  it('setDeadline 非法日期静默拒绝（不编造）', () => {
    // 不存在的日期
    expect(setDeadline('bad1', '2026-02-31')).toBe(false)
    expect(getDeadline('bad1')).toBeUndefined()
    // 月份越界
    expect(setDeadline('bad2', '2026-13-01')).toBe(false)
    // 月份 00
    expect(setDeadline('bad3', '2026-00-15')).toBe(false)
    // 日 00
    expect(setDeadline('bad4', '2026-05-00')).toBe(false)
    // 非日期串
    expect(setDeadline('bad5', 'not-a-date')).toBe(false)
    // 空 goalId
    expect(setDeadline('', '2026-05-01')).toBe(false)
  })

  it('setDeadline 闰年 2024-02-29 有效（合法日期不被误拒）', () => {
    expect(setDeadline('leap', '2024-02-29')).toBe(true)
    expect(getDeadline('leap')).toBe('2024-02-29')
  })

  it('daysUntil 按本地日历日差（今天=0，不受时分秒影响）', () => {
    const now = localDate(0)
    now.setHours(23, 59, 59)
    expect(daysUntil(localKey(0), now)).toBe(0)
    expect(daysUntil(localKey(1), now)).toBe(1)
    expect(daysUntil(localKey(-1), now)).toBe(-1)
    expect(daysUntil(localKey(30), now)).toBe(30)
  })

  it('urgencyOf 分档：overdue/today/soon/upcoming', () => {
    expect(urgencyOf(-3)).toBe('overdue')
    expect(urgencyOf(0)).toBe('today')
    expect(urgencyOf(1)).toBe('soon')
    expect(urgencyOf(3)).toBe('soon')
    expect(urgencyOf(4)).toBe('upcoming')
    expect(urgencyOf(30)).toBe('upcoming')
  })

  it('deadlineText 只陈述天数（中性措辞，无评价/评分）', () => {
    expect(deadlineText(-3)).toBe('已过 3 天')
    expect(deadlineText(0)).toBe('就是今天')
    expect(deadlineText(2)).toBe('还剩 2 天')
    expect(deadlineText(30)).toBe('还有 30 天')
    // 不含催促/评价类词
    for (const d of [-5, 0, 1, 10]) {
      const t = deadlineText(d)
      expect(t).not.toMatch(/必须|赶紧|危险|优秀|糟糕|失败|落后/)
    }
  })

  it('deadlineView 无截止日返回 null；有则给出 daysLeft/urgency/text', () => {
    expect(deadlineView('none')).toBeNull()
    setDeadline('g5', localKey(0))
    const v = deadlineView('g5')
    expect(v).not.toBeNull()
    expect(v!.daysLeft).toBe(0)
    expect(v!.urgency).toBe('today')
    expect(v!.text).toBe('就是今天')
  })

  it('deadlineView 支持传入 now（可测未来/过去）', () => {
    setDeadline('g6', localKey(10))
    // 把 now 推到截止日之后 5 天 → 已过 5 天
    const future = localDate(15)
    const v = deadlineView('g6', future)
    expect(v!.daysLeft).toBe(-5)
    expect(v!.urgency).toBe('overdue')
  })

  it('deadlineOverview 汇总并按紧迫度升序（最紧要在前）', () => {
    setDeadline('far', localKey(30))
    setDeadline('soon', localKey(2))
    setDeadline('today', localKey(0))
    setDeadline('past', localKey(-3))
    const list = deadlineOverview()
    expect(list.map((v) => v.goalId)).toEqual(['past', 'today', 'soon', 'far'])
    expect(list[0].urgency).toBe('overdue')
    expect(list[3].urgency).toBe('upcoming')
  })

  it('deadlineOverview 无数据返回空数组（不编造目标）', () => {
    expect(deadlineOverview()).toEqual([])
  })

  it('pruneDeadlines 清除孤儿映射（目标已删的不留残影）', () => {
    setDeadline('keep', localKey(5))
    setDeadline('gone1', localKey(5))
    setDeadline('gone2', localKey(5))
    const removed = pruneDeadlines(['keep'])
    expect(removed).toBe(2)
    expect(getDeadline('keep')).toBeTruthy()
    expect(getDeadline('gone1')).toBeUndefined()
    expect(getDeadline('gone2')).toBeUndefined()
  })

  it('pruneDeadlines 无孤儿时不动数据（removed=0）', () => {
    setDeadline('a', localKey(1))
    expect(pruneDeadlines(['a'])).toBe(0)
    expect(getDeadline('a')).toBeTruthy()
  })

  it('多个目标可各自持有独立截止日（多目标隔离）', () => {
    setDeadline('m1', localKey(1))
    setDeadline('m2', localKey(7))
    expect(getDeadline('m1')).not.toBe(getDeadline('m2'))
    const list = deadlineOverview()
    expect(list).toHaveLength(2)
  })
})