// ============================================================
// INCR-562：呈现式时间感知引擎测试
// 覆盖 #5 超日节律 / #17 昼夜余弦 / #61 碎片化 / #63 稀缺感知 / #64 时间熵
// 判别力前提：TZ=Asia/Shanghai；startedAt 用本地时间构造的 ISO 串（无 Z）；
// 引擎 now 由测试显式注入，避免依赖系统时钟。elapsed 单位为毫秒。
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, afterAll } from 'vitest'
import type { FocusSession } from '../../../types'
import {
  ultradianRhythm,
  circadianCosine,
  fragmentation,
  scarcityPerception,
  timeEntropy,
} from '../time-perception'

afterAll(() => {
  process.env.TZ = ORIGINAL_TZ
})

/** 测试基准时刻：本地 2026-10-10 12:00:00 */
const NOW = new Date(2026, 9, 10, 12, 0, 0).getTime()

/** 以本地时区构造某时刻的 ISO 串（无 Z），引擎按本地解析回来 */
function isoAt(y: number, m0: number, d: number, h: number, min: number): string {
  return new Date(y, m0, d, h, min, 0, 0).toISOString()
}

/** 构造专注会话（elapsed 单位：毫秒） */
function sess(id: string, elapsedMs: number, startedAt: string, tags: string[] = []): FocusSession {
  return {
    id,
    status: 'completed',
    mode: 'focus',
    plannedDuration: 0,
    elapsed: elapsedMs,
    startedAt,
    pausedDuration: 0,
    pausedAt: null,
    completedAt: startedAt,
    tags,
    note: '',
    carrierId: null,
  }
}

const MIN = 60000

describe('INCR-562 #5 超日节律', () => {
  it('空输入：全零、无峰值、无起止整点', () => {
    const r = ultradianRhythm([])
    expect(r.totalSessions).toBe(0)
    expect(r.hourBuckets.every((b) => b.count === 0 && b.share === 0)).toBe(true)
    expect(r.peakHours).toEqual([])
    expect(r.peakShare).toBe(0)
    expect(r.earliestHour).toBeNull()
    expect(r.latestHour).toBeNull()
  })

  it('启动时段的 24h 分布 + 自身峰值正确', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 9, 0)),
      sess('b', 30 * MIN, isoAt(2026, 9, 5, 9, 30)),
      sess('c', 30 * MIN, isoAt(2026, 9, 6, 14, 0)),
    ]
    const r = ultradianRhythm(sessions)
    expect(r.totalSessions).toBe(3)
    expect(r.hourBuckets[9].count).toBe(2)
    expect(r.hourBuckets[14].count).toBe(1)
    expect(r.peakHours).toEqual([9])
    expect(r.peakShare).toBeCloseTo(2 / 3, 5)
    expect(r.earliestHour).toBe(9)
    expect(r.latestHour).toBe(14)
  })

  it('并列峰值全列、跨午夜整点正确', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 0, 0)),
      sess('b', 30 * MIN, isoAt(2026, 9, 5, 23, 0)),
      sess('c', 30 * MIN, isoAt(2026, 9, 5, 23, 30)),
    ]
    const r = ultradianRhythm(sessions)
    expect(r.peakHours).toEqual([23])
    expect(r.earliestHour).toBe(0)
    expect(r.latestHour).toBe(23)
  })

  it('无效会话（无 startedAt / elapsed≤0）被排除', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 10, 0)),
      { ...sess('b', 0, isoAt(2026, 9, 5, 11, 0)), elapsed: 0 },
      { ...sess('c', 30 * MIN, ''), startedAt: null },
    ]
    const r = ultradianRhythm(sessions)
    expect(r.totalSessions).toBe(1)
    expect(r.hourBuckets[10].count).toBe(1)
  })
})

describe('INCR-562 #17 个性化昼夜余弦节律', () => {
  it('空输入：零分钟、无峰值、吻合度 0、昼相占位', () => {
    const r = circadianCosine([])
    expect(r.totalMinutes).toBe(0)
    expect(r.peakHour).toBeNull()
    expect(r.alignment).toBe(0)
    expect(r.dayPhase).toBe('—')
    expect(r.hourMinutes.every((m) => m === 0)).toBe(true)
  })

  it('单峰（hour 20）→ peakHour 20、昼相「傍晚 · 夜晚」', () => {
    const sessions = [sess('a', 60 * MIN, isoAt(2026, 9, 5, 20, 0))]
    const r = circadianCosine(sessions)
    expect(r.peakHour).toBe(20)
    expect(r.dayPhase).toBe('傍晚 · 夜晚')
    expect(r.alignment).toBeGreaterThan(0)
    expect(r.alignment).toBeLessThanOrEqual(1)
  })

  it('余弦形分布 → alignment ≈ 1（吻合度极高）', () => {
    const peak = 13
    const sessions: FocusSession[] = []
    for (let h = 0; h < 24; h++) {
      const c = 0.5 * (1 + Math.cos((2 * Math.PI * (h - peak)) / 24))
      const minutes = Math.round(c * 60)
      if (minutes <= 0) continue
      sessions.push(sess(`s${h}`, minutes * MIN, isoAt(2026, 9, 5, h, 0)))
    }
    const r = circadianCosine(sessions)
    expect(r.peakHour).toBe(peak)
    expect(r.dayPhase).toBe('午前')
    expect(r.alignment).toBeGreaterThan(0.999)
  })

  it('平坦分布（每日等量）→ alignment ≈ 0（无昼夜起伏）', () => {
    const sessions: FocusSession[] = []
    for (let h = 0; h < 24; h++) {
      sessions.push(sess(`s${h}`, 30 * MIN, isoAt(2026, 9, 5, h, 0)))
    }
    const r = circadianCosine(sessions)
    expect(r.alignment).toBeCloseTo(0, 5)
  })
})

describe('INCR-562 #61 时间碎片化', () => {
  it('空输入：零、碎片占比 0、间隔 null、无同日多段日', () => {
    const r = fragmentation([])
    expect(r.totalSessions).toBe(0)
    expect(r.durationBuckets.every((b) => b.count === 0)).toBe(true)
    expect(r.shortShare).toBe(0)
    expect(r.avgSessionMin).toBe(0)
    expect(r.longestSingleMin).toBe(0)
    expect(r.avgGapMin).toBeNull()
    expect(r.sameDayMultiDays).toBe(0)
  })

  it('时长桶分布 + 碎片占比 + 均值 + 最长单段', () => {
    const sessions = [
      sess('a', 5 * MIN, isoAt(2026, 9, 5, 9, 0)),
      sess('b', 15 * MIN, isoAt(2026, 9, 5, 11, 0)),
      sess('c', 40 * MIN, isoAt(2026, 9, 5, 13, 0)),
    ]
    const r = fragmentation(sessions)
    expect(r.totalSessions).toBe(3)
    expect(r.durationBuckets.map((b) => b.count)).toEqual([1, 1, 1]) // 短/中/长
    expect(r.shortShare).toBeCloseTo(1 / 3, 5)
    expect(r.avgSessionMin).toBeCloseTo(20, 5)
    expect(r.longestSingleMin).toBeCloseTo(40, 5)
  })

  it('同日相邻间隔：9:00 与 9:30 同日本地日 → 间隔 30min', () => {
    const sessions = [
      sess('a', 25 * MIN, isoAt(2026, 9, 5, 9, 0)),
      sess('b', 25 * MIN, isoAt(2026, 9, 5, 9, 30)),
    ]
    const r = fragmentation(sessions)
    expect(r.sameDayMultiDays).toBe(1)
    expect(r.avgGapMin).toBeCloseTo(30, 5)
  })

  it('跨本地日的会话不计入同日间隔', () => {
    const sessions = [
      sess('a', 25 * MIN, isoAt(2026, 9, 5, 9, 0)),
      sess('b', 25 * MIN, isoAt(2026, 9, 6, 9, 30)),
    ]
    const r = fragmentation(sessions)
    expect(r.sameDayMultiDays).toBe(0)
    expect(r.avgGapMin).toBeNull()
  })
})

