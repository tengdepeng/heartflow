// ============================================================
// body 域 · 今日决策引擎测试（#114）
// 覆盖：三档判断、驱动可追溯、缺数据不臆测、置信度、事件组装
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, beforeEach, afterEach, afterAll, vi } from 'vitest'
import {
  buildTodayDecision,
  decideFromTimeline,
  TODAY_DECISION_DISCLAIMER,
  type TodayDecisionInput,
} from '../today-decision'
import type { RecoveryResult } from '../recovery-score'
import type { SleepDebtResult } from '../sleep-analysis'
import type { TrainingStatusResult } from '../training-load'
import type { AnomalyReport } from '../health-anomaly'
import type { HealthEvent } from '../health-timeline'

function recovery(overrides: Partial<RecoveryResult> = {}): RecoveryResult {
  return {
    date: '2026-03-15',
    score: 70,
    level: 'steady',
    components: [],
    componentCount: 2,
    sleepMinutes: 420,
    restingBpm: 62,
    hrv: null,
    restingHrBaseline: 64,
    hrvBaseline: null,
    hasData: true,
    ...overrides,
  }
}

function debt(overrides: Partial<SleepDebtResult> = {}): SleepDebtResult {
  return {
    windowDays: 7,
    goalMinutes: 480,
    recordedDays: 5,
    avgMinutes: 430,
    cumulativeMinutes: -250,
    debtMinutes: 0,
    surplusMinutes: 250,
    perDay: [],
    hasData: true,
    ...overrides,
  }
}

function load(overrides: Partial<TrainingStatusResult> = {}): TrainingStatusResult {
  return {
    key: 'steady',
    label: '负荷平稳',
    detail: '近 7 天负荷与近 4 周相近。',
    ratio: 1,
    acuteLoad: 100,
    chronicWeeklyLoad: 100,
    activeDays: 10,
    ...overrides,
  }
}

function anomaly(critical = 0, total = 0): AnomalyReport {
  return {
    totalAnomalies: total,
    bySeverity: { critical, warning: total - critical, info: 0 },
    byCategory: {
      metric_deviation: 0, sleep_disorder: 0, trend_reversal: 0,
      correlation_alert: 0, consistency_break: 0, threshold_breach: 0,
    },
    anomalies: [],
    riskScore: 0,
    generatedAt: '2026-03-15T02:00:00.000Z',
    overallAssessment: '',
    priorityActions: [],
  }
}

function input(overrides: Partial<TodayDecisionInput> = {}): TodayDecisionInput {
  return {
    date: '2026-03-15',
    recovery: recovery(),
    sleepDebt: debt(),
    loadStatus: load(),
    anomalyReport: null,
    ...overrides,
  }
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 2, 15, 10, 0, 0)) })
afterEach(() => { vi.useRealTimers() })
afterAll(() => { process.env.TZ = ORIGINAL_TZ })

