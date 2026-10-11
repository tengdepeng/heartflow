// ============================================================
// 身体温室 · 睡眠分析引擎测试（INCR-586）
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  sleepStageBreakdown,
  sleepStageBar,
  computeSleepDebt,
  sleepRegularity,
  sleepSamplesFromLogs,
  formatSleepDuration,
  type SleepSample,
} from '../sleep-analysis'
import { DEFAULT_SLEEP_GOAL_MINUTES } from '../types'
import { getLocalDateKey } from '../../../utils/time'

function dayKey(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offsetDays)
  return getLocalDateKey(d)
}

describe('sleepStageBreakdown 分期构成', () => {
  it('四段之和为卧床总时长，睡眠时长不含清醒', () => {
    const r = sleepStageBreakdown({ light: 240, deep: 90, rem: 110, awake: 20 })
    expect(r.totalMinutes).toBe(460)
    expect(r.asleepMinutes).toBe(440)
    expect(r.hasData).toBe(true)
  })

  it('占比合计约等于 100%', () => {
    const r = sleepStageBreakdown({ light: 200, deep: 100, rem: 100, awake: 100 })
    const sum = r.slices.reduce((a, s) => a + s.percent, 0)
    expect(Math.round(sum)).toBe(100)
  })

  it('顺序为 深睡→浅睡→REM→清醒，且带配色', () => {
    const r = sleepStageBreakdown({ light: 200, deep: 100, rem: 80, awake: 20 })
    expect(r.slices.map(s => s.key)).toEqual(['deep', 'light', 'rem', 'awake'])
    expect(r.slices[0].label).toBe('深睡')
    expect(r.slices.every(s => s.color.startsWith('#'))).toBe(true)
  })

  it('空/非法输入回落为无数据', () => {
    expect(sleepStageBreakdown().hasData).toBe(false)
    expect(sleepStageBreakdown(null).totalMinutes).toBe(0)
    expect(sleepStageBreakdown({ light: -5, deep: NaN, rem: 0, awake: 0 }).totalMinutes).toBe(0)
  })
})

describe('sleepStageBar 分期堆叠条', () => {
  it('按睡眠进程顺序 浅→深→REM→清醒 输出', () => {
    const r = sleepStageBar({ light: 200, deep: 100, rem: 80, awake: 20 })
    expect(r.segments.map(s => s.key)).toEqual(['light', 'deep', 'rem', 'awake'])
  })

  it('段宽合计约等于 100%', () => {
    const r = sleepStageBar({ light: 180, deep: 120, rem: 100, awake: 0 })
    const sum = r.segments.reduce((a, s) => a + s.widthPercent, 0)
    expect(Math.round(sum)).toBe(100)
    expect(r.segments[3].widthPercent).toBe(0)
  })
})

describe('computeSleepDebt 睡眠债务', () => {
  it('有记录日累计「目标 − 实际」，正为欠', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 420 },
      { date: dayKey(1), durationMinutes: 420 },
      { date: dayKey(2), durationMinutes: 420 },
    ]
    const r = computeSleepDebt(samples, 480, 7)
    expect(r.recordedDays).toBe(3)
    expect(r.cumulativeMinutes).toBe(180)
    expect(r.debtMinutes).toBe(180)
    expect(r.surplusMinutes).toBe(0)
    expect(r.avgMinutes).toBe(420)
  })

  it('超额睡眠产生净余', () => {
    const samples: SleepSample[] = [{ date: dayKey(0), durationMinutes: 540 }]
    const r = computeSleepDebt(samples, 480, 7)
    expect(r.debtMinutes).toBe(0)
    expect(r.surplusMinutes).toBe(60)
    expect(r.cumulativeMinutes).toBe(-60)
  })

  it('窗口外的记录不计入，无记录日不臆测', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 300 },
      { date: dayKey(10), durationMinutes: 300 }, // 7 日窗口外
    ]
    const r = computeSleepDebt(samples, 480, 7)
    expect(r.recordedDays).toBe(1)
    expect(r.cumulativeMinutes).toBe(180)
    expect(r.perDay.filter(d => !d.hasData).every(d => d.delta === 0)).toBe(true)
  })

  it('14 日窗口返回 14 个日格', () => {
    const r = computeSleepDebt([{ date: dayKey(0), durationMinutes: 480 }], 480, 14)
    expect(r.perDay.length).toBe(14)
    expect(r.windowDays).toBe(14)
    expect(r.debtMinutes).toBe(0)
  })

  it('同日多条记录合计', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 240 },
      { date: dayKey(0), durationMinutes: 120 },
    ]
    const r = computeSleepDebt(samples, 480, 7)
    expect(r.recordedDays).toBe(1)
    expect(r.perDay[r.perDay.length - 1].minutes).toBe(360)
  })

  it('无记录时 hasData 为 false，goal 非法回落默认', () => {
    const r = computeSleepDebt([], 0, 7)
    expect(r.hasData).toBe(false)
    expect(r.goalMinutes).toBe(DEFAULT_SLEEP_GOAL_MINUTES)
  })
})

