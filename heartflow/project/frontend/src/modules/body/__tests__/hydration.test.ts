// ============================================================
// 补水分析引擎测试（INCR-590）
// 个性化目标 / 进度 / 逐日补水 / 容量格式化 / 本地日键
// ============================================================
const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  computeWaterGoal,
  hydrationProgress,
  hydrationAdvice,
  waterIntakeByDay,
  todayWaterIntake,
  todayExerciseMinutes,
  latestWeightKg,
  formatWaterVolume,
  HYDRATION_ML_PER_KG,
  HYDRATION_ML_PER_EXERCISE_MIN,
  DEFAULT_BODY_WEIGHT_KG,
  WATER_GOAL_MIN_ML,
  WATER_GOAL_MAX_ML,
} from '../hydration'
import type { BodyMetric, BodyMetricType } from '../types'
import { getLocalDateKey } from '../../../utils/time'

const NOW = new Date(2026, 2, 15, 10, 0, 0) // 本地 2026-03-15 10:00

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => { vi.useRealTimers() })
afterAll(() => { process.env.TZ = ORIGINAL_TZ })

function mkMetric(
  type: BodyMetricType,
  value: number,
  date: string,
  timestamp = `${date}T10:00:00.000Z`,
): BodyMetric {
  return { id: `${type}_${value}_${date}`, type, value, unit: '', timestamp, date }
}

describe('computeWaterGoal · 个性化参考目标', () => {
  it('缺体重时按默认体重 × 30ml/kg 估算', () => {
    expect(computeWaterGoal()).toBe(DEFAULT_BODY_WEIGHT_KG * HYDRATION_ML_PER_KG)
    expect(computeWaterGoal(null, null)).toBe(1800)
  })

  it('体重 × 30ml/kg + 活动量 × 8ml/分钟', () => {
    expect(computeWaterGoal(70, 0)).toBe(2100)
    expect(computeWaterGoal(70, 30)).toBe(2100 + 30 * HYDRATION_ML_PER_EXERCISE_MIN)
    expect(computeWaterGoal(70, 30)).toBe(2340)
  })

  it('过低/过高目标被夹取到区间内', () => {
    expect(computeWaterGoal(20, 0)).toBe(WATER_GOAL_MIN_ML)
    expect(computeWaterGoal(300, 0)).toBe(WATER_GOAL_MAX_ML)
  })

  it('非法入参回落默认体重且忽略活动量', () => {
    expect(computeWaterGoal(NaN, NaN)).toBe(1800)
    expect(computeWaterGoal(-10, -5)).toBe(1800)
  })
})

describe('hydrationProgress · 进度对照', () => {
  it('无记录为 empty 且进度 0', () => {
    const p = hydrationProgress(0, 2000)
    expect(p.status).toBe('empty')
    expect(p.percent).toBe(0)
    expect(p.hasIntake).toBe(false)
    expect(p.remainingMl).toBe(2000)
  })

  it('记录中为 partial', () => {
    const p = hydrationProgress(500, 2000)
    expect(p.status).toBe('partial')
    expect(p.percent).toBe(25)
    expect(p.remainingMl).toBe(1500)
    expect(p.overMl).toBe(0)
  })

  it('达 80% 为 near', () => {
    expect(hydrationProgress(1600, 2000).status).toBe('near')
  })

  it('恰好达标为 reached，超出为 over 且进度封顶 100', () => {
    const reached = hydrationProgress(2000, 2000)
    expect(reached.status).toBe('reached')
    expect(reached.percent).toBe(100)
    expect(reached.overMl).toBe(0)

    const over = hydrationProgress(2600, 2000)
    expect(over.status).toBe('over')
    expect(over.percent).toBe(100)
    expect(over.overMl).toBe(600)
    expect(over.remainingMl).toBe(0)
  })

  it('非法目标回落默认目标', () => {
    expect(hydrationProgress(1000, 0).goalMl).toBe(2000)
  })
})

describe('hydrationAdvice · 中性陈述', () => {
  it('未记录时给出非催促提示', () => {
    expect(hydrationAdvice(hydrationProgress(0, 2000))).toContain('还没有补水记录')
  })

  it('记录中描述已记录与距目标量', () => {
    const t = hydrationAdvice(hydrationProgress(500, 2000))
    expect(t).toContain('已记录 500 ml')
    expect(t).toContain('距参考目标 1.5 L')
  })

  it('超出时描述超出量', () => {
    expect(hydrationAdvice(hydrationProgress(2600, 2000))).toContain('超出参考目标 600 ml')
  })
})

describe('waterIntakeByDay / todayWaterIntake · 逐日补水', () => {
  it('近 7 日升序且含今天，同日多条合并', () => {
    const today = getLocalDateKey(NOW)
    const yest = getLocalDateKey(new Date(2026, 2, 14, 12, 0, 0))
    const days = waterIntakeByDay([
      mkMetric('water', 300, today),
      mkMetric('water', 250, today),
      mkMetric('water', 1500, yest),
    ], 7)
    expect(days.length).toBe(7)
    expect(days[days.length - 1].date).toBe(today)
    expect(days[days.length - 1].ml).toBe(550)
    expect(days[days.length - 2].ml).toBe(1500)
  })

  it('非 water 指标被忽略', () => {
    const today = getLocalDateKey(NOW)
    const days = waterIntakeByDay([mkMetric('exercise', 30, today)], 7)
    expect(days.every(d => !d.hasData)).toBe(true)
  })

  it('今日合计只算本地当天', () => {
    const today = getLocalDateKey(NOW)
    expect(todayWaterIntake([
      mkMetric('water', 400, today),
      mkMetric('water', 300, '2026-03-14'),
    ])).toBe(400)
  })

  it('缺 date 字段时按 timestamp 的本地日兜底', () => {
    // 本地 03-15 00:30 → UTC 仍是 03-14
    const early = new Date(2026, 2, 15, 0, 30, 0)
    const metric: BodyMetric = {
      id: 'w-fallback', type: 'water', value: 250, unit: '',
      timestamp: early.toISOString(), date: '',
    }
    expect(early.toISOString().slice(0, 10)).toBe('2026-03-14')
    expect(todayWaterIntake([metric])).toBe(250)
  })

  it('今日运动合计按本地当天', () => {
    const today = getLocalDateKey(NOW)
    expect(todayExerciseMinutes([
      mkMetric('exercise', 20, today),
      mkMetric('exercise', 15, today),
      mkMetric('exercise', 60, '2026-03-14'),
    ])).toBe(35)
  })
})

describe('latestWeightKg · 体重来源', () => {
  it('取时间戳最新的体重记录', () => {
    expect(latestWeightKg([
      mkMetric('weight', 68, '2026-03-13', '2026-03-13T10:00:00.000Z'),
      mkMetric('weight', 66, '2026-03-15', '2026-03-15T10:00:00.000Z'),
      mkMetric('weight', 67, '2026-03-14', '2026-03-14T10:00:00.000Z'),
    ])).toBe(66)
  })

  it('无体重记录返回 null', () => {
    expect(latestWeightKg([mkMetric('water', 500, '2026-03-15')])).toBeNull()
  })
})

describe('formatWaterVolume · 容量文案', () => {
  it('小于 1000 显示 ml，大于等于 1000 显示 L', () => {
    expect(formatWaterVolume(250)).toBe('250 ml')
    expect(formatWaterVolume(1500)).toBe('1.5 L')
    expect(formatWaterVolume(2000)).toBe('2 L')
    expect(formatWaterVolume(0)).toBe('0 ml')
  })
})