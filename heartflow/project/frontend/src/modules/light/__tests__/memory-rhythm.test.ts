// ============================================================
// INCR-561：呈现式记忆节律引擎测试
// 覆盖 #93 遗忘曲线 / #94 显著性 / #95 重复日压缩 / #102 叙事熵
// 判别力前提：TZ=Asia/Shanghai；事件 at 用本地时间字符串（无 Z）；
// 引擎 now 由测试显式注入，避免依赖系统时钟。
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, afterAll } from 'vitest'
import {
  forgettingCurve,
  memorySalience,
  repeatedDayCompression,
  narrativeEntropy,
  type MemoryEvent,
} from '../memory-rhythm'

afterAll(() => {
  process.env.TZ = ORIGINAL_TZ
})

/** 测试基准时刻：本地 2026-10-10 12:00:00 */
const NOW = new Date(2026, 9, 10, 12, 0, 0).getTime()

function ev(id: string, at: string, over: Partial<MemoryEvent> = {}): MemoryEvent {
  return { id, at, kind: 'intention', ...over }
}

describe('INCR-561 #93 遗忘曲线', () => {
  it('空输入：零均值、零淡出、曲线采样 25 点、半衰期 = 90·ln2', () => {
    const f = forgettingCurve([], NOW)
    expect(f.avgRetention).toBe(0)
    expect(f.fadedShare).toBe(0)
    expect(f.curve.length).toBe(25)
    expect(f.halfLifeDays).toBeCloseTo(90 * Math.LN2, 5)
  })

  it('近事件留存高、远事件留存低（Ebbinghaus 衰减方向正确）', () => {
    const events = [
      ev('a', '2026-10-08T12:00:00'), // 2 天前
      ev('b', '2026-01-01T12:00:00'), // ~282 天前
    ]
    const f = forgettingCurve(events, NOW)
    const a = f.eventRetentions.find((r) => r.id === 'a')!
    const b = f.eventRetentions.find((r) => r.id === 'b')!
    expect(a.retention).toBeGreaterThan(0.9)
    expect(b.retention).toBeLessThan(0.1)
    expect(a.ageDays).toBeCloseTo(2, 5)
    expect(b.ageDays).toBeGreaterThan(280)
  })

  it('eventRetentions 按年龄降序（最久远在前）', () => {
    const events = [
      ev('recent', '2026-10-09T12:00:00'),
      ev('old', '2024-10-10T12:00:00'),
      ev('mid', '2025-10-10T12:00:00'),
    ]
    const f = forgettingCurve(events, NOW)
    expect(f.eventRetentions.map((r) => r.id)).toEqual(['old', 'mid', 'recent'])
  })

  it('bloom / 反复触碰 / 高层级 提升稳定性（遗忘更慢）', () => {
    const base = ev('base', '2026-01-01T12:00:00')
    const strong = ev('strong', '2026-01-01T12:00:00', {
      status: 'bloom',
      tier: 'vision',
      createdAt: '2025-12-01T12:00:00', // 被反复触碰
      anchorCount: 4,
      anchorDone: 4,
    })
    const fb = forgettingCurve([base], NOW)
    const fs = forgettingCurve([strong], NOW)
    const rb = fb.eventRetentions[0].retention
    const rs = fs.eventRetentions[0].retention
    expect(rs).toBeGreaterThan(rb)
    expect(fb.fadedShare).toBe(1) // base 早已淡出
  })
})

describe('INCR-561 #94 记忆显著性', () => {
  it('空输入返回空数组', () => {
    expect(memorySalience([], NOW)).toEqual([])
  })

  it('近 + bloom + vision 的意图显著性高于远 + seed + plan', () => {
    const freshBloomVision = ev('a', '2026-10-10T12:00:00', {
      status: 'bloom',
      tier: 'vision',
      createdAt: '2026-10-10T12:00:00',
    })
    const staleSeedPlan = ev('b', '2025-10-10T12:00:00', {
      status: 'seed',
      tier: 'plan',
      createdAt: '2025-09-01T12:00:00',
    })
    const list = memorySalience([freshBloomVision, staleSeedPlan], NOW)
    expect(list[0].id).toBe('a')
    expect(list[0].score).toBeGreaterThan(list[1].score)
    expect(list[0].score).toBeLessThanOrEqual(100)
    expect(list[1].score).toBeGreaterThanOrEqual(0)
  })

  it('近期冥想也可进入显著性前列（修习加成）', () => {
    const a = ev('a', '2026-10-10T12:00:00', { status: 'bloom', tier: 'vision', createdAt: '2026-10-10T12:00:00' })
    const med = ev('m', '2026-10-10T12:00:00', { kind: 'meditation' })
    const old = ev('o', '2024-01-01T12:00:00', { status: 'seed', tier: 'plan' })
    const list = memorySalience([a, med, old], NOW)
    const m = list.find((e) => e.id === 'm')!
    expect(m.score).toBeGreaterThan(0)
    expect(m.kind).toBe('meditation')
  })

  it('返回按 score 降序', () => {
    const events = [
      ev('x', '2026-10-10T12:00:00', { status: 'bloom', tier: 'vision', createdAt: '2026-10-10T12:00:00' }),
      ev('y', '2026-02-10T12:00:00', { status: 'seed', tier: 'plan' }),
      ev('z', '2026-06-10T12:00:00', { status: 'growing', tier: 'target', createdAt: '2026-06-10T12:00:00' }),
    ]
    const list = memorySalience(events, NOW)
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].score).toBeGreaterThanOrEqual(list[i].score)
    }
  })
})

