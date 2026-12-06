// 长期趋势模块单测：默认关契约 + 纯聚合函数边界
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import {
  WELLNESS_ON_KEY,
  WELLNESS_WINDOW_KEY,
  dateKeysOf,
  aggregateByDate,
  todayExerciseMinutes,
} from '../wellness-trends'

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('dateKeysOf · 本地日键窗口', () => {
  it('含今日且升序，跨月边界正确', () => {
    expect(dateKeysOf(3, '2026-03-01')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01'])
  })

  it('跨年边界与闰日', () => {
    expect(dateKeysOf(2, '2024-03-01')).toEqual(['2024-02-29', '2024-03-01'])
    expect(dateKeysOf(2, '2026-01-01')).toEqual(['2025-12-31', '2026-01-01'])
  })

  it('非法日键返回空数组而非 NaN 日期', () => {
    expect(dateKeysOf(3, 'bad-key')).toEqual([])
  })
})

describe('aggregateByDate · 按日聚合', () => {
  interface Row { date: string; value: number }
  const rows: Row[] = [
    { date: '2026-03-01', value: 30 },
    { date: '2026-03-01', value: 20 },
    { date: '2026-02-28', value: 10 },
    { date: '2026-02-20', value: 999 }, // 窗口外
    { date: '2026-03-01', value: Number.NaN }, // 非法值
  ]

  it('sum 模式聚合同日、补零缺失日、忽略窗口外与非法值', () => {
    const out = aggregateByDate(rows, 3, '2026-03-01', r => r.date, r => r.value)
    expect(out).toEqual([
      { date: '2026-02-27', value: 0 },
      { date: '2026-02-28', value: 10 },
      { date: '2026-03-01', value: 50 },
    ])
  })

  it('avg 模式取同日均值，无记录日为 0', () => {
    const out = aggregateByDate(rows, 2, '2026-03-01', r => r.date, r => r.value, 'avg')
    expect(out).toEqual([
      { date: '2026-02-28', value: 10 },
      { date: '2026-03-01', value: 25 },
    ])
  })
})

describe('todayExerciseMinutes · 三环被动带入', () => {
  it('只累计当日合法正时长，非法/负/他日均忽略', () => {
    const rows = [
      { date: '2026-03-01', minutes: 30 },
      { date: '2026-03-01', minutes: 15.4 },
      { date: '2026-03-01', minutes: -5 },
      { date: '2026-03-01', minutes: Number.NaN },
      { date: '2026-02-28', minutes: 999 },
    ]
    expect(todayExerciseMinutes(rows, '2026-03-01', r => r.date, r => r.minutes)).toBe(45)
  })
})

describe('useWellnessTrends · 沉默默认与持久化', () => {
  it('缺省关、窗口 30 天，零行为变化', async () => {
    vi.resetModules()
    const mod = await import('../wellness-trends')
    const ctrl = mod.useWellnessTrends()
    expect(ctrl.enabled.value).toBe(false)
    expect(ctrl.windowDays.value).toBe(30)
    expect(ctrl.windows).toEqual([7, 30, 90])
  })

  it('开关与窗口持久化；非法窗口回落 30', async () => {
    vi.resetModules()
    ;(globalThis as any).localStorage = createMockStorage()
    invalidateCache()
    const { storage } = await import('../../../engine/storage')
    const mod = await import('../wellness-trends')
    const ctrl = mod.useWellnessTrends()
    ctrl.setEnabled(true)
    ctrl.setWindowDays(90)
    expect(storage.getKV<boolean>(WELLNESS_ON_KEY, false)).toBe(true)
    expect(storage.getKV<number>(WELLNESS_WINDOW_KEY, 0)).toBe(90)

    ctrl.setWindowDays(45 as any)
    expect(ctrl.windowDays.value).toBe(30)
  })
})