describe('buildTodayDecision · 纯函数核心', () => {
  it('全无数据 → unknown，列全缺口，动作是补记录', () => {
    const d = buildTodayDecision(input({
      recovery: null, sleepDebt: null, loadStatus: null,
    }))
    expect(d.verdict).toBe('unknown')
    expect(d.headline).toBe('先补几条记录')
    expect(d.score).toBeNull()
    expect(d.drivers).toHaveLength(0)
    expect(d.missingData).toHaveLength(3)
    expect(d.missingData.some((s) => s.includes('恢复分'))).toBe(true)
    expect(d.missingData.some((s) => s.includes('训练负荷'))).toBe(true)
    expect(d.actions.map((a) => a.id)).toEqual(['log-sleep', 'log-resting-hr'])
    expect(d.confidence).toBe('low')
    expect(d.disclaimer).toBe(TODAY_DECISION_DISCLAIMER)
  })

  it('恢复分偏低 → rest，恢复分是 caution 驱动，动作不带加练', () => {
    const d = buildTodayDecision(input({
      recovery: recovery({ score: 52, level: 'low' }),
    }))
    expect(d.verdict).toBe('rest')
    expect(d.score).toBe(52)
    const driver = d.drivers.find((x) => x.key === 'recovery')!
    expect(driver.direction).toBe('caution')
    expect(driver.detail).toContain('52 分')
    expect(d.actions.map((a) => a.id)).toEqual(['sleep-earlier', 'gentle-move'])
  })

  it('恢复分充沛 + 睡眠无欠 + 负荷平稳 → push，需两项支撑', () => {
    const d = buildTodayDecision(input({
      recovery: recovery({ score: 88, level: 'ample' }),
      sleepDebt: debt({ debtMinutes: 20 }),
    }))
    expect(d.verdict).toBe('push')
    expect(d.headline).toBe('可以稍微推进一点')
    expect(d.actions.map((a) => a.id)).toEqual(['plan-move', 'keep-sleep'])
    expect(d.confidence).toBe('high')
  })

  it('只有恢复分充沛但睡眠债缺数据 → 不推进，只给 steady', () => {
    const d = buildTodayDecision(input({
      recovery: recovery({ score: 90, level: 'ample' }),
      sleepDebt: null,
    }))
    expect(d.verdict).toBe('steady')
    expect(d.missingData.some((s) => s.includes('睡眠债务'))).toBe(true)
    expect(d.confidence).toBe('medium')
  })

  it('睡眠净欠超 3 小时 → rest，即使恢复分不错', () => {
    const d = buildTodayDecision(input({
      recovery: recovery({ score: 78, level: 'steady' }),
      sleepDebt: debt({ debtMinutes: 200 }),
    }))
    expect(d.verdict).toBe('rest')
    expect(d.drivers.find((x) => x.key === 'sleepDebt')?.direction).toBe('caution')
  })

  it('负荷偏高或异常级别高 → rest，均保留可追溯驱动', () => {
    const byLoad = buildTodayDecision(input({
      loadStatus: load({ key: 'higher', label: '负荷偏高', detail: '近 7 天高于近 4 周。' }),
    }))
    expect(byLoad.verdict).toBe('rest')
    expect(byLoad.drivers.find((x) => x.key === 'load')?.direction).toBe('caution')

    const byAnomaly = buildTodayDecision(input({
      anomalyReport: anomaly(1, 3),
    }))
    expect(byAnomaly.verdict).toBe('rest')
    expect(byAnomaly.drivers.find((x) => x.key === 'anomaly')?.detail).toContain('1 条级别较高')
  })

  it('有数据且无异常 → anomaly 记 support，不是「没数据」', () => {
    const d = buildTodayDecision(input({ anomalyReport: anomaly(0, 0) }))
    expect(d.drivers.find((x) => x.key === 'anomaly')?.direction).toBe('support')
  })

  it('动作数组是副本，外部改动不污染下一次调用', () => {
    const a = buildTodayDecision(input())
    a.actions[0].label = '改坏了'
    const b = buildTodayDecision(input())
    expect(b.actions[0].label).not.toBe('改坏了')
  })
})

describe('decideFromTimeline · 事件组装', () => {
  it('从 HealthEvent[] 重建恢复分与睡眠债，缺负荷时明说', () => {
    const ev = (id: string, day: string, kind: HealthEvent['kind'], value: number, extra: Partial<HealthEvent> = {}): HealthEvent => ({
      id, kind, value, at: `${day}T02:00:00.000Z`, localDate: day,
      source: 'manual', rawRef: { key: 'test', id }, ...extra,
    })
    const events: HealthEvent[] = [
      ev('sl1', '2026-03-13', 'sleep', 420),
      ev('sl2', '2026-03-14', 'sleep', 420),
      ev('sl3', '2026-03-15', 'sleep', 420),
      ev('r1', '2026-03-13', 'resting_hr', 62),
      ev('r1:hrv', '2026-03-13', 'hrv', 55),
      ev('r2', '2026-03-14', 'resting_hr', 62),
      ev('r2:hrv', '2026-03-14', 'hrv', 55),
      ev('r3', '2026-03-15', 'resting_hr', 62),
      ev('r3:hrv', '2026-03-15', 'hrv', 55),
      ev('m1', '2026-03-15', 'metric', 65, { detail: { metricType: 'weight' } }),
    ]

    const d = decideFromTimeline(events, { refDate: '2026-03-15' })
    expect(d.date).toBe('2026-03-15')
    expect(d.score).not.toBeNull()
    expect(d.drivers.some((x) => x.key === 'recovery')).toBe(true)
    expect(d.drivers.some((x) => x.key === 'sleepDebt')).toBe(true)
    expect(d.missingData.some((s) => s.includes('训练负荷'))).toBe(true)
    expect(d.verdict).not.toBe('unknown')
    expect(d.actions).toHaveLength(2)
  })

  it('完全空事件 → unknown，且不把「无异常」误报为支撑', () => {
    const d = decideFromTimeline([], { refDate: '2026-03-15' })
    expect(d.verdict).toBe('unknown')
    expect(d.drivers).toHaveLength(0)
    expect(d.missingData).toHaveLength(3)
  })
})
