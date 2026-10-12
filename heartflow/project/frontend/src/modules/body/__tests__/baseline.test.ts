// ============================================================
// 身体温室 · 个人体征基线 / 偏离预警测试（INCR-594）
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  BASELINE_WINDOW_DAYS,
  BASELINE_MIN_SAMPLES,
  BASELINE_BAND_MULTIPLIER,
  BASELINE_LEVEL_META,
  BASELINE_DISCLAIMER,
  buildPersonalBaseline,
  findBaseline,
  deviationFromBaseline,
  baselineInsights,
  formatBaselineValue,
} from '../baseline'
import type { BodyMetric, BodyMetricType } from '../types'
import { getLocalDateKey } from '../../../utils/time'
import { checkNeutrality } from '../../constitution/neutrality-checker'

const REF = '2026-03-10'

/** REF 往前 n 天的本地日键 */
function daysBack(ref: string, n: number): string {
  const [y, m, d] = ref.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() - n)
  return getLocalDateKey(dt)
}

function mkMetric(
  type: BodyMetricType,
  value: number,
  date: string,
  time: string = '12:00:00',
): BodyMetric {
  return {
    id: `${type}-${date}-${value}`,
    type,
    value,
    unit: '',
    timestamp: `${date}T${time}Z`,
    date,
  }
}

/** date 为空的记录：timestamp 用本地正午构造，避免时区偏移 */
function mkMetricNoDate(type: BodyMetricType, value: number, n: number): BodyMetric {
  const [y, m, d] = REF.split('-').map(Number)
  const dt = new Date(y, m - 1, d, 12, 0, 0)
  dt.setDate(dt.getDate() - n)
  return { id: `nd-${n}`, type, value, unit: '', timestamp: dt.toISOString(), date: '' }
}

// ============================================================
// 基线构建
// ============================================================