describe('INCR-562 #63 时间稀缺感知', () => {
  it('空输入：窗口 14 天、零、连续活跃 0', () => {
    const r = scarcityPerception([], NOW)
    expect(r.windowDays).toBe(14)
    expect(r.daily.length).toBe(14)
    expect(r.totalMinutes).toBe(0)
    expect(r.activeDays).toBe(0)
    expect(r.avgMinutes).toBe(0)
    expect(r.trendPerDay).toBe(0)
    expect(r.recentActiveStreak).toBe(0)
  })

  it('窗口内逐日铺开 + 连续活跃天数 + 趋势方向', () => {
    const sessions = [
      sess('a', 120 * MIN, isoAt(2026, 8, 27, 10, 0)), // 窗口首日记 2026-09-27
      sess('b', 30 * MIN, isoAt(2026, 9, 9, 10, 0)), // 倒数第二日 2026-10-09
      sess('c', 60 * MIN, isoAt(2026, 9, 10, 10, 0)), // 当日 2026-10-10
    ]
    const r = scarcityPerception(sessions, NOW)
    expect(r.daily.length).toBe(14)
    expect(r.daily[0].dateKey).toBe('2026-09-27')
    expect(r.daily[r.daily.length - 1].dateKey).toBe('2026-10-10')
    expect(r.totalMinutes).toBeCloseTo(210, 5)
    expect(r.activeDays).toBe(3)
    expect(r.avgMinutes).toBeCloseTo(210 / 14, 5)
    expect(r.recentActiveStreak).toBe(2) // 当日 + 前一日连续，再前一日空断开
    expect(r.trendPerDay).toBeLessThan(0) // 后半窗口日均低于前半
  })

  it('窗口天数可定制（windowDays=3）', () => {
    const sessions = [sess('a', 45 * MIN, isoAt(2026, 9, 10, 10, 0))]
    const r = scarcityPerception(sessions, NOW, 3)
    expect(r.windowDays).toBe(3)
    expect(r.daily.length).toBe(3)
    expect(r.activeDays).toBe(1)
    expect(r.recentActiveStreak).toBe(1)
  })
})

describe('INCR-562 #64 时间熵', () => {
  it('空输入：熵 0、maxBits 0、归一化 0', () => {
    const e = timeEntropy([])
    expect(e.entropyBits).toBe(0)
    expect(e.maxBits).toBe(0)
    expect(e.normalized).toBe(0)
    expect(e.distribution).toEqual([])
  })

  it('单 tag 全集中 → 熵 0、单桶', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 9, 0), ['work']),
      sess('b', 30 * MIN, isoAt(2026, 9, 6, 9, 0), ['work']),
    ]
    const e = timeEntropy(sessions)
    expect(e.entropyBits).toBe(0)
    expect(e.distribution.length).toBe(1)
    expect(e.distribution[0].key).toBe('work')
  })

  it('两 tag 均分 → 熵 = 1 bit、归一化 = 1', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 9, 0), ['work']),
      sess('b', 30 * MIN, isoAt(2026, 9, 6, 9, 0), ['work']),
      sess('c', 30 * MIN, isoAt(2026, 9, 7, 9, 0), ['read']),
      sess('d', 30 * MIN, isoAt(2026, 9, 8, 9, 0), ['read']),
    ]
    const e = timeEntropy(sessions)
    expect(e.entropyBits).toBeCloseTo(1, 5)
    expect(e.maxBits).toBeCloseTo(1, 5)
    expect(e.normalized).toBeCloseTo(1, 5)
    expect(e.distribution[0].key).toBe('work') // 计数降序、并列取先入
  })

  it('无 tag 归入「未标记」；多 tag 会话按 tag 各计一次', () => {
    const sessions = [
      sess('a', 30 * MIN, isoAt(2026, 9, 5, 9, 0)), // 未标记
      sess('b', 30 * MIN, isoAt(2026, 9, 6, 9, 0), ['x', 'y']), // x,y 各 +1
      sess('c', 30 * MIN, isoAt(2026, 9, 7, 9, 0), ['x']), // x +1
    ]
    const e = timeEntropy(sessions)
    const keys = e.distribution.map((d) => d.key).sort()
    expect(keys).toEqual(['x', 'y', '未标记'])
    const x = e.distribution.find((d) => d.key === 'x')!
    expect(x.count).toBe(2)
  })
})
