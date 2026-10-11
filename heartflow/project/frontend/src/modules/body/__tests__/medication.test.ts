// ============================================================
// 用药 / 补剂追踪引擎测试（INCR-591）
// 条目归一化 / 今日时点 / 依从率 / 逐日序列 / 副作用统计
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  MEDICATION_KIND_META,
  MEDICATION_FREQUENCY_META,
  SIDE_EFFECT_PRESETS,
  MEDICATION_DISCLAIMER,
  normalizeTimeSlot,
  normalizeWeekdays,
  normalizeMedicationItem,
  medicationsFromItems,
  normalizeDose,
  dosesFromList,
  scheduledDatesInWindow,
  medicationAdherence,
  medicationTodaySlots,
  pendingMedicationSlots,
  medicationDailySeries,
  normalizeSideEffect,
  sideEffectsFromList,
  sideEffectStats,
  sideEffectByMedication,
  medicationAdherenceInsight,
} from '../medication'
import type { MedicationItem, MedicationDose, SideEffectLog } from '../types'
import { getLocalDateKey } from '../../../utils/time'

function dayKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return getLocalDateKey(d)
}

function isoAt(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

function item(partial: Partial<MedicationItem> & { name: string }): MedicationItem {
  return {
    id: partial.id ?? `med_${partial.name}`,
    name: partial.name,
    kind: partial.kind ?? 'medication',
    amount: partial.amount,
    unit: partial.unit,
    frequency: partial.frequency ?? 'daily',
    times: partial.times ?? [],
    weekdays: partial.weekdays,
    startDate: partial.startDate ?? '2026-01-01',
    endDate: partial.endDate,
    note: partial.note,
    enabled: partial.enabled ?? true,
    createdAt: partial.createdAt ?? isoAt('2026-01-01'),
  }
}

function dose(itemId: string, date: string, slot = '', skipped = false): MedicationDose {
  return { id: `${itemId}_${date}_${slot}`, itemId, slot: slot || undefined, skipped, date, at: isoAt(date) }
}

function se(name: string, severity: number, date: string, itemId?: string): SideEffectLog {
  return { id: `${name}_${date}`, name, severity: severity as SideEffectLog['severity'], itemId, date, at: isoAt(date) }
}

describe('用药引擎 · 常量与元数据', () => {
  it('类型与频率元数据齐备', () => {
    expect(MEDICATION_KIND_META.medication.label).toBe('药品')
    expect(MEDICATION_KIND_META.supplement.label).toBe('补剂')
    expect(MEDICATION_FREQUENCY_META.daily.label).toBe('每日')
    expect(MEDICATION_FREQUENCY_META.asNeeded.label).toBe('按需')
  })

  it('副作用预设含常见项且免责声明为非医疗口径', () => {
    expect(SIDE_EFFECT_PRESETS).toContain('恶心')
    expect(MEDICATION_DISCLAIMER).toContain('不构成任何用药建议')
  })
})

describe('normalizeTimeSlot / normalizeWeekdays', () => {
  it('合法时点保留，非法置空', () => {
    expect(normalizeTimeSlot('08:00')).toBe('08:00')
    expect(normalizeTimeSlot(' 23:59 ')).toBe('23:59')
    expect(normalizeTimeSlot('24:00')).toBe('')
    expect(normalizeTimeSlot('8:00')).toBe('')
    expect(normalizeTimeSlot('abc')).toBe('')
    expect(normalizeTimeSlot(8)).toBe('')
  })

  it('每周服药日去重、仅 0-6、升序', () => {
    expect(normalizeWeekdays([3, 1, 1, 7, -1, 5])).toEqual([1, 3, 5])
    expect(normalizeWeekdays('x')).toEqual([])
  })
})

describe('normalizeMedicationItem', () => {
  it('正常输入归一化并补齐默认值', () => {
    const it = normalizeMedicationItem({ name: '  维生素D ', times: ['20:00', '08:00', '08:00'] })
    expect(it).not.toBeNull()
    expect(it!.name).toBe('维生素D')
    expect(it!.kind).toBe('medication')
    expect(it!.frequency).toBe('daily')
    expect(it!.times).toEqual(['08:00', '20:00'])
    expect(it!.enabled).toBe(true)
  })

  it('缺少名称返回 null', () => {
    expect(normalizeMedicationItem({ name: '   ' })).toBeNull()
    expect(normalizeMedicationItem(null)).toBeNull()
  })

  it('非每周频率忽略 weekdays，每周频率保留', () => {
    expect(normalizeMedicationItem({ name: 'a', frequency: 'daily', weekdays: [1, 2] })!.weekdays).toBeUndefined()
    expect(normalizeMedicationItem({ name: 'a', frequency: 'weekly', weekdays: [1, 2] })!.weekdays).toEqual([1, 2])
  })

  it('剂量与单位仅在有效时保留', () => {
    expect(normalizeMedicationItem({ name: 'a', amount: 0, unit: '  ' })!.amount).toBeUndefined()
    expect(normalizeMedicationItem({ name: 'a', amount: 0, unit: '  ' })!.unit).toBeUndefined()
    expect(normalizeMedicationItem({ name: 'a', amount: 1.5, unit: ' 片 ' })!.unit).toBe('片')
  })
})

describe('medicationsFromItems', () => {
  it('丢弃无效项，非数组返回空', () => {
    const list = medicationsFromItems([item({ name: 'a' }), { name: ' ' } as any])
    expect(list.length).toBe(1)
    expect(medicationsFromItems(null)).toEqual([])
  })
})

describe('normalizeDose / dosesFromList', () => {
  it('缺条目 id 返回 null，时点非法置空', () => {
    expect(normalizeDose({ itemId: '' })).toBeNull()
    const d = normalizeDose({ itemId: 'm1', slot: 'bad', at: isoAt('2026-03-02') })
    expect(d!.slot).toBeUndefined()
    expect(d!.date).toBe('2026-03-02')
  })

  it('窗口过滤并按时间倒序', () => {
    const list = [dose('m1', dayKey(40)), dose('m1', dayKey(1))]
    const out = dosesFromList(list, 30)
    expect(out.length).toBe(1)
    expect(out[0].date).toBe(dayKey(1))
  })
})

describe('scheduledDatesInWindow', () => {
  it('每日条目窗口内逐日计数', () => {
    const it = item({ name: 'a', frequency: 'daily', startDate: dayKey(10) })
    expect(scheduledDatesInWindow(it, 7, dayKey(0)).length).toBe(7)
  })

  it('每周条目只计指定星期', () => {
    const wd = new Date()
    const today = getLocalDateKey(wd)
    const it = item({ name: 'a', frequency: 'weekly', weekdays: [wd.getDay()], startDate: dayKey(30) })
    // 近 7 天恰好命中今天所在的星期一次
    expect(scheduledDatesInWindow(it, 7, today).length).toBe(1)
  })

  it('按需与停用返回空，起始日晚于窗口不计', () => {
    expect(scheduledDatesInWindow(item({ name: 'a', frequency: 'asNeeded' }), 7, dayKey(0))).toEqual([])
    expect(scheduledDatesInWindow(item({ name: 'a', enabled: false }), 7, dayKey(0))).toEqual([])
    expect(scheduledDatesInWindow(item({ name: 'a', startDate: dayKey(0) }), 7, dayKey(0))).toEqual([dayKey(0)])
  })
})

describe('medicationAdherence', () => {
  it('按计划时点统计完成度', () => {
    const it = item({ name: 'a', frequency: 'daily', times: ['08:00', '20:00'], startDate: dayKey(3) })
    const doses = [dose(it.id, dayKey(0), '08:00'), dose(it.id, dayKey(0), '20:00', true)]
    const [a] = medicationAdherence([it], doses, 4, dayKey(0))
    expect(a.planned).toBe(8) // 4 天 × 2 时点
    expect(a.taken).toBe(1)
    expect(a.skipped).toBe(1)
    expect(a.rate).toBe(13) // round(1/8*100)
  })

  it('按需条目无计划，rate 为 null', () => {
    const it = item({ name: 'a', frequency: 'asNeeded' })
    const [a] = medicationAdherence([it], [], 30, dayKey(0))
    expect(a.planned).toBe(0)
    expect(a.rate).toBeNull()
  })
})

describe('medicationTodaySlots / pendingMedicationSlots', () => {
  it('列出今日计划时点并标记已服/已跳过', () => {
    const it = item({ name: 'a', frequency: 'daily', times: ['08:00', '20:00'], startDate: dayKey(5) })
    const doses = [dose(it.id, dayKey(0), '08:00')]
    const slots = medicationTodaySlots([it], doses, dayKey(0), new Date(2026, 0, 1, 21, 0))
    expect(slots.length).toBe(2)
    expect(slots[0].taken).toBe(true)
    expect(slots[1].taken).toBe(false)
    expect(slots[1].due).toBe(true)
    const pending = pendingMedicationSlots([it], doses, dayKey(0), new Date(2026, 0, 1, 21, 0))
    expect(pending.length).toBe(1)
    expect(pending[0].slot).toBe('20:00')
  })

  it('未到时的时点 due=false', () => {
    const it = item({ name: 'a', frequency: 'daily', times: ['20:00'], startDate: dayKey(5) })
    const slots = medicationTodaySlots([it], [], dayKey(0), new Date(2026, 0, 1, 8, 0))
    expect(slots[0].due).toBe(false)
  })

  it('按需与停用条目不出现在今日时点', () => {
    const a = item({ name: 'a', frequency: 'asNeeded' })
    const b = item({ name: 'b', enabled: false })
    expect(medicationTodaySlots([a, b], [], dayKey(0))).toEqual([])
  })
})

describe('medicationDailySeries', () => {
  it('生成窗口逐日序列且末行为今天', () => {
    const series = medicationDailySeries([dose('m1', dayKey(0)), dose('m1', dayKey(0), '20:00', true)], 7, dayKey(0))
    expect(series.length).toBe(7)
    const last = series[series.length - 1]
    expect(last.date).toBe(dayKey(0))
    expect(last.taken).toBe(1)
    expect(last.skipped).toBe(1)
    expect(last.hasData).toBe(true)
  })
})

describe('副作用归一化与统计', () => {
  it('normalizeSideEffect 缺名返回 null，严重度夹取', () => {
    expect(normalizeSideEffect({ name: ' ' })).toBeNull()
    expect(normalizeSideEffect({ name: '恶心', severity: 9 })!.severity).toBe(3)
    expect(normalizeSideEffect({ name: '恶心', severity: -3 })!.severity).toBe(0)
  })

  it('sideEffectsFromList 窗口过滤', () => {
    const out = sideEffectsFromList([se('恶心', 1, dayKey(40)), se('恶心', 2, dayKey(1))], 30)
    expect(out.length).toBe(1)
  })

  it('sideEffectStats 按频次聚合', () => {
    const stats = sideEffectStats([se('恶心', 1, dayKey(1)), se('恶心', 3, dayKey(2)), se('头晕', 1, dayKey(0))])
    expect(stats[0].name).toBe('恶心')
    expect(stats[0].count).toBe(2)
    expect(stats[0].avgSeverity).toBe(2)
    expect(stats[0].maxSeverity).toBe(3)
  })

  it('sideEffectByMedication 关联条目并归入未关联', () => {
    const it = item({ id: 'm1', name: '阿司匹林' })
    const out = sideEffectByMedication([se('恶心', 1, dayKey(0), 'm1'), se('头晕', 1, dayKey(0))], [it])
    const linked = out.find(o => o.itemId === 'm1')!
    expect(linked.name).toBe('阿司匹林')
    expect(linked.count).toBe(1)
    expect(out.find(o => o.itemId === '')!.name).toBe('未关联')
  })
})

describe('medicationAdherenceInsight', () => {
  it('空输入给出引导语', () => {
    expect(medicationAdherenceInsight([])).toContain('添加用药或补剂后')
  })

  it('全按需给出无固定时点提示', () => {
    const it = item({ name: 'a', frequency: 'asNeeded' })
    expect(medicationAdherenceInsight(medicationAdherence([it], [], 30, dayKey(0)))).toContain('按需条目不计完成度')
  })

  it('给出中性完成度陈述', () => {
    const it = item({ name: 'a', frequency: 'daily', times: ['08:00'], startDate: dayKey(1) })
    const insight = medicationAdherenceInsight(medicationAdherence([it], [dose(it.id, dayKey(0), '08:00')], 2, dayKey(0)))
    expect(insight).toContain('计划时点')
  })
})