describe('sleepRegularity 作息规律性', () => {
  it('固定作息为标准差极小、档位「规律」', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 480, bedtime: '23:00', wakeTime: '07:00' },
      { date: dayKey(1), durationMinutes: 480, bedtime: '23:00', wakeTime: '07:00' },
      { date: dayKey(2), durationMinutes: 480, bedtime: '23:00', wakeTime: '07:00' },
    ]
    const r = sleepRegularity(samples)
    expect(r.hasData).toBe(true)
    expect(r.bedtimeStdDev).toBe(0)
    expect(r.wakeTimeStdDev).toBe(0)
    expect(r.level).toBe('规律')
    expect(r.bedtimeAvg).toBe('23:00')
    expect(r.wakeTimeAvg).toBe('07:00')
  })

  it('作息漂移大时档位「波动」', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 480, bedtime: '22:00', wakeTime: '06:00' },
      { date: dayKey(1), durationMinutes: 480, bedtime: '02:00', wakeTime: '11:00' },
    ]
    const r = sleepRegularity(samples)
    expect(r.overallStdDev).toBeGreaterThan(60)
    expect(r.level).toBe('波动')
  })

  it('跨零点入睡时点均值正确（23:30 与 00:30 → 00:00）', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 420, bedtime: '23:30' },
      { date: dayKey(1), durationMinutes: 420, bedtime: '00:30' },
    ]
    const r = sleepRegularity(samples)
    expect(r.bedtimeAvg).toBe('00:00')
    expect(r.bedtimeStdDev).toBe(30)
  })

  it('无时点数据时 hasData 为 false', () => {
    const r = sleepRegularity([{ date: dayKey(0), durationMinutes: 480 }])
    expect(r.hasData).toBe(false)
    expect(r.bedtimeAvg).toBeNull()
  })

  it('非法时点被忽略，不参与统计', () => {
    const samples: SleepSample[] = [
      { date: dayKey(0), durationMinutes: 480, bedtime: '23:00', wakeTime: '07:00' },
      { date: dayKey(1), durationMinutes: 480, bedtime: '99:99', wakeTime: 'bad' },
    ]
    const r = sleepRegularity(samples)
    expect(r.sampleCount).toBe(1)
    expect(r.bedtimeStdDev).toBe(0)
  })
})

describe('formatSleepDuration', () => {
  it('按小时+分钟拼接', () => {
    expect(formatSleepDuration(450)).toBe('7小时30分')
    expect(formatSleepDuration(480)).toBe('8小时')
    expect(formatSleepDuration(45)).toBe('45分')
    expect(formatSleepDuration(-3)).toBe('0分')
  })
})

describe('sleepSamplesFromLogs 日志适配', () => {
  it('hours → 分钟，并按本地日历日归属', () => {
    const at = new Date()
    const samples = sleepSamplesFromLogs([{ at: at.toISOString(), value: { hours: 7.5 } }])
    expect(samples).toHaveLength(1)
    expect(samples[0].durationMinutes).toBe(450)
    expect(samples[0].date).toBe(getLocalDateKey(at))
  })

  it('透传分期与入睡/起床时点', () => {
    const samples = sleepSamplesFromLogs([
      { at: new Date().toISOString(), value: { hours: 8, stages: { light: 300, deep: 100, rem: 80, awake: 0 }, bedtime: '23:00', wakeTime: '07:00' } },
    ])
    expect(samples[0].stages?.deep).toBe(100)
    expect(samples[0].bedtime).toBe('23:00')
    expect(samples[0].wakeTime).toBe('07:00')
  })

  it('跳过无效/零时长记录', () => {
    const at = new Date().toISOString()
    expect(sleepSamplesFromLogs([{ at, value: { hours: 0 } }])).toHaveLength(0)
    expect(sleepSamplesFromLogs([{ at, value: {} }])).toHaveLength(0)
  })
})