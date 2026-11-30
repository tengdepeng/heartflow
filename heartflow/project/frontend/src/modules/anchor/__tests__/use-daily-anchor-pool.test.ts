import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useDailyAnchorPool } from '../use-daily-anchor-pool'
import type { useAnchor } from '../index'
import type { Anchor } from '../types'

type TAnchorApi = ReturnType<typeof useAnchor>

function makeAnchor(id: string): Anchor {
  return { id, text: id, targetDate: '2026-12-01', done: false, createdAt: '2026-11-30T08:00:00.000Z', priority: 'can', driftCount: 0, stage: 'pool' } as Anchor
}

function setup(pool: Anchor[] = [makeAnchor('p1')]) {
  const addToPool = vi.fn()
  const placeFromPool = vi.fn()
  const placeAllFromPool = vi.fn()
  const anchor = {
    poolAnchors: ref(pool),
    addToPool,
    placeFromPool,
    placeAllFromPool,
  } as unknown as TAnchorApi
  const api = useDailyAnchorPool(anchor)
  return { api, anchor, addToPool, placeFromPool, placeAllFromPool }
}

describe('useDailyAnchorPool', () => {
  describe('captureToPool', () => {
    it('有内容时入池并清空输入', () => {
      const ctx = setup()
      ctx.api.newText.value = '  新念头  '
      ctx.api.captureToPool()
      expect(ctx.addToPool).toHaveBeenCalledWith('  新念头  ')
      expect(ctx.api.newText.value).toBe('')
    })

    it('空白输入不入池也不清空', () => {
      const ctx = setup()
      ctx.api.newText.value = '   '
      ctx.api.captureToPool()
      expect(ctx.addToPool).not.toHaveBeenCalled()
      expect(ctx.api.newText.value).toBe('   ')
    })
  })

  it('anchorAll / placePoolItem 委托对应 API', () => {
    const ctx = setup()
    ctx.api.anchorAll('must')
    expect(ctx.placeAllFromPool).toHaveBeenCalledWith('must')
    ctx.api.placePoolItem('p1', 'can')
    expect(ctx.placeFromPool).toHaveBeenCalledWith('p1', 'can')
  })

  it('priorityLabel 返回中文标签', () => {
    const ctx = setup()
    expect(ctx.api.priorityLabel('must')).toBe('必锚')
    expect(ctx.api.priorityLabel('can')).toBe('可锚')
    expect(ctx.api.priorityLabel('float')).toBe('浮锚')
  })

  it('poolItems 与 quickPresets 为常量派生', () => {
    const ctx = setup()
    expect(ctx.api.poolItems.value.map(a => a.id)).toEqual(['p1'])
    expect(ctx.api.quickPresets.length).toBeGreaterThan(0)
    expect(ctx.api.quickPresets.every(p => typeof p === 'string')).toBe(true)
  })
})
