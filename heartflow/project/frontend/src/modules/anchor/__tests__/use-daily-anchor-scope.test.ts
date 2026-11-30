import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { useDailyAnchorScope } from '../use-daily-anchor-scope'
import type { useAnchor } from '../index'
import type { Anchor } from '../types'

type TAnchorApi = ReturnType<typeof useAnchor>

function makeAnchor(
  id: string,
  targetDate: string,
  overrides: Partial<Anchor> = {},
): Anchor {
  return {
    id,
    text: id,
    targetDate,
    done: false,
    createdAt: '2026-11-30T08:00:00.000Z',
    priority: 'can',
    driftCount: 0,
    stage: 'active',
    ...overrides,
  } as Anchor
}

function setup(scaleValue: 'day' | 'week' | 'month' | 'year', all: Anchor[]) {
  const scale = ref(scaleValue)
  const anchor = {
    anchors: ref(all),
    getAnchorsByScale: vi.fn(() => all.filter(a => a.stage === 'active' && a.targetDate.startsWith('2026-12'))),
  } as unknown as TAnchorApi
  const api = useDailyAnchorScope(anchor, scale)
  return { api, anchor, scale }
}

describe('useDailyAnchorScope', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 1, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  describe('scopedAnchors', () => {
    it('年尺度只保留本年 active 且有目标日期的锚点，并按日期升序/创建时间降序', () => {
      const ctx = setup('year', [
        makeAnchor('b', '2026-09-20'),
        makeAnchor('a', '2026-02-01'),
        makeAnchor('pool', '2026-05-01', { stage: 'pool' }),
        makeAnchor('nodate', '', {}),
        makeAnchor('old', '2025-12-31'),
        makeAnchor('c1', '2026-11-30', { createdAt: '2026-11-30T08:00:00.000Z' }),
        makeAnchor('c2', '2026-11-30', { createdAt: '2026-11-30T09:00:00.000Z' }),
      ])
      expect(ctx.api.scopedAnchors.value.map(a => a.id)).toEqual(['a', 'b', 'c2', 'c1'])
      expect(ctx.anchor.getAnchorsByScale).not.toHaveBeenCalled()
    })

    it('非年尺度委托 getAnchorsByScale', () => {
      const ctx = setup('week', [makeAnchor('x', '2026-12-01'), makeAnchor('y', '2026-11-01')])
      expect(ctx.api.scopedAnchors.value.map(a => a.id)).toEqual(['x'])
      expect(ctx.anchor.getAnchorsByScale).toHaveBeenCalledWith('week')
    })
  })

  describe('派生统计', () => {
    it('yearStats 按范围锚点算完成率，空集为 --', () => {
      const ctx = setup('day', [
        makeAnchor('a', '2026-12-01', { done: true }),
        makeAnchor('b', '2026-12-01'),
        makeAnchor('old', '2025-06-01'),
      ])
      // day 走 getAnchorsByScale mock，只返回 2026-12 两条
      expect(ctx.api.yearStats.value).toEqual({ total: 2, done: 1, rate: '50%' })
      // year 走完整 anchors 的本年过滤，2025 那条被剔除
      ctx.scale.value = 'year'
      expect(ctx.api.yearStats.value).toEqual({ total: 2, done: 1, rate: '50%' })
      expect(ctx.api.scopedAnchors.value.map(a => a.id)).toEqual(['a', 'b'])
    })

    it('pending / done / 分组 / 完成锚点派生自同一范围', () => {
      const ctx = setup('day', [
        makeAnchor('p2', '2026-12-02'),
        makeAnchor('d1', '2026-12-01', { done: true }),
        makeAnchor('p1', '2026-12-01'),
      ])
      expect(ctx.api.pending.value.map(a => a.id)).toEqual(['p2', 'p1'])
      expect(ctx.api.done.value.map(a => a.id)).toEqual(['d1'])
      expect(ctx.api.lightThreadDoneAnchors.value.map(a => a.id)).toEqual(['d1'])
      expect(ctx.api.groupedPending.value.map(g => g.date)).toEqual(['2026-12-02', '2026-12-01'])
      expect(ctx.api.groupedDone.value.map(g => g.date)).toEqual(['2026-12-01'])
    })

    it('空范围 rate 为 -- 且分组为空', () => {
      const ctx = setup('year', [])
      expect(ctx.api.yearStats.value).toEqual({ total: 0, done: 0, rate: '--' })
      expect(ctx.api.groupedPending.value).toEqual([])
    })
  })
})
