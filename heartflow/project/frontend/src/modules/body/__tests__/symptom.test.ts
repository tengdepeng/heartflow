// ============================================================
// 症状追踪引擎测试（INCR-592）
// 归一化 / 频次统计 / 逐日分布 / 睡眠·饮食事实对照 / 周期阶段分布
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  SYMPTOM_PRESETS,
  SYMPTOM_SEVERITY_META,
  SYMPTOM_DISCLAIMER,
  symptomSeverityLabel,
  normalizeSymptomLog,
  symptomsFromLogs,
  symptomStats,
  symptomDailySeries,
  symptomCorrelations,
  symptomPhaseBreakdown,
  symptomPhaseInsight,
} from '../symptom'
import type { SymptomRecord } from '../types'
import { getLocalDateKey } from '../../../utils/time'

/** 相对今天偏移 n 天的本地日键 */
function dayKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return getLocalDateKey(d)
}

/** 日键 → 当地正午 ISO（保证 getLocalDateKey 回读同一天） */
function isoAt(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

function rec(name: string, severity: number, date: string, at?: string): SymptomRecord {
  return {
    id: `${name}_${date}`,
    name,
    severity: severity as SymptomRecord['severity'],
    date,
    at: at ?? isoAt(date),
  }
}

describe('症状追踪引擎 · 常量与元数据', () => {
  it('预设症状为 20 项且含常见项', () => {
    expect(SYMPTOM_PRESETS.length).toBe(20)
    expect(SYMPTOM_PRESETS).toContain('头痛')
    expect(SYMPTOM_PRESETS).toContain('疲劳')
  })

  it('严重度元数据覆盖 0-3，标签中性', () => {
    expect(SYMPTOM_SEVERITY_META[0].label).toBe('轻微')
    expect(SYMPTOM_SEVERITY_META[3].label).toBe('明显')
  })

  it('免责声明为非医疗口径', () => {
    expect(SYMPTOM_DISCLAIMER).toContain('不构成任何诊断')
  })

  it('symptomSeverityLabel 越界夹取', () => {
    expect(symptomSeverityLabel(5)).toBe('明显')
    expect(symptomSeverityLabel(-2)).toBe('轻微')
    expect(symptomSeverityLabel(2)).toBe('中度')
  })
})

describe('normalizeSymptomLog', () => {
  it('正常日志归一化为结构化记录', () => {
    const r = normalizeSymptomLog({
      id: 'x1',
      type: 'symptom',
      at: isoAt('2026-07-20'),
      value: { name: '  头痛  ', severity: 2, part: ' 前额 ', durationMin: 30, note: ' 午后 ' },
    })
    expect(r).not.toBeNull()
    expect(r!.name).toBe('头痛')
    expect(r!.severity).toBe(2)
    expect(r!.part).toBe('前额')
    expect(r!.durationMin).toBe(30)
    expect(r!.note).toBe('午后')
    expect(r!.date).toBe('2026-07-20')
  })

  it('缺少症状名返回 null', () => {
    expect(normalizeSymptomLog({ type: 'symptom', value: { severity: 1 } })).toBeNull()
    expect(normalizeSymptomLog({ type: 'symptom', value: { name: '   ' } })).toBeNull()
    expect(normalizeSymptomLog(null)).toBeNull()
  })

  it('严重度归一化到 0-3 且取整', () => {
    expect(normalizeSymptomLog({ value: { name: 'a', severity: 9 } })!.severity).toBe(3)
    expect(normalizeSymptomLog({ value: { name: 'a', severity: -1 } })!.severity).toBe(0)
    expect(normalizeSymptomLog({ value: { name: 'a', severity: 2.4 } })!.severity).toBe(2)
    expect(normalizeSymptomLog({ value: { name: 'a' } })!.severity).toBe(0)
  })

  it('可选字段为空时不写入', () => {
    const r = normalizeSymptomLog({ value: { name: 'a', severity: 1, part: '', note: '  ', durationMin: 0 } })
    expect(r!.part).toBeUndefined()
    expect(r!.note).toBeUndefined()
    expect(r!.durationMin).toBeUndefined()
  })
})

describe('symptomsFromLogs', () => {
  it('仅提取 symptom 类型并按时间倒序', () => {
    const logs = [
      { type: 'sleep', value: { hours: 7 }, at: isoAt(dayKey(1)) },
      { type: 'symptom', value: { name: '头痛', severity: 1 }, at: isoAt(dayKey(2)) },
      { type: 'symptom', value: { name: '疲劳', severity: 2 }, at: isoAt(dayKey(0)) },
    ]
    const out = symptomsFromLogs(logs)
    expect(out.map(r => r.name)).toEqual(['疲劳', '头痛'])
  })

  it('窗口过滤排除过期记录', () => {
    const logs = [
      { type: 'symptom', value: { name: '旧', severity: 1 }, at: isoAt(dayKey(40)) },
      { type: 'symptom', value: { name: '新', severity: 1 }, at: isoAt(dayKey(1)) },
    ]
    const out = symptomsFromLogs(logs, 30)
    expect(out.map(r => r.name)).toEqual(['新'])
  })

  it('非数组返回空', () => {
    expect(symptomsFromLogs(null)).toEqual([])
    expect(symptomsFromLogs(undefined)).toEqual([])
  })
})

describe('symptomStats', () => {
  it('按症状名聚合频次与严重度，按频次降序', () => {
    const records = [
      rec('头痛', 1, dayKey(1)),
      rec('头痛', 3, dayKey(2)),
      rec('疲劳', 2, dayKey(3)),
    ]
    const stats = symptomStats(records)
    expect(stats[0].name).toBe('头痛')
    expect(stats[0].count).toBe(2)
    expect(stats[0].avgSeverity).toBe(2)
    expect(stats[0].maxSeverity).toBe(3)
    expect(stats[0].lastDate).toBe(dayKey(1))
    expect(stats[1].name).toBe('疲劳')
  })

  it('同频按名称升序，空输入返回空', () => {
    const stats = symptomStats([rec('b', 1, dayKey(1)), rec('a', 1, dayKey(1))])
    expect(stats.map(s => s.name)).toEqual(['a', 'b'])
    expect(symptomStats([])).toEqual([])
    expect(symptomStats(null)).toEqual([])
  })
})

describe('symptomDailySeries', () => {
  it('生成窗口内逐日序列且末日为今天', () => {
    const series = symptomDailySeries([rec('头痛', 2, dayKey(0)), rec('疲劳', 1, dayKey(0))], 7)
    expect(series.length).toBe(7)
    expect(series[series.length - 1].date).toBe(dayKey(0))
    expect(series[series.length - 1].count).toBe(2)
    expect(series[series.length - 1].maxSeverity).toBe(2)
    expect(series[series.length - 1].hasData).toBe(true)
    expect(series[0].hasData).toBe(false)
  })

  it('默认窗口为 14 天', () => {
    expect(symptomDailySeries([]).length).toBe(14)
  })
})

describe('symptomCorrelations', () => {
  it('给出有症状日与无症状日的因素均值对照', () => {
    const d0 = dayKey(0)
    const d1 = dayKey(1)
    const d2 = dayKey(2)
    const d3 = dayKey(3)
    const records = [rec('头痛', 1, d0), rec('头痛', 1, d1)]
    const logs = [
      { type: 'sleep', value: { hours: 5 }, at: isoAt(d0) },
      { type: 'sleep', value: { hours: 5 }, at: isoAt(d1) },
      { type: 'sleep', value: { hours: 8 }, at: isoAt(d2) },
      { type: 'sleep', value: { hours: 8 }, at: isoAt(d3) },
    ]
    const out = symptomCorrelations(records, logs, 30)
    const sleep = out.find(c => c.key === 'sleep')!
    expect(sleep.withSymptomAvg).toBe(5)
    expect(sleep.withoutSymptomAvg).toBe(8)
    expect(sleep.delta).toBe(-3)
    expect(sleep.hasSignal).toBe(true)
  })

  it('单侧样本不足时不给对照（hasSignal=false, delta=null）', () => {
    const records = [rec('头痛', 1, dayKey(0))]
    const logs = [
      { type: 'sleep', value: { hours: 6 }, at: isoAt(dayKey(0)) },
      { type: 'sleep', value: { hours: 8 }, at: isoAt(dayKey(2)) },
      { type: 'sleep', value: { hours: 8 }, at: isoAt(dayKey(3)) },
    ]
    const out = symptomCorrelations(records, logs, 30)
    const sleep = out.find(c => c.key === 'sleep')!
    expect(sleep.hasSignal).toBe(false)
    expect(sleep.delta).toBeNull()
  })

  it('始终返回睡眠与饮食两项对照', () => {
    const out = symptomCorrelations([], [], 30)
    expect(out.map(c => c.key)).toEqual(['sleep', 'meal'])
  })
})

describe('symptomPhaseBreakdown', () => {
  const history = [
    { start: '2026-01-05', duration: 5 },
    { start: '2026-02-02', duration: 5 },
    { start: '2026-03-02', duration: 5 },
  ]

  it('无周期历史返回空数组', () => {
    expect(symptomPhaseBreakdown([rec('头痛', 1, '2026-03-02')], [])).toEqual([])
  })

  it('有周期历史时归入四个阶段，经期起始日计为经期', () => {
    const out = symptomPhaseBreakdown([rec('经痛', 2, '2026-03-02')], history)
    expect(out.map(p => p.phase)).toEqual(['menstrual', 'follicular', 'ovulation', 'luteal'])
    const menstrual = out.find(p => p.phase === 'menstrual')!
    expect(menstrual.count).toBe(1)
  })

  it('无记录但存在周期历史时返回零计数四阶段', () => {
    const out = symptomPhaseBreakdown([], history)
    expect(out.length).toBe(4)
    expect(out.every(p => p.count === 0)).toBe(true)
  })
})

describe('symptomPhaseInsight', () => {
  it('空输入给出引导语', () => {
    expect(symptomPhaseInsight([])).toContain('记录周期后')
  })

  it('全零给出无归入提示', () => {
    const counts = symptomPhaseBreakdown([], [
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
    ])
    expect(symptomPhaseInsight(counts)).toContain('暂无可归入')
  })

  it('给出中性分布陈述', () => {
    const counts = symptomPhaseBreakdown([rec('经痛', 2, '2026-03-02')], [
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-02', duration: 5 },
    ])
    expect(symptomPhaseInsight(counts)).toContain('条症状记录中')
  })
})
