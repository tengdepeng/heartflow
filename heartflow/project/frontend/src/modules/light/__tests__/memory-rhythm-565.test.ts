// ============================================================
// INCR-565：呈现式记忆节律引擎测试（补 #96/#97/#98/#99）
// 覆盖 #96 叙事自我连续性 / #97 回忆高斯隆起 / #98 回忆检索成本 / #99 叙事效用 U_nar
// 判别力前提：TZ=Asia/Shanghai；事件 at 用本地时间字符串（无 Z）；
// 引擎 now 由测试显式注入，避免依赖系统时钟。
// 隔离文件：不改动 INCR-561 已提交的 memory-rhythm.test.ts。
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, afterAll } from 'vitest'
import {
  narrativeContinuity,
  reminiscenceGaussian,
  recallCost,
  narrativeUtility,
  type MemoryEvent,
} from '../memory-rhythm'

afterAll(() => {
  process.env.TZ = ORIGINAL_TZ
})

/** 测试基准时刻：本地 2026-10-10 12:00:00 */
const NOW = new Date(2026, 9, 10, 12, 0, 0).getTime()

function ev(id: string, at: string, over: Partial<MemoryEvent> = {}): MemoryEvent {
  return { id, at, kind: 'intention', ...over }
}

describe('INCR-565 #96 叙事自我连续性', () => {
  it('空输入：全零', () => {
    const c = narrativeContinuity([], NOW)
    expect(c.spanDays).toBe(0)
    expect(c.activeMonths).toBe(0)
    expect(c.monthsInSpan).toBe(0)
    expect(c.coverage).toBe(0)
    expect(c.activeStreakMonths).toBe(0)
    expect(c.continuityScore).toBe(0)
  })

  it('活跃月份数 = 不同年月桶数', () => {
    const events = [
      ev('a', '2026-08-15T12:00:00'),
      ev('b', '2026-09-20T12:00:00'),
      ev('c', '2026-10-01T12:00:00'),
    ]
    const c = narrativeContinuity(events, NOW)
    expect(c.activeMonths).toBe(3)
    expect(c.spanDays).toBeGreaterThan(50)
  })

  it('覆盖度与连续性评分均在 [0,1] / [0,100]', () => {
    const events = [
      ev('a', '2026-10-09T12:00:00'),
      ev('b', '2026-06-10T12:00:00'),
      ev('c', '2025-12-01T12:00:00'),
    ]
    const c = narrativeContinuity(events, NOW)
    expect(c.coverage).toBeGreaterThanOrEqual(0)
    expect(c.coverage).toBeLessThanOrEqual(1)
    expect(c.continuityScore).toBeGreaterThanOrEqual(0)
    expect(c.continuityScore).toBeLessThanOrEqual(100)
  })

  it('本地年月归桶：跨月同日不会误并（8月与10月算两月）', () => {
    const events = [
      ev('a', '2026-08-31T12:00:00'),
      ev('b', '2026-10-01T12:00:00'),
    ]
    const c = narrativeContinuity(events, NOW)
    expect(c.activeMonths).toBe(2)
  })
})

describe('INCR-565 #97 回忆高斯隆起', () => {
  it('空输入：曲线 25 点、平均权重 0、隆起峰 0', () => {
    const g = reminiscenceGaussian([], NOW)
    expect(g.curve.length).toBe(25)
    expect(g.avgWeight).toBe(0)
    expect(g.peakAgeDays).toBe(0)
  })

  it('近事件权重高于远事件（高斯衰减方向正确）', () => {
    const events = [
      ev('near', '2026-10-10T12:00:00'), // 年龄 ≈ 0
      ev('far', '2025-10-10T12:00:00'), // ~365 天
    ]
    const g = reminiscenceGaussian(events, NOW)
    const near = g.weights.find((w) => w.id === 'near')!
    const far = g.weights.find((w) => w.id === 'far')!
    expect(near.weight).toBeCloseTo(1, 5)
    expect(far.weight).toBeLessThan(0.2)
    expect(near.weight).toBeGreaterThan(far.weight)
  })

  it('非空时隆起峰 > 0 且不超过最大年龄', () => {
    const events = [
      ev('a', '2026-09-01T12:00:00'),
      ev('b', '2026-09-15T12:00:00'),
      ev('c', '2026-10-05T12:00:00'),
    ]
    const g = reminiscenceGaussian(events, NOW)
    const maxAge = Math.max(...g.weights.map((w) => w.ageDays))
    expect(g.peakAgeDays).toBeGreaterThan(0)
    expect(g.peakAgeDays).toBeLessThanOrEqual(maxAge)
    expect(g.avgWeight).toBeGreaterThan(0)
    expect(g.avgWeight).toBeLessThanOrEqual(1)
  })
})

describe('INCR-565 #98 回忆检索成本', () => {
  it('空输入：空条目、零成本、无最易/最费劲', () => {
    const r = recallCost([], NOW)
    expect(r.entries).toEqual([])
    expect(r.avgCost).toBe(0)
    expect(r.easiest).toBeUndefined()
    expect(r.hardest).toBeUndefined()
  })

  it('近期+已重访+满锚点 成本低于 久远+无重访+无锚点', () => {
    const easy = ev('easy', '2026-10-10T12:00:00', {
      createdAt: '2026-09-01T12:00:00', // 被重访
      anchorCount: 4,
      anchorDone: 4,
    })
    const hard = ev('hard', '2024-10-10T12:00:00') // 久远、无重访、无锚点
    const r = recallCost([easy, hard], NOW)
    const e = r.entries.find((x) => x.id === 'easy')!
    const h = r.entries.find((x) => x.id === 'hard')!
    expect(e.cost).toBeLessThan(h.cost)
    expect(r.easiest!.id).toBe('easy')
    expect(r.hardest!.id).toBe('hard')
    expect(r.avgCost).toBeGreaterThanOrEqual(0)
    expect(r.avgCost).toBeLessThanOrEqual(1)
  })

  it('单次事件成本被 [0,1] 截断', () => {
    const r = recallCost([ev('x', '2026-10-10T12:00:00')], NOW)
    expect(r.entries[0].cost).toBeGreaterThanOrEqual(0)
    expect(r.entries[0].cost).toBeLessThanOrEqual(1)
  })
})

describe('INCR-565 #99 叙事效用 U_nar', () => {
  it('空输入：U_nar 0、各分量 0', () => {
    const u = narrativeUtility([], NOW)
    expect(u.uNar).toBe(0)
    expect(u.components.entropy).toBe(0)
    expect(u.components.salience).toBe(0)
    expect(u.components.continuity).toBe(0)
    expect(u.components.richness).toBe(0)
  })

  it('各分量均在 [0,1]，U_nar 为加权复合且不超过 1', () => {
    const events = [
      ev('a', '2026-10-10T12:00:00', { domain: 'work', status: 'bloom', tier: 'vision', createdAt: '2026-10-10T12:00:00' }),
      ev('b', '2026-09-10T12:00:00', { domain: 'health', status: 'growing', tier: 'target', createdAt: '2026-08-01T12:00:00' }),
      ev('c', '2026-08-10T12:00:00', { domain: 'work' }),
    ]
    const u = narrativeUtility(events, NOW)
    const c = u.components
    expect(c.entropy).toBeGreaterThanOrEqual(0)
    expect(c.entropy).toBeLessThanOrEqual(1)
    expect(c.salience).toBeGreaterThanOrEqual(0)
    expect(c.salience).toBeLessThanOrEqual(1)
    expect(c.continuity).toBeGreaterThanOrEqual(0)
    expect(c.continuity).toBeLessThanOrEqual(1)
    expect(c.richness).toBeGreaterThanOrEqual(0)
    expect(c.richness).toBeLessThanOrEqual(1)
    const expected = Math.min(1, c.entropy * 0.3 + c.salience * 0.3 + c.continuity * 0.2 + c.richness * 0.2)
    expect(u.uNar).toBeCloseTo(expected, 6)
    expect(u.uNar).toBeGreaterThan(0)
    expect(u.uNar).toBeLessThanOrEqual(1)
  })
})
