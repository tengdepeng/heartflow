// ============================================================
// 恢复分 / 准备度引擎（INCR-587）
// 四分量加权 / 缺失重归一 / 个人基线中位数 / 逐日序列 / 文案中立性
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  computeRecovery,
  recoveryAdvice,
  recoveryDailySeries,
  recoveryLevelOf,
  RECOVERY_DISCLAIMER,
  RECOVERY_LEVEL_META,
  RECOVERY_WEIGHTS,
  RECOVERY_WINDOW_DAYS,
  RECOVERY_BAND_MIN_AMPLE,
  RECOVERY_BAND_MIN_STEADY,
} from '../recovery-score'
import type { RecoveryResult } from '../recovery-score'
import type { RestingHrRecord } from '../types'
import type { SleepSample } from '../sleep-analysis'
import { checkNeutrality } from '../../constitution/neutrality-checker'

const REF = '2026-03-10'

function mkResting(date: string, bpm: number, hrv?: number, at?: string): RestingHrRecord {
  return { id: `r_${date}_${bpm}`, bpm, hrv, date, at: at ?? `${date}T07:00:00.000Z` }
}

function mkSleep(date: string, durationMinutes: number, stages?: SleepSample['stages']): SleepSample {
  return { date, durationMinutes, stages }
}

describe('recoveryLevelOf 档位判定', () => {
  it('>=80 充沛，>=60 平稳，其余偏低', () => {
    expect(recoveryLevelOf(100)).toBe('ample')
    expect(recoveryLevelOf(RECOVERY_BAND_MIN_AMPLE)).toBe('ample')
    expect(recoveryLevelOf(RECOVERY_BAND_MIN_AMPLE - 1)).toBe('steady')
    expect(recoveryLevelOf(RECOVERY_BAND_MIN_STEADY)).toBe('steady')
    expect(recoveryLevelOf(RECOVERY_BAND_MIN_STEADY - 1)).toBe('low')
    expect(recoveryLevelOf(0)).toBe('low')
  })

  it('档位词为中性表达，声明与档位文案不再是评判字眼', () => {
    expect(RECOVERY_LEVEL_META.ample.label).toBe('充沛')
    expect(RECOVERY_LEVEL_META.steady.label).toBe('平稳')
    expect(RECOVERY_LEVEL_META.low.label).toBe('偏低')
  })
})

describe('computeRecovery 基础行为', () => {
  it('无任何记录时 score 为 null，hasData 为 false，分量全为 null', () => {
    const r = computeRecovery({ refDate: REF })
    expect(r.score).toBeNull()
    expect(r.level).toBeNull()
    expect(r.hasData).toBe(false)
    expect(r.componentCount).toBe(0)
    expect(r.components.map(c => c.score)).toEqual([null, null, null, null])
    expect(recoveryAdvice(r)).toContain('静息心率')
  })

  it('仅睡眠时长时按目标比例计分并重归一', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 240)],
      sleepGoalMinutes: 480,
    })
    const duration = r.components.find(c => c.key === 'sleepDuration')!
    expect(duration.score).toBe(50)
    // 睡眠效率无分期 → 不参与；静息心率/HRV 无记录 → 不参与
    expect(r.componentCount).toBe(1)
    expect(r.score).toBe(50)
  })

  it('睡眠达到参考目标记满分，超出不扣分', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 600)],
      sleepGoalMinutes: 480,
    })
    expect(r.components.find(c => c.key === 'sleepDuration')!.score).toBe(100)
  })

  it('分期存在时计算睡眠效率', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 480, { light: 240, deep: 120, rem: 90, awake: 30 })],
    })
    const eff = r.components.find(c => c.key === 'sleepEfficiency')!
    // (240+120+90) / 480 = 93.75 → 94
    expect(eff.score).toBe(94)
    expect(eff.detail).toContain('卧床')
  })

  it('无分期时睡眠效率分量不参与加权', () => {
    const r = computeRecovery({ refDate: REF, sleepSamples: [mkSleep(REF, 480)] })
    expect(r.components.find(c => c.key === 'sleepEfficiency')!.score).toBeNull()
    expect(r.componentCount).toBe(1)
  })
})

