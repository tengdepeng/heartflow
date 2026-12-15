// ============================================================
// body 域 · 今日决策台展示聚合测试
// 覆盖：三转盘数值口径、缺数据不臆测、档位配色、动作透传
// ============================================================

import { describe, expect, it } from 'vitest'
import { buildTodayDashboard, verdictForHud } from '../today-dashboard'
import type { TodayDecision } from '../today-decision'
import type { RecoveryLevel } from '../recovery-score'
import type { SleepDebtResult } from '../sleep-analysis'
import type { TrainingStatusResult } from '../training-load'

function decision(overrides: Partial<TodayDecision> = {}): TodayDecision {
  return {
    date: '2026-03-15',
    verdict: 'steady',
    headline: '按平常节奏就好',
    summary: '恢复分处于平稳区间。',
    score: 72,
    drivers: [],
    actions: [
      { id: 'keep-routine', label: '按平常节奏来', detail: '', kind: 'observe' },
    ],
    confidence: 'high',
    missingData: [],
    disclaimer: '仅作自身对照。',
    ...overrides,
  }
}

function debt(overrides: Partial<SleepDebtResult> = {}): SleepDebtResult {
  return {
    windowDays: 7,
    goalMinutes: 480,
    recordedDays: 5,
    avgMinutes: 432,
    cumulativeMinutes: -240,
    debtMinutes: 0,
    surplusMinutes: 240,
    perDay: [],
    hasData: true,
    ...overrides,
  }
}

function load(overrides: Partial<TrainingStatusResult> = {}): TrainingStatusResult {
  return {
    key: 'steady',
    label: '负荷平稳',
    detail: '',
    ratio: 1.05,
    acuteLoad: 100,
    chronicWeeklyLoad: 95,
    activeDays: 5,
    ...overrides,
  }
}

function build(
  d: TodayDecision = decision(),
  level: RecoveryLevel | null = 'steady',
  l: TrainingStatusResult | null = load(),
  s: SleepDebtResult | null = debt(),
) {
  return buildTodayDashboard(d, {
    score: d.score,
    level,
    loadStatus: l,
    sleepDebt: s,
  })
}

describe('今日决策台 · 三转盘', () => {
  it('有数据时给出百分比、原始读数与档位', () => {
    const out = build()
    expect(out.recovery).toMatchObject({ percent: 72, display: '72', label: '较为平稳', tone: 'info' })
    expect(out.load).toMatchObject({ percent: 70, display: '1.05', label: '负荷平稳', tone: 'success' })
    expect(out.sleep).toMatchObject({ percent: 90, display: '7h12m', label: '日均少 48 分', tone: 'success' })
  })

  it('恢复分缺数据时显示空态，不臆造 0 分', () => {
    const out = build(decision({ score: null }), null)
    expect(out.recovery).toEqual({ percent: null, display: '—', label: '待记录', tone: 'muted' })
  })

  it('负荷不足与睡眠无记录各自走空态', () => {
    const out = build(decision(), 'steady', null, debt({ hasData: false }))
    expect(out.load.percent).toBeNull()
    expect(out.load.display).toBe('—')
    expect(out.sleep.percent).toBeNull()
    expect(out.sleep.display).toBe('—')
  })

  it('睡眠净欠过多时用警告档，并显示净欠分钟', () => {
    const out = build(decision(), 'steady', load(), debt({ debtMinutes: 210, avgMinutes: 300 }))
    expect(out.sleep.tone).toBe('warning')
    expect(out.sleep.label).toBe('日均少 180 分')
    expect(out.sleep.percent).toBe(63)
  })

  it('恢复偏低与负荷偏高用警告档', () => {
    const out = build(decision({ score: 45 }), 'low', load({ key: 'higher', label: '负荷偏高' }))
    expect(out.recovery.tone).toBe('warning')
    expect(out.load.tone).toBe('warning')
  })
})

describe('今日决策台 · 结论透传', () => {
  it('verdict、headline、动作、缺项与免责声明原样透传', () => {
    const d = decision({
      verdict: 'rest',
      headline: '今天更适合收一收',
      actions: [{ id: 'sleep-earlier', label: '今晚早一点睡', detail: '', kind: 'sleep' }],
      missingData: ['训练负荷：需要运动记录'],
    })
    const out = build(d)
    expect(out.verdict).toBe('rest')
    expect(out.headline).toBe('今天更适合收一收')
    expect(out.actions).toEqual(d.actions)
    expect(out.missingData).toEqual(d.missingData)
    expect(out.disclaimer).toBe(d.disclaimer)
  })

  it('结论由各态独立给出，不因缺分量被覆盖', () => {
    const out = build(decision({ verdict: 'unknown', score: null }), null, null, null)
    expect(out.verdict).toBe('unknown')
    expect(out.recovery.percent).toBeNull()
    expect(out.load.percent).toBeNull()
    expect(out.sleep.percent).toBeNull()
  })
})

describe('今日决策台 · HUD 第四行文案', () => {
  it('四态各有标识，且带今日态前缀', () => {
    const cases: Array<[TodayDecision['verdict'], string]> = [
      ['unknown', '◇'],
      ['rest', '◐'],
      ['steady', '○'],
      ['push', '●'],
    ]
    for (const [verdict, mark] of cases) {
      expect(verdictForHud(decision({ verdict, headline: '按平常节奏就好' })))
        .toBe(`${mark} 今日：按平常节奏就好`)
    }
  })

  it('HUD 专用文案去掉正文里的多余空白', () => {
    expect(verdictForHud(decision({ verdict: 'rest', headline: '  今天更适合收一收  ' })))
      .toBe('◐ 今日：今天更适合收一收')
  })
})
