import { describe, it, expect } from 'vitest'
import { computeMilestoneValue } from '../milestones'
import { roundMoney, sumMoney } from '../money'
import type { RewardRecord, RewardMilestone } from '../types'

function rec(partial: Partial<RewardRecord> & { amount: number; type: 'income' | 'expense' }): RewardRecord {
  return {
    id: Math.random().toString(36).slice(2),
    category: partial.type === 'income' ? 'salary' : 'tools',
    description: 't',
    recordedAt: new Date().toISOString(),
    ...partial,
  } as RewardRecord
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