describe('computeRecovery 静息心率与 HRV 偏离', () => {
  it('前序中位基线：不低于基线记满分，每高 1bpm 减 5 分', () => {
    const priors = [mkResting('2026-03-07', 58), mkResting('2026-03-08', 60), mkResting('2026-03-09', 62)]
    const lower = computeRecovery({ refDate: REF, restingRecords: [...priors, mkResting(REF, 58)] })
    expect(lower.restingHrBaseline).toBe(60)
    expect(lower.components.find(c => c.key === 'restingHr')!.score).toBe(100)

    const higher = computeRecovery({ refDate: REF, restingRecords: [...priors, mkResting(REF, 64)] })
    expect(higher.components.find(c => c.key === 'restingHr')!.score).toBe(80)

    const much = computeRecovery({ refDate: REF, restingRecords: [...priors, mkResting(REF, 90)] })
    expect(much.components.find(c => c.key === 'restingHr')!.score).toBe(0)
  })

  it('基线只取参考日之前的记录（不含当日自身）', () => {
    const r = computeRecovery({
      refDate: REF,
      restingRecords: [mkResting('2026-03-09', 60), mkResting(REF, 64)],
    })
    expect(r.restingHrBaseline).toBe(60)
  })

  it('偶数个前序记录取中间两数均值（四舍五入）', () => {
    const r = computeRecovery({
      refDate: REF,
      restingRecords: [mkResting('2026-03-08', 58), mkResting('2026-03-09', 61), mkResting(REF, 60)],
    })
    expect(r.restingHrBaseline).toBe(60)
  })

  it('窗口外的记录不参与基线', () => {
    const r = computeRecovery({
      refDate: REF,
      restingRecords: [mkResting('2026-02-01', 50), mkResting(REF, 64)],
    })
    expect(r.restingHrBaseline).toBeNull()
    expect(r.components.find(c => c.key === 'restingHr')!.score).toBeNull()
    expect(r.components.find(c => c.key === 'restingHr')!.detail).toContain('历史基线')
  })

  it('首个记录日没有基线，静息心率分量不臆测分数', () => {
    const r = computeRecovery({ refDate: REF, restingRecords: [mkResting(REF, 62)] })
    expect(r.restingBpm).toBe(62)
    expect(r.componentCount).toBe(0)
    expect(r.score).toBeNull()
  })

  it('同日多条记录取 at 最新的一条', () => {
    const r = computeRecovery({
      refDate: REF,
      restingRecords: [
        mkResting('2026-03-09', 60),
        mkResting(REF, 70, undefined, `${REF}T06:00:00.000Z`),
        mkResting(REF, 62, 55, `${REF}T08:00:00.000Z`),
      ],
    })
    expect(r.restingBpm).toBe(62)
    expect(r.hrv).toBe(55)
  })

  it('HRV 不低于基线记满分，低于则按比例', () => {
    const records = [
      mkResting('2026-03-08', 60, 60),
      mkResting('2026-03-09', 60, 60),
      mkResting(REF, 60, 48),
    ]
    const r = computeRecovery({ refDate: REF, restingRecords: records })
    expect(r.hrvBaseline).toBe(60)
    expect(r.components.find(c => c.key === 'hrv')!.score).toBe(80)

    const same = computeRecovery({
      refDate: REF,
      restingRecords: [...records.slice(0, 2), mkResting(REF, 60, 72)],
    })
    expect(same.components.find(c => c.key === 'hrv')!.score).toBe(100)
  })

  it('HRV 基线缺失时不参与加权（即使当日有 HRV）', () => {
    const r = computeRecovery({ refDate: REF, restingRecords: [mkResting(REF, 60, 55)] })
    expect(r.hrv).toBe(55)
    expect(r.hrvBaseline).toBeNull()
    expect(r.components.find(c => c.key === 'hrv')!.score).toBeNull()
  })
})