describe('个人基线构建（buildPersonalBaseline）', () => {
  it('窗口内记录按类型汇总出均值 / 中位数 / 标准差与平常范围带', () => {
    const metrics = [
      mkMetric('sleep', 6, daysBack(REF, 5)),
      mkMetric('sleep', 8, daysBack(REF, 4)),
      mkMetric('sleep', 7, daysBack(REF, 3)),
      mkMetric('sleep', 9, daysBack(REF, 2)),
      mkMetric('sleep', 5, daysBack(REF, 1)),
    ]
    const [b] = buildPersonalBaseline(metrics, { refDate: REF })
    expect(b.type).toBe('sleep')
    expect(b.label).toBe('睡眠')
    expect(b.unit).toBe('小时')
    expect(b.sampleCount).toBe(5)
    expect(b.mean).toBe(7)
    expect(b.median).toBe(7)
    expect(b.stdDev).toBe(1.41)
    expect(b.band).toEqual([4.18, 9.82])
    expect(b.established).toBe(true)
    expect(b.minSamples).toBe(BASELINE_MIN_SAMPLES)
    expect(b.from).toBe(daysBack(REF, 5))
    expect(b.to).toBe(daysBack(REF, 1))
  })

  it('窗口外的旧记录不参与基线', () => {
    const old = [mkMetric('sleep', 7, daysBack(REF, 40))]
    expect(buildPersonalBaseline(old, { refDate: REF })).toEqual([])
  })

  it('窗口边界：第 30 天（含）在内、第 31 天在外', () => {
    const metrics = [
      mkMetric('weight', 60, daysBack(REF, 30)),
      mkMetric('weight', 60, daysBack(REF, 29)),
      mkMetric('weight', 60, daysBack(REF, 0)),
    ]
    const [b] = buildPersonalBaseline(metrics, { refDate: REF })
    expect(b.sampleCount).toBe(2)
    expect(b.from).toBe(daysBack(REF, 29))
  })

  it('样本不足时 established=false（记录待积累）', () => {
    const metrics = [0, 1, 2, 3].map(i => mkMetric('sleep', 7, daysBack(REF, i)))
    const [b] = buildPersonalBaseline(metrics, { refDate: REF })
    expect(b.sampleCount).toBe(4)
    expect(b.established).toBe(false)
  })

  it('零波动时以 1% 相对下限保护带宽（不退化）', () => {
    const metrics = [0, 1, 2, 3, 4, 5].map(i => mkMetric('sleep', 7, daysBack(REF, i)))
    const [b] = buildPersonalBaseline(metrics, { refDate: REF })
    expect(b.stdDev).toBe(0)
    expect(b.band).toEqual([6.86, 7.14])
  })

  it('带宽下限夹取 0', () => {
    const values = [0.5, 0.5, 0.5, 0.5, 0.5, 3]
    const metrics = values.map((v, i) => mkMetric('water', v, daysBack(REF, i)))
    const [b] = buildPersonalBaseline(metrics, { refDate: REF })
    expect(b.band[0]).toBe(0)
  })

  it('可用自定义带宽倍数', () => {
    const metrics = [0, 1, 2, 3, 4].map(i => mkMetric('sleep', 7, daysBack(REF, i)))
    const [b] = buildPersonalBaseline(metrics, { refDate: REF, bandMultiplier: 1 })
    expect(b.band).toEqual([6.93, 7.07])
  })

  it('多类型按「已建立优先 · 样本数降序」排序', () => {
    const metrics = [
      ...Array.from({ length: 3 }, (_, i) => mkMetric('weight', 60, daysBack(REF, i))),
      ...Array.from({ length: 6 }, (_, i) => mkMetric('sleep', 7, daysBack(REF, i))),
      ...Array.from({ length: 5 }, (_, i) => mkMetric('mood', 6, daysBack(REF, i))),
    ]
    const list = buildPersonalBaseline(metrics, { refDate: REF })
    expect(list.map(b => b.type)).toEqual(['sleep', 'mood', 'weight'])
  })

  it('date 非法时回退 timestamp 的本地日历日；两者都非法则跳过', () => {
    const fallback = mkMetricNoDate('sleep', 7, 1)
    const broken: BodyMetric = { ...mkMetric('sleep', 7, ''), timestamp: 'not-a-date' }
    const list = buildPersonalBaseline([fallback, broken], { refDate: REF })
    expect(list.length).toBe(1)
    expect(list[0].sampleCount).toBe(1)
    expect(list[0].from).toBe(daysBack(REF, 1))
  })

  it('findBaseline 按类型取用，缺失返回 null', () => {
    const metrics = [0, 1, 2, 3, 4].map(i => mkMetric('sleep', 7, daysBack(REF, i)))
    const list = buildPersonalBaseline(metrics, { refDate: REF })
    expect(findBaseline(list, 'sleep')?.type).toBe('sleep')
    expect(findBaseline(list, 'weight')).toBeNull()
  })
})

// ============================================================
// 偏离判定
// ============================================================

describe('偏离判定（deviationFromBaseline）', () => {
  function base(): ReturnType<typeof buildPersonalBaseline>[number] {
    const metrics = [6, 8, 7, 9, 5].map((v, i) => mkMetric('sleep', v, daysBack(REF, i)))
    return buildPersonalBaseline(metrics, { refDate: REF })[0]
  }

  it('未建立基线 / 值非法时返回 null（调用方回退固定参考区间）', () => {
    expect(deviationFromBaseline(7, { ...base(), established: false })).toBeNull()
    expect(deviationFromBaseline(7, null)).toBeNull()
    expect(deviationFromBaseline(Number.NaN, base())).toBeNull()
  })

  it('带内为 within（含中性描述）', () => {
    const d = deviationFromBaseline(7, base())
    expect(d).not.toBeNull()
    expect(d!.direction).toBe('within')
    expect(d!.level).toBe('within')
    expect(d!.deviationPercent).toBe(0)
    expect(d!.stdDevOffset).toBe(0)
    expect(d!.detail).toBe('在近 5 次记录的平常范围（4.18~9.82小时）内')
  })

  it('略偏离：超出带但不超过 (k+1)σ', () => {
    const d = deviationFromBaseline(10, base())!
    expect(d.direction).toBe('above')
    expect(d.level).toBe('slight')
    expect(d.detail).toBe('略高于个人平常范围（4.18~9.82小时）')
    expect(d.deviationPercent).toBe(43)
    expect(d.stdDevOffset).toBe(2.13)
  })

  it('明显偏离：超过 (k+1)σ', () => {
    const flat = buildPersonalBaseline(
      [0, 1, 2, 3, 4, 5].map(i => mkMetric('sleep', 7, daysBack(REF, i))),
      { refDate: REF },
    )[0]
    const d = deviationFromBaseline(10, flat)!
    expect(d.direction).toBe('above')
    expect(d.level).toBe('notable')
    expect(d.detail).toBe('明显高于个人平常范围（6.86~7.14小时）')
  })

  it('低于带同样分档', () => {
    const d = deviationFromBaseline(3, base())!
    expect(d.direction).toBe('below')
    expect(d.level).toBe('slight')
    expect(d.detail).toBe('略低于个人平常范围（4.18~9.82小时）')
  })

  it('带宽倍数可调（越小越敏感）', () => {
    const d = deviationFromBaseline(8.6, base(), { bandMultiplier: 1 })!
    expect(d.band).toEqual([5.59, 8.41])
    expect(d.direction).toBe('above')
    expect(d.level).toBe('slight')
  })
})

