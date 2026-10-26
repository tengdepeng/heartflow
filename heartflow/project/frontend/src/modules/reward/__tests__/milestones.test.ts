import { describe, it, expect, vi } from 'vitest'
import { computeMilestoneValue } from '../milestones'
import { roundMoney, sumMoney } from '../money'
import type { WorkRewardRecord, RewardMilestone } from '../types'

function rec(partial: Partial<WorkRewardRecord> & { amount: number; type: 'income' | 'expense' }): WorkRewardRecord {
  return {
    id: Math.random().toString(36).slice(2),
    category: partial.type === 'income' ? 'salary' : 'tools',
    description: 't',
    recordedAt: new Date().toISOString(),
    ...partial,
  } as WorkRewardRecord
}

function ms(partial: Partial<RewardMilestone> & { triggerType: RewardMilestone['triggerType']; threshold: number }): RewardMilestone {
  return {
    id: Math.random().toString(36).slice(2),
    title: 't',
    description: 't',
    achieved: false,
    reward: 'r',
    ...partial,
  } as RewardMilestone
}

describe('roundMoney（金额精度 · 正确半进位）', () => {
  it('常规值：2 位归整不引入误差', () => {
    expect(roundMoney(19.99)).toBeCloseTo(19.99, 9)
    expect(roundMoney(10000)).toBeCloseTo(10000, 9)
  })

  it('经典浮点半进位：2.675 归整到 2.68', () => {
    expect(roundMoney(2.675)).toBeCloseTo(2.68, 9)
  })
})

describe('sumMoney（金额累加 · 归整到分，避免长串浮点误差）', () => {
  it('判别力：10 × 0.1 裸浮点求和 = 0.9999999999999999（< 1.0），归整后应为 1.0', () => {
    const raw = Array.from({ length: 10 }, () => 0.1).reduce((s, v) => s + v, 0)
    expect(raw < 1.0).toBe(true) // 裸浮点确实落在阈值下方（复现静默漏判）
    expect(sumMoney(Array.from({ length: 10 }, () => 0.1))).toBeCloseTo(1.0, 9)
    expect(sumMoney(Array.from({ length: 10 }, () => 0.1)) >= 1.0).toBe(true)
  })
})

describe('computeMilestoneValue（里程碑触发值 · 浮点累加喂阈值）', () => {
  it('判别力：income-total 10 笔 0.1 累计应达 1.0，浮点误差下静默漏发 → 归整后达标', () => {
    const now = new Date()
    const records = Array.from({ length: 10 }, () => rec({ type: 'income', amount: 0.1, recordedAt: now.toISOString() }))
    const m = ms({ triggerType: 'income-total', threshold: 1.0 })
    const v = computeMilestoneValue(records, m, now)
    expect(v).toBeCloseTo(1.0, 9)
    // 与 checkMilestones 同款判定：归整后 1.0 >= 1.0 成立（未归整则 0.9999… 静默漏判）
    expect(v >= m.threshold).toBe(true)
  })

  it('income-total：整额求和不受影响（回归守卫）', () => {
    const now = new Date()
    const records = [rec({ type: 'income', amount: 10000, recordedAt: now.toISOString() })]
    const v = computeMilestoneValue(records, ms({ triggerType: 'income-total', threshold: 10000 }), now)
    expect(v).toBeCloseTo(10000, 9)
    expect(v >= 10000).toBe(true)
  })

  it('income-single：单笔最大值归整', () => {
    const now = new Date()
    const records = [
      rec({ type: 'income', amount: 4999.99, recordedAt: now.toISOString() }),
      rec({ type: 'income', amount: 5000.0, recordedAt: now.toISOString() }),
    ]
    const v = computeMilestoneValue(records, ms({ triggerType: 'income-single', threshold: 5000 }), now)
    expect(v).toBeCloseTo(5000, 9)
    expect(v >= 5000).toBe(true)
  })

  it('savings-rate：当月收入 200 / 支出 100 → 储蓄率 50%（回归守卫）', () => {
    const now = new Date()
    const records = [
      rec({ type: 'income', amount: 200, recordedAt: now.toISOString() }),
      rec({ type: 'expense', amount: 100, recordedAt: now.toISOString() }),
    ]
    const v = computeMilestoneValue(records, ms({ triggerType: 'savings-rate', threshold: 50 }), now)
    expect(v).toBe(50)
    expect(v >= 50).toBe(true)
  })
})

describe('getStats（统计聚合 · 浮点归整到分）', () => {
  /**
   * 预置 storage 记录再挂载——绕开 useRewardMilestones() 创建时 fire-and-forget load()
   * 与 addRecord await 链的竞态（该竞态会中途覆写 records.value，导致记录部分丢失）。
   */
  async function mountWith(records: unknown[]) {
    const { createMockStorage } = await import('../../../engine/storage/__tests__/test-utils')
    const { invalidateCache } = await import('../../../engine/storage/core')
    const storage = createMockStorage()
    storage.setItem('heartflow:storage', JSON.stringify({
      version: 10,
      kvStore: { rewards: records },
      sessions: [],
      crystals: [],
    }))
    ;(globalThis as any).localStorage = storage
    invalidateCache()
    vi.resetModules()
    const mod = await import('../milestones')
    const m = mod.useRewardMilestones()
    await m.load() // 确保创建时的异步 load 已 settle，records.value 即预置数据
    return m
  }

  const rec = (type: 'income' | 'expense', amount: number, category = type === 'income' ? 'salary' : 'tools') => ({
    id: Math.random().toString(36).slice(2),
    type,
    category,
    description: 't',
    amount,
    recordedAt: new Date().toISOString(),
  })

  it('判别力：10 笔 0.1 收入的 totalIncome 应归整为 1.0（裸浮点为 0.999…）', async () => {
    const m = await mountWith(Array.from({ length: 10 }, () => rec('income', 0.1)))
    const s = m.getStats()
    // 裸 reduce 会得 0.9999999999999999；归整后必须精确 1
    expect(s.totalIncome).toBe(1)
    expect(s.recordCount).toBe(10)
  })

  it('净额/月差额同样归整（income - expense 不残留浮点尾）', async () => {
    const m = await mountWith([rec('income', 0.3), rec('expense', 0.1)])
    const s = m.getStats()
    expect(s.netBalance).toBeCloseTo(0.2, 9)
    expect(s.monthBalance).toBeCloseTo(0.2, 9)
  })

  it('整额统计不受影响（回归守卫）', async () => {
    const m = await mountWith([rec('income', 10000), rec('expense', 3500)])
    const s = m.getStats()
    expect(s.totalIncome).toBe(10000)
    expect(s.totalExpense).toBe(3500)
    expect(s.netBalance).toBe(6500)
  })

  it('分类分布归整到分（多笔 0.1 同分类不漂移）', async () => {
    const m = await mountWith(Array.from({ length: 10 }, () => rec('income', 0.1)))
    const s = m.getStats()
    expect(s.incomeDistribution.salary).toBe(1)
  })

  it('月度趋势的 balance 归整（收入 0.3 - 支出 0.1 = 0.2）', async () => {
    const m = await mountWith([rec('income', 0.3), rec('expense', 0.1)])
    const s = m.getStats()
    const cur = s.monthlyTrend[s.monthlyTrend.length - 1]
    expect(cur.income).toBeCloseTo(0.3, 9)
    expect(cur.expense).toBeCloseTo(0.1, 9)
    expect(cur.balance).toBeCloseTo(0.2, 9)
  })
})