describe('computeRecovery 综合加权', () => {
  it('四分量齐备时按 0.35/0.25/0.25/0.15 加权', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 480, { light: 300, deep: 120, rem: 60, awake: 0 })],
      sleepGoalMinutes: 480,
      restingRecords: [
        mkResting('2026-03-08', 60, 60),
        mkResting('2026-03-09', 60, 60),
        mkResting(REF, 64, 48),
      ],
    })
    expect(r.componentCount).toBe(4)
    // 100×0.35 + 100×0.25 + 80×0.25 + 80×0.15 = 92
    expect(r.score).toBe(92)
    expect(r.level).toBe('ample')
    expect(r.components.reduce((s, c) => s + (c.score === null ? 0 : c.weight), 0)).toBeCloseTo(
      RECOVERY_WEIGHTS.sleepDuration +
        RECOVERY_WEIGHTS.sleepEfficiency +
        RECOVERY_WEIGHTS.restingHr +
        RECOVERY_WEIGHTS.hrv,
    )
  })

  it('缺失分量剔除后按剩余权重重归一', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 240)],
      sleepGoalMinutes: 480,
      restingRecords: [mkResting('2026-03-09', 60), mkResting(REF, 60)],
    })
    // 睡眠 50（0.35）+ 静息心率 100（0.25），重归一 (17.5+25)/0.6 = 70.83 → 71
    expect(r.score).toBe(71)
    expect(r.level).toBe('steady')
  })

  it('默认目标睡眠与默认窗口常量生效', () => {
    const r = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 480)],
    })
    // 默认目标 480 → 100
    expect(r.components.find(c => c.key === 'sleepDuration')!.score).toBe(100)
    expect(RECOVERY_WINDOW_DAYS).toBe(14)
  })
})

describe('recoveryDailySeries 逐日序列', () => {
  it('输出窗口长度并逐日单独对照，无记录日 score 为 null', () => {
    const days = recoveryDailySeries(
      {
        refDate: REF,
        sleepSamples: [mkSleep(REF, 480)],
        restingRecords: [mkResting('2026-03-09', 60), mkResting(REF, 60)],
      },
      14,
    )
    expect(days.length).toBe(14)
    expect(days[days.length - 1].date).toBe(REF)
    expect(days[days.length - 1].hasData).toBe(true)
    expect(days[days.length - 1].score).toBe(100)
    // 常量窗口默认 14
    const defaults = recoveryDailySeries({ refDate: REF })
    expect(defaults.length).toBe(RECOVERY_WINDOW_DAYS)
    expect(defaults.every(d => d.hasData === false && d.score === null)).toBe(true)
  })
})

describe('中性文案（过 neutrality-checker）', () => {
  function collect(r: RecoveryResult): string[] {
    return [RECOVERY_DISCLAIMER, recoveryAdvice(r), ...r.components.map(c => c.detail), ...r.components.map(c => c.label)]
  }

  it('声明、分量描述与各档位建议均无中性命中', () => {
    const empty = computeRecovery({ refDate: REF })
    const ample = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 480, { light: 300, deep: 120, rem: 60, awake: 0 })],
      restingRecords: [mkResting('2026-03-09', 60, 60), mkResting(REF, 60, 60)],
    })
    const steady = computeRecovery({
      refDate: REF,
      sleepSamples: [mkSleep(REF, 300)],
      sleepGoalMinutes: 480,
    })
    const low = computeRecovery({
      refDate: REF,
      restingRecords: [mkResting('2026-03-09', 60), mkResting(REF, 100)],
    })

    expect(ample.level).toBe('ample')
    expect(steady.level).toBe('steady')
    expect(low.level).toBe('low')

    const texts = [
      ...collect(empty),
      ...collect(ample),
      ...collect(steady),
      ...collect(low),
      ...Object.values(RECOVERY_LEVEL_META).map(m => m.label),
    ]
    for (const t of texts) {
      const r = checkNeutrality(t)
      expect(r.flag, `命中中性检查：${t} → ${r.hits.map(h => h.matched).join(',')}`).toBe(false)
    }
  })
})