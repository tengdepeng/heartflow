// ============================================================
// 训练负荷 / 心率区间引擎（INCR-588）
// 区间加权 0-21 / 强度近似 / 急慢性比 / 状态提示 / 文案中立性
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  ACUTE_WINDOW_DAYS,
  ACWR_HIGH_BAND,
  ACWR_LOW_BAND,
  CHRONIC_WINDOW_DAYS,
  HR_ZONE_KEYS,
  HR_ZONE_META,
  INTENSITY_LOAD_WEIGHT,
  MIN_CHRONIC_ACTIVE_DAYS,
  STRAIN_HALF_SATURATION,
  STRAIN_MAX,
  TRAINING_LOAD_DISCLAIMER,
  TRAINING_LOAD_WINDOW_DAYS,
  acuteChronicRatio,
  computeStrain,
  normalizeHrZones,
  recordLoad,
  strainFromLoadUnits,
  trainingLoadByDay,
  trainingLoadSeries,
  trainingStatus,
  weightedZoneMinutes,
} from '../training-load'
import type { TrainingLoadDay, TrainingLoadSample } from '../training-load'
import type { HrZoneMinutes } from '../types'
import { getLocalDateKey } from '../../../utils/time'
import { checkNeutrality } from '../../constitution/neutrality-checker'

const REF = '2026-03-10'

/** ref 往前 n 天的本地日键 */
function daysBack(ref: string, n: number): string {
  const [y, m, d] = ref.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() - n)
  return getLocalDateKey(dt)
}

function mkDay(date: string, loadUnits: number): TrainingLoadDay {
  return { date, loadUnits, strain: strainFromLoadUnits(loadUnits), workouts: loadUnits > 0 ? 1 : 0, hasZoneData: false }
}

describe('normalizeHrZones 区间净化', () => {
  it('缺省 / null / 全 0 返回 null（不臆测）', () => {
    expect(normalizeHrZones()).toBeNull()
    expect(normalizeHrZones(null)).toBeNull()
    expect(normalizeHrZones({})).toBeNull()
    expect(normalizeHrZones({ z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 })).toBeNull()
  })

  it('单区间有效时其余补 0', () => {
    expect(normalizeHrZones({ z3: 60 })).toEqual({ z1: 0, z2: 0, z3: 60, z4: 0, z5: 0 })
  })

  it('负数 / NaN / 非数字按 0，全归零时返回 null', () => {
    expect(normalizeHrZones({ z1: -5, z2: Number.NaN, z3: 0 })).toBeNull()
    expect(normalizeHrZones({ z1: '60' } as unknown as Partial<HrZoneMinutes>)).toBeNull()
  })

  it('单项上限 600 分钟、四舍五入', () => {
    expect(normalizeHrZones({ z5: 700 })?.z5).toBe(600)
    expect(normalizeHrZones({ z2: 10.6 })?.z2).toBe(11)
  })
})

describe('weightedZoneMinutes 区间加权', () => {
  it('按 Z1×1 … Z5×8 加权合计', () => {
    expect(weightedZoneMinutes({ z3: 60 })).toBe(180)
    expect(weightedZoneMinutes({ z1: 10, z5: 5 })).toBe(50)
    expect(weightedZoneMinutes({ z4: 10 })).toBe(50)
  })

  it('无有效区间返回 0', () => {
    expect(weightedZoneMinutes()).toBe(0)
    expect(weightedZoneMinutes({ z1: 0 })).toBe(0)
  })
})