describe('INCR-561 #95 重复日压缩合并', () => {
  it('空输入：全零、无聚集', () => {
    const c = repeatedDayCompression([])
    expect(c.totalEvents).toBe(0)
    expect(c.distinctDays).toBe(0)
    expect(c.compressionRatio).toBe(0)
    expect(c.clusterDays).toEqual([])
    expect(c.maxCluster).toBe(0)
  })

  it('同本地日的多个时间戳归为一天（不误判为两天）', () => {
    const events = [
      ev('a', '2026-10-01T08:00:00'),
      ev('b', '2026-10-01T20:00:00'), // 同日不同小时
      ev('c', '2026-10-02T12:00:00'),
      ev('d', '2026-10-03T12:00:00'),
    ]
    const c = repeatedDayCompression(events)
    expect(c.totalEvents).toBe(4)
    expect(c.distinctDays).toBe(3)
    expect(c.clusterDays).toEqual([{ dateKey: '2026-10-01', count: 2 }])
    expect(c.maxCluster).toBe(2)
    expect(c.compressionRatio).toBeCloseTo(3 / 4, 5)
  })

  it('聚集日按计数降序', () => {
    const events = [
      ev('a', '2026-10-01T12:00:00'),
      ev('b', '2026-10-01T13:00:00'),
      ev('c', '2026-10-01T14:00:00'), // 10-01 ×3
      ev('d', '2026-10-02T12:00:00'),
      ev('e', '2026-10-02T13:00:00'), // 10-02 ×2
    ]
    const c = repeatedDayCompression(events)
    expect(c.clusterDays.map((d) => d.count)).toEqual([3, 2])
    expect(c.maxCluster).toBe(3)
  })
})

describe('INCR-561 #102 叙事熵', () => {
  it('空输入：熵 0、maxBits 0、归一化 0', () => {
    const e = narrativeEntropy([])
    expect(e.entropyBits).toBe(0)
    expect(e.maxBits).toBe(0)
    expect(e.normalized).toBe(0)
    expect(e.distribution).toEqual([])
  })

  it('单桶分布熵为 0（完全集中）', () => {
    const events = [
      ev('a', '2026-10-01T12:00:00', { domain: 'work' }),
      ev('b', '2026-10-02T12:00:00', { domain: 'work' }),
    ]
    const e = narrativeEntropy(events)
    expect(e.entropyBits).toBe(0)
    expect(e.distribution.length).toBe(1)
  })

  it('两桶均分 → 熵 = 1 bit，归一化 = 1', () => {
    const events = [
      ev('a', '2026-10-01T12:00:00', { domain: 'work' }),
      ev('b', '2026-10-02T12:00:00', { domain: 'work' }),
      ev('c', '2026-10-03T12:00:00', { domain: 'health' }),
      ev('d', '2026-10-04T12:00:00', { domain: 'health' }),
    ]
    const e = narrativeEntropy(events)
    expect(e.entropyBits).toBeCloseTo(1, 5)
    expect(e.maxBits).toBeCloseTo(1, 5)
    expect(e.normalized).toBeCloseTo(1, 5)
    expect(e.distribution[0].key).toBe('work') // 计数为先
  })

  it('冥想/释怀归入固定桶（静心/释怀）', () => {
    const events = [
      ev('a', '2026-10-01T12:00:00', { domain: 'work' }),
      ev('m', '2026-10-02T12:00:00', { kind: 'meditation' }),
      ev('r', '2026-10-03T12:00:00', { kind: 'release' }),
    ]
    const e = narrativeEntropy(events)
    const keys = e.distribution.map((d) => d.key).sort()
    expect(keys).toEqual(['work', '释怀', '静心'])
  })
})