// ============================================================
// 偏离提示
// ============================================================

describe('偏离提示（baselineInsights）', () => {
  it('每类型取最新一次记录对照，偏离档位优先排序', () => {
    const sleep = [
      ...Array.from({ length: 5 }, (_, i) => mkMetric('sleep', 7, daysBack(REF, i + 1))),
      mkMetric('sleep', 10, daysBack(REF, 0)),
    ]
    const weight = Array.from({ length: 5 }, (_, i) => mkMetric('weight', 60, daysBack(REF, i)))
    const list = baselineInsights([...sleep, ...weight], { refDate: REF })
    expect(list.map(i => i.type)).toEqual(['sleep', 'weight'])
    expect(list[0].label).toBe('睡眠')
    expect(list[0].level).toBe('slight')
    expect(list[0].value).toBe(10)
    expect(list[0].date).toBe(daysBack(REF, 0))
    expect(list[0].sampleCount).toBe(6)
    expect(list[1].level).toBe('within')
  })

  it('未建立基线的类型不出现在提示中', () => {
    const metrics = [0, 1, 2].map(i => mkMetric('weight', 60, daysBack(REF, i)))
    expect(baselineInsights(metrics, { refDate: REF })).toEqual([])
  })

  it('空输入返回空列表', () => {
    expect(baselineInsights([], { refDate: REF })).toEqual([])
  })
})

// ============================================================
// 展示格式与常量
// ============================================================

describe('展示格式与常量', () => {
  it('formatBaselineValue 保留至多 2 位小数并去尾零', () => {
    expect(formatBaselineValue(7.5)).toBe('7.5')
    expect(formatBaselineValue(6.86)).toBe('6.86')
    expect(formatBaselineValue(7)).toBe('7')
  })

  it('常量与设计值对齐', () => {
    expect(BASELINE_WINDOW_DAYS).toBe(30)
    expect(BASELINE_MIN_SAMPLES).toBe(5)
    expect(BASELINE_BAND_MULTIPLIER).toBe(2)
  })
})

// ============================================================
// 中性文案（过 neutrality-checker）
// ============================================================

describe('中性文案（过 neutrality-checker）', () => {
  it('声明、档位标签与偏离描述均无中性命中', () => {
    const base = buildPersonalBaseline(
      [6, 8, 7, 9, 5].map((v, i) => mkMetric('sleep', v, daysBack(REF, i))),
      { refDate: REF },
    )[0]
    const flat = buildPersonalBaseline(
      [0, 1, 2, 3, 4, 5].map(i => mkMetric('sleep', 7, daysBack(REF, i))),
      { refDate: REF },
    )[0]
    const texts = [
      BASELINE_DISCLAIMER,
      ...Object.values(BASELINE_LEVEL_META).map(m => m.label),
      deviationFromBaseline(7, base)!.detail,
      deviationFromBaseline(10, base)!.detail,
      deviationFromBaseline(3, base)!.detail,
      deviationFromBaseline(10, flat)!.detail,
      deviationFromBaseline(2, flat)!.detail,
    ]
    for (const t of texts) {
      expect(checkNeutrality(t).flag, t).toBe(false)
    }
  })
})