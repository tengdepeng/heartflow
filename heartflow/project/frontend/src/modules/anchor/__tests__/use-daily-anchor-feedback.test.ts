import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useDailyAnchorFeedback } from '../use-daily-anchor-feedback'
import type { useAnchor } from '../index'
import type { useAnchorReview } from '../anchor-review'
import type { useCelebration } from '../celebration'
import type { Anchor } from '../types'

type TAnchorApi = ReturnType<typeof useAnchor>
type TReviewApi = ReturnType<typeof useAnchorReview>
type TCelebrationApi = ReturnType<typeof useCelebration>

function makeAnchor(id: string, targetDate: string): Anchor {
  return { id, text: id, targetDate, done: false, createdAt: '2026-11-30T08:00:00.000Z', priority: 'can', driftCount: 0 } as Anchor
}

function setup(all: Anchor[] = [makeAnchor('a1', '2026-12-01')]) {
  const markDone = vi.fn()
  const triggerCelebration = vi.fn()
  const generateReview = vi.fn(() => ({ totalAnchors: 7 }))
  const anchor = {
    anchors: ref(all),
    allAnchors: ref(all),
    markDone,
  } as unknown as TAnchorApi
  const celebration = { triggerCelebration } as unknown as TCelebrationApi
  const anchorReview = { generateReview } as unknown as TReviewApi
  const api = useDailyAnchorFeedback(anchor, celebration, anchorReview)
  return { api, markDone, triggerCelebration, generateReview, all }
}

describe('useDailyAnchorFeedback', () => {
  describe('onMarkDone', () => {
    it('先找锚点再 markDone，并对找到的锚点触发庆祝', () => {
      const ctx = setup()
      ctx.api.onMarkDone('a1')
      expect(ctx.markDone).toHaveBeenCalledWith('a1')
      expect(ctx.triggerCelebration).toHaveBeenCalledWith(ctx.all[0], ctx.all)
    })

    it('找不到锚点仍 markDone 但不触发庆祝', () => {
      const ctx = setup()
      ctx.api.onMarkDone('missing')
      expect(ctx.markDone).toHaveBeenCalledWith('missing')
      expect(ctx.triggerCelebration).not.toHaveBeenCalled()
    })
  })

  describe('anchorDatesWithItems', () => {
    it('去重目标日期并过滤空值', () => {
      const ctx = setup([
        makeAnchor('a', '2026-12-01'),
        makeAnchor('b', '2026-12-01'),
        makeAnchor('c', '2026-11-30'),
        makeAnchor('d', ''),
      ])
      expect(ctx.api.anchorDatesWithItems.value).toEqual(['2026-12-01', '2026-11-30'])
    })
  })

  describe('回顾面板', () => {
    it('showReview 与 reviewPeriod 为可写响应式 ref', () => {
      const ctx = setup()
      expect(ctx.api.showReview.value).toBe(false)
      ctx.api.showReview.value = true
      expect(ctx.api.showReview.value).toBe(true)
      expect(ctx.api.reviewPeriod.value).toBe('weekly')
      ctx.api.reviewPeriod.value = 'monthly'
      expect(ctx.api.reviewPeriod.value).toBe('monthly')
    })

    it('reviewData 随周期委托 generateReview，reviewPeriods 来自 META', () => {
      const ctx = setup()
      expect(ctx.api.reviewData.value).toEqual({ totalAnchors: 7 })
      expect(ctx.generateReview).toHaveBeenCalledWith(ctx.all, 'weekly')
      ctx.api.reviewPeriod.value = 'monthly'
      void ctx.api.reviewData.value
      expect(ctx.generateReview).toHaveBeenLastCalledWith(ctx.all, 'monthly')
      expect(ctx.api.reviewPeriods.map(p => p.key)).toContain('weekly')
    })
  })
})
