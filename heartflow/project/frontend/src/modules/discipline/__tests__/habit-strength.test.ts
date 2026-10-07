// ============================================================
// 自律工坊 · 习惯强度模型单测（INCR-529）
// 覆盖：无完成→0、单次→22、连续升、漏打衰减不清零、跳过中性、
// 频率缩放（每周准时≈每日手感）、趋势正负、等级阈值、导出常量。
// ============================================================

import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest'
import {
  computeHabitStrength,
  strengthTrend,
  strengthLevel,
  STRENGTH_BASE_GAMMA,
} from '../habit-strength'
import type { Habit } from '../types'
import { getLocalDateKey } from '../../../utils/time'

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

/** 固定"今天"=2026-03-20 本地正午，使强度/趋势计算可复现 */
const NOW = new Date(2026, 2, 20, 12, 0, 0)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})
afterAll(() => {
  process.env.TZ = ORIGINAL_TZ
})

function d(y: number, m: number, day: number): Date {
  return new Date(y, m - 1, day)
}
function consecutiveKeys(y: number, m: number, day: number, count: number): string[] {
  const out: string[] = []
  let cur = d(y, m, day)
  for (let i = 0; i < count; i++) {
    out.push(getLocalDateKey(cur))
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1)
  }
  return out
}
function makeHabit(frequency: Habit['frequency'], completedDates: string[], skippedDates?: string[]): Habit {
  return {
    id: 'h1',
    title: '测试习惯',
    description: '',
    icon: 'star',
    difficulty: 'easy',
    frequency,
    target: 1,
    streak: 0,
    bestStreak: 0,
    totalCompleted: completedDates.length,
    enabled: true,
    createdAt: '',
    completedDates,
    skippedDates,
  } as Habit
}

describe('computeHabitStrength · 基础', () => {
  it('无完成记录 → 0', () => {
    expect(computeHabitStrength(makeHabit('daily', []))).toBe(0)
  })

  it('单次完成（截至完成当日，含今日）→ 22', () => {
    const h = makeHabit('daily', [getLocalDateKey(d(2026, 3, 1))])
    expect(computeHabitStrength(h, { asOf: d(2026, 3, 1), includeToday: true })).toBe(22)
  })

  it('连续 14 天每日完成（截至最后一天）→ ≥90', () => {
    const k = consecutiveKeys(2026, 3, 1, 14)
    const h = makeHabit('daily', k)
    const v = computeHabitStrength(h, { asOf: d(2026, 3, 14), includeToday: true })
    expect(v).toBeGreaterThanOrEqual(90)
  })
})

describe('computeHabitStrength · 漏打只衰减不清零', () => {
  it('连续完成但中间漏一天 → 衰减但 >0 且低于全勤', () => {
    const fullTen = consecutiveKeys(2026, 3, 1, 10) // day1..day10 全勤
    const full = computeHabitStrength(makeHabit('daily', fullTen), { asOf: d(2026, 3, 10), includeToday: true })

    const gapHabit = makeHabit('daily', consecutiveKeys(2026, 3, 1, 9)) // day1..day9，day10 漏
    const gap = computeHabitStrength(gapHabit, { asOf: d(2026, 3, 10), includeToday: true })

    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThan(full)
  })
})

describe('computeHabitStrength · 跳过中性（桥接不断链）', () => {
  it('同位置"跳过"强度高于同位置"错过"', () => {
    // 跳过：day1..5 完成，day6 跳过，day7..10 完成
    const skipHabit = makeHabit(
      'daily',
      [...consecutiveKeys(2026, 3, 1, 5), ...consecutiveKeys(2026, 3, 7, 4)],
      [getLocalDateKey(d(2026, 3, 6))],
    )
    const skipV = computeHabitStrength(skipHabit, { asOf: d(2026, 3, 10), includeToday: true })

    // 错过：day1..5 完成，day6 漏（未记录），day7..10 完成
    const missHabit = makeHabit('daily', [
      ...consecutiveKeys(2026, 3, 1, 5),
      ...consecutiveKeys(2026, 3, 7, 4),
    ])
    const missV = computeHabitStrength(missHabit, { asOf: d(2026, 3, 10), includeToday: true })

    expect(skipV).toBeGreaterThan(missV)
    expect(missV).toBeGreaterThan(0)
  })
})

describe('computeHabitStrength · 频率缩放（INCR-529 修正点）', () => {
  it('每周习惯每 7 天准时完成 14 次 → ≥85（与每日 14 次手感一致）', () => {
    const k: string[] = []
    let cur = d(2026, 1, 1)
    for (let i = 0; i < 14; i++) {
      k.push(getLocalDateKey(cur))
      cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 7)
    }
    const h = makeHabit('weekly', k)
    const lastDate = new Date(2026, 0, 1)
    lastDate.setDate(lastDate.getDate() + 13 * 7) // 2026-04-03
    const v = computeHabitStrength(h, { asOf: lastDate, includeToday: true })
    expect(v).toBeGreaterThanOrEqual(85)
  })

  it('每周习惯偶尔差 1~2 天完成，不误判为错过（段内重新锚定）', () => {
    // day1 完成，day9 完成（差 8 天，非整 7），day16 完成
    const k = [getLocalDateKey(d(2026, 1, 1)), getLocalDateKey(d(2026, 1, 9)), getLocalDateKey(d(2026, 1, 16))]
    const h = makeHabit('weekly', k)
    const v = computeHabitStrength(h, { asOf: d(2026, 1, 16), includeToday: true })
    // 3 次完成，0 错过（day9 落在 day1+7=day8 之后、day1+14=day15 之前，段内锚定不误判）
    expect(v).toBeGreaterThanOrEqual(50)
  })
})

describe('strengthTrend · 趋势方向', () => {
  it('近期连续完成 → 趋势为正', () => {
    const k = consecutiveKeys(2026, 3, 10, 10) // day10..day19（止于昨天）
    const h = makeHabit('daily', k)
    expect(strengthTrend(h, 30)).toBeGreaterThan(0)
  })

  it('久未打卡（历史连打后长期中断）→ 趋势为负', () => {
    const k = consecutiveKeys(2026, 1, 1, 30) // 1 月整月连打
    const h = makeHabit('daily', k)
    expect(strengthTrend(h, 30)).toBeLessThan(0)
  })
})

describe('strengthLevel · 等级阈值', () => {
  it('边界值正确', () => {
    expect(strengthLevel(0)).toBe('弱')
    expect(strengthLevel(19)).toBe('弱')
    expect(strengthLevel(20)).toBe('中')
    expect(strengthLevel(39)).toBe('中')
    expect(strengthLevel(40)).toBe('稳')
    expect(strengthLevel(64)).toBe('稳')
    expect(strengthLevel(65)).toBe('强')
    expect(strengthLevel(84)).toBe('强')
    expect(strengthLevel(85)).toBe('极强')
  })
})

describe('导出常量', () => {
  it('STRENGTH_BASE_GAMMA = 0.22', () => {
    expect(STRENGTH_BASE_GAMMA).toBe(0.22)
  })
})
