// 用机 7 日趋势单测：默认关契约 + 纯聚合边界
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import {
  USAGE_TREND_ON_KEY,
  USAGE_HISTORY_KEY,
  computeUsageTrend,
  type UsageDayMap,
} from '../usage-history'

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('computeUsageTrend · 7 日滚动均/环比', () => {
  const today = '2026-12-06'

  it('窗口内无任何记录 → enough=false，不出 0 均值误导', () => {
    expect(computeUsageTrend({}, today)).toEqual({
      avg7: 0, prevAvg7: null, deltaPct: null, enough: false,
    })
  })

  it('仅当日有记录 → 均值为当日/7，enough=true，无环比', () => {
    const t = computeUsageTrend({ '2026-12-06': 140 }, today)
    expect(t.enough).toBe(true)
    expect(t.avg7).toBe(20)
    expect(t.prevAvg7).toBeNull()
    expect(t.deltaPct).toBeNull()
  })

  it('前 7 日有记录 → 出环比，方向正确', () => {
    // 当前窗口 11-30~12-06 各 140；前窗口 11-23~11-29 各 70
    const map: UsageDayMap = {
      '2026-11-23': 70, '2026-11-24': 70, '2026-11-25': 70,
      '2026-11-26': 70, '2026-11-27': 70, '2026-11-28': 70, '2026-11-29': 70,
      '2026-11-30': 140, '2026-12-01': 140, '2026-12-02': 140,
      '2026-12-03': 140, '2026-12-04': 140, '2026-12-05': 140, '2026-12-06': 140,
    }
    const t = computeUsageTrend(map, today)
    expect(t.avg7).toBe(140)
    expect(t.prevAvg7).toBe(70)
    expect(t.deltaPct).toBe(100)
  })

  it('前窗口总和为 0 → 不出环比（避免除零）', () => {
    const t = computeUsageTrend({ '2026-12-06': 70 }, today)
    expect(t.deltaPct).toBeNull()
  })

  it('非法/负数值被忽略，不影响均值', () => {
    const t = computeUsageTrend({
      '2026-12-06': 70,
      '2026-12-05': -10,
      '2026-12-04': Number.NaN,
      'bad-key': 999,
    } as unknown as UsageDayMap, today)
    expect(t.avg7).toBe(10)
  })

  it('跨月/跨年边界正确（复用 dateKeysOf 口径）', () => {
    const t = computeUsageTrend({ '2025-12-31': 70, '2026-01-01': 70 }, '2026-01-01')
    expect(t.avg7).toBe(20)
  })
})

describe('useUsageHistory · 默认关与本地累积', () => {
  // 模块级单例：每个用例动态 import 拿全新实例（beforeEach 已 resetModules + 换 mock storage）
  // storage 也必须从同一动态图里取，否则静态 import 的引用被 resetModules 换成不同实例
  async function fresh() {
    const mod = await import('../usage-history')
    const { storage } = await import('../../../engine/storage')
    return { c: mod.useUsageHistory(), storage }
  }

  it('默认关：读取为 false，recordToday 不落盘', async () => {
    const { c, storage } = await fresh()
    expect(c.enabled.value).toBe(false)
    c.recordToday(120, '2026-12-06')
    expect(c.days.value).toEqual({})
    expect(storage.getKV<unknown>(USAGE_HISTORY_KEY, null)).toEqual(null)
  })

  it('开启后累积当日总分钟，重复同日覆盖而非累加', async () => {
    const { c, storage } = await fresh()
    c.setEnabled(true)
    expect(storage.getKV<boolean>(USAGE_TREND_ON_KEY, false)).toBe(true)
    c.recordToday(100, '2026-12-06')
    c.recordToday(160, '2026-12-06')
    expect(c.days.value['2026-12-06']).toBe(160)
    expect(storage.getKV<UsageDayMap>(USAGE_HISTORY_KEY, {})['2026-12-06']).toBe(160)
  })

  it('关闭后停止累积，但保留既有历史（用户数据不误删）', async () => {
    const { c } = await fresh()
    c.setEnabled(true)
    c.recordToday(100, '2026-12-06')
    c.setEnabled(false)
    c.recordToday(999, '2026-12-07')
    expect(c.days.value).toEqual({ '2026-12-06': 100 })
  })

  it('非法日键/负分钟被忽略', async () => {
    const { c } = await fresh()
    c.setEnabled(true)
    c.recordToday(100, 'bad-key')
    c.recordToday(-5, '2026-12-06')
    c.recordToday(Number.NaN, '2026-12-06')
    expect(c.days.value).toEqual({})
  })
})