describe('strainFromLoadUnits 0-21 饱和映射', () => {
  it('0 / 负值 / 非数均返回 0', () => {
    expect(strainFromLoadUnits(0)).toBe(0)
    expect(strainFromLoadUnits(-100)).toBe(0)
    expect(strainFromLoadUnits(Number.NaN)).toBe(0)
    expect(strainFromLoadUnits(Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('半饱和常数 240 → 上限的一半，且不越过上限', () => {
    expect(strainFromLoadUnits(STRAIN_HALF_SATURATION)).toBe(STRAIN_MAX / 2)
    expect(strainFromLoadUnits(100000)).toBeLessThan(STRAIN_MAX)
  })

  it('随负荷单位单调递增', () => {
    expect(strainFromLoadUnits(50)).toBeLessThan(strainFromLoadUnits(500))
  })
})

describe('computeStrain 区间负荷', () => {
  it('Z3 60 分钟 → 180 单位 / 9.0 负荷分', () => {
    const r = computeStrain({ z3: 60 })
    expect(r.fromZones).toBe(true)
    expect(r.loadUnits).toBe(180)
    expect(r.strain).toBe(9)
  })

  it('Z5 10 分钟 → 80 单位 / 5.3 负荷分（一位小数）', () => {
    const r = computeStrain({ z5: 10 })
    expect(r.loadUnits).toBe(80)
    expect(r.strain).toBe(5.3)
  })

  it('无区间时结果为 0，不臆测', () => {
    const r = computeStrain()
    expect(r.fromZones).toBe(false)
    expect(r.loadUnits).toBe(0)
    expect(r.strain).toBe(0)
    expect(r.zones.every(z => z.minutes === 0)).toBe(true)
  })

  it('提供最大心率时输出 bpm 参考区间', () => {
    const r = computeStrain({ z3: 60 }, 180)
    expect(r.zones[2].bpmRange).toBe('126-144bpm')
    expect(r.zones[0].bpmRange).toBe('90-108bpm')
    expect(r.zones[4].bpmRange).toBe('162-180bpm')
  })

  it('未提供最大心率时 bpmRange 为 null', () => {
    const r = computeStrain({ z3: 60 })
    expect(r.zones.every(z => z.bpmRange === null)).toBe(true)
  })

  it('明细含五区间标签与权重', () => {
    const r = computeStrain({ z1: 10 })
    expect(r.zones.map(z => z.key)).toEqual([...HR_ZONE_KEYS])
    expect(r.zones[4].label).toBe(HR_ZONE_META.z5.label)
    expect(r.zones[4].weight).toBe(HR_ZONE_META.z5.weight)
  })
})

describe('recordLoad 单条记录', () => {
  it('有区间时区间加权优先于强度', () => {
    const r = recordLoad({ date: REF, duration: 60, intensity: 'vigorous', hrZones: { z3: 60 } })
    expect(r.fromZones).toBe(true)
    expect(r.loadUnits).toBe(180)
    expect(r.strain).toBe(9)
  })

  it('无区间时按 强度 × 时长 近似（moderate 60 → 8.1）', () => {
    const r = recordLoad({ date: REF, duration: 60, intensity: 'moderate' })
    expect(r.fromZones).toBe(false)
    expect(r.loadUnits).toBe(150)
    expect(r.strain).toBe(8.1)
  })

  it('light 30 分钟 → 3.3', () => {
    const r = recordLoad({ date: REF, duration: 30, intensity: 'light' })
    expect(r.loadUnits).toBe(45)
    expect(r.strain).toBe(3.3)
  })

  it('缺少强度且无区间 → 0，不估算', () => {
    expect(recordLoad({ date: REF, duration: 60 })).toEqual({ loadUnits: 0, strain: 0, fromZones: false })
  })

  it('未知强度 → 0', () => {
    const r = recordLoad({ date: REF, duration: 60, intensity: 'unknown' })
    expect(r.loadUnits).toBe(0)
  })
})

describe('trainingLoadByDay 单日', () => {
  it('当日多条记录合计后饱和一次', () => {
    const samples: TrainingLoadSample[] = [
      { date: REF, duration: 60, intensity: 'moderate' },
      { date: REF, duration: 60, intensity: 'moderate' },
    ]
    const day = trainingLoadByDay(samples, REF)
    expect(day.loadUnits).toBe(300)
    expect(day.strain).toBe(11.7)
    expect(day.workouts).toBe(2)
    expect(day.hasZoneData).toBe(false)
  })

  it('区间记录标记 hasZoneData', () => {
    const day = trainingLoadByDay([{ date: REF, duration: 60, intensity: 'moderate', hrZones: { z2: 30 } }], REF)
    expect(day.loadUnits).toBe(60)
    expect(day.workouts).toBe(1)
    expect(day.hasZoneData).toBe(true)
  })

  it('无记录日与日期不匹配记录均为 0', () => {
    expect(trainingLoadByDay([], REF)).toEqual({ date: REF, loadUnits: 0, strain: 0, workouts: 0, hasZoneData: false })
    expect(trainingLoadByDay([{ date: '2026-03-09', duration: 60, intensity: 'moderate' }], REF).workouts).toBe(0)
  })
})

describe('trainingLoadSeries 逐日序列', () => {
  it('输出窗口长度、旧→新含空日，窗口外记录不计', () => {
    const samples: TrainingLoadSample[] = [
      { date: REF, duration: 60, intensity: 'moderate' },
      { date: daysBack(REF, 30), duration: 60, intensity: 'moderate' },
    ]
    const series = trainingLoadSeries(samples, REF, 14)
    expect(series.length).toBe(14)
    expect(series[13].date).toBe(REF)
    expect(series[13].loadUnits).toBe(150)
    expect(series.filter(d => d.loadUnits > 0).length).toBe(1)
  })

  it('默认窗口 14 天，非法窗口回落默认', () => {
    expect(trainingLoadSeries([], REF).length).toBe(TRAINING_LOAD_WINDOW_DAYS)
    expect(trainingLoadSeries([], REF, 0).length).toBe(TRAINING_LOAD_WINDOW_DAYS)
  })
})

describe('acuteChronicRatio 急慢性比', () => {
  it('慢性为 0 时 ratio / band 为 null', () => {
    const r = acuteChronicRatio([], REF)
    expect(r.ratio).toBeNull()
    expect(r.band).toBeNull()
    expect(r.activeDays).toBe(0)
  })

  it('前后均量持平时比值为 1.0（平稳）', () => {
    const loads = Array.from({ length: 28 }, (_, i) => mkDay(daysBack(REF, i), 100))
    const r = acuteChronicRatio(loads, REF)
    expect(r.acuteLoad).toBe(700)
    expect(r.chronicWeeklyLoad).toBe(700)
    expect(r.ratio).toBe(1)
    expect(r.band).toBe('steady')
    expect(r.activeDays).toBe(28)
  })

  it('最近 7 日负荷集中于少量日 → 偏高', () => {
    const loads = Array.from({ length: 7 }, (_, i) => mkDay(daysBack(REF, i), 150))
    const r = acuteChronicRatio(loads, REF)
    expect(r.acuteLoad).toBe(1050)
    expect(r.chronicWeeklyLoad).toBe(262.5)
    expect(r.ratio).toBe(4)
    expect(r.band).toBe('higher')
    expect(r.activeDays).toBe(7)
  })

  it('档位边界：恰为下界按平稳，低于下界按偏低', () => {
    const atLow = acuteChronicRatio([mkDay(REF, 80), mkDay(daysBack(REF, 7), 320)], REF)
    expect(atLow.ratio).toBe(ACWR_LOW_BAND)
    expect(atLow.band).toBe('steady')

    const below = acuteChronicRatio([mkDay(REF, 74), mkDay(daysBack(REF, 7), 326)], REF)
    expect(below.ratio).toBe(0.7)
    expect(below.band).toBe('lower')
  })

  it('档位边界：恰为上界按平稳，高于上界按偏高', () => {
    const atHigh = acuteChronicRatio([mkDay(REF, 130), mkDay(daysBack(REF, 7), 270)], REF)
    expect(atHigh.ratio).toBe(ACWR_HIGH_BAND)
    expect(atHigh.band).toBe('steady')

    const above = acuteChronicRatio([mkDay(REF, 140), mkDay(daysBack(REF, 7), 260)], REF)
    expect(above.ratio).toBe(1.4)
    expect(above.band).toBe('higher')
  })
})

describe('trainingStatus 状态提示', () => {
  it('无记录 → 记录待积累', () => {
    const st = trainingStatus([], REF)
    expect(st.key).toBe('insufficient')
    expect(st.label).toBe('记录待积累')
    expect(st.ratio).toBeNull()
  })

  it('活跃天数不足 → 记录待积累（即使比值可达）', () => {
    const loads = [mkDay(REF, 150), mkDay(daysBack(REF, 1), 150)]
    const st = trainingStatus(loads, REF)
    expect(MIN_CHRONIC_ACTIVE_DAYS).toBe(3)
    expect(st.activeDays).toBe(2)
    expect(st.key).toBe('insufficient')
  })

  it('三档中性标签：偏低 / 平稳 / 偏高', () => {
    const steady = trainingStatus(Array.from({ length: 28 }, (_, i) => mkDay(daysBack(REF, i), 100)), REF)
    expect(steady.key).toBe('steady')
    expect(steady.label).toBe('节奏平稳')

    const lower = trainingStatus(
      Array.from({ length: 28 }, (_, i) => mkDay(daysBack(REF, i), i < 3 ? 0 : 100)),
      REF,
    )
    expect(lower.key).toBe('lower')
    expect(lower.label).toBe('负荷偏低')

    const higher = trainingStatus(Array.from({ length: 7 }, (_, i) => mkDay(daysBack(REF, i), 100)), REF)
    expect(higher.key).toBe('higher')
    expect(higher.label).toBe('负荷偏高')
  })

  it('窗口常量与强度权重表对齐设计值', () => {
    expect(ACUTE_WINDOW_DAYS).toBe(7)
    expect(CHRONIC_WINDOW_DAYS).toBe(28)
    expect(INTENSITY_LOAD_WEIGHT).toEqual({ light: 1.5, moderate: 2.5, vigorous: 4.5, extreme: 7 })
  })
})

describe('中性文案（过 neutrality-checker）', () => {
  function collect(): string[] {
    const statuses = [
      trainingStatus([], REF),
      trainingStatus(Array.from({ length: 28 }, (_, i) => mkDay(daysBack(REF, i), 100)), REF),
      trainingStatus(Array.from({ length: 28 }, (_, i) => mkDay(daysBack(REF, i), i < 3 ? 0 : 100)), REF),
      trainingStatus(Array.from({ length: 7 }, (_, i) => mkDay(daysBack(REF, i), 100)), REF),
    ]
    return [
      TRAINING_LOAD_DISCLAIMER,
      ...statuses.flatMap(s => [s.label, s.detail]),
      ...HR_ZONE_KEYS.map(k => HR_ZONE_META[k].label),
    ]
  }

  it('声明、区间标签与各档位状态文案均无中性命中', () => {
    for (const text of collect()) {
      expect(checkNeutrality(text).flag, text).toBe(false)
    }
  })
})