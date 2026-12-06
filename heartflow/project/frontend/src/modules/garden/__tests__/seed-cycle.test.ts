// 种子库闭环：映射纯函数 + 沉默默认契约
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import {
  GARDEN_SEED_CYCLE_KEY,
  MOOD_TO_VARIETY,
  makeHarvestSeed,
  seedReadyAt,
  varietyToMood,
} from '../seed-cycle'

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

describe('种子 ↔ 花型映射', () => {
  it('五种心情各有确定花型且不重复', () => {
    const values = Object.values(MOOD_TO_VARIETY)
    expect(values).toHaveLength(5)
    expect(new Set(values).size).toBe(5)
  })

  it('反查映射一致，未映射品种回落 calm', () => {
    for (const mood of Object.keys(MOOD_TO_VARIETY) as (keyof typeof MOOD_TO_VARIETY)[]) {
      expect(varietyToMood(MOOD_TO_VARIETY[mood])).toBe(mood)
    }
    expect(varietyToMood('vine')).toBe('calm')
  })
})

describe('seedReadyAt · 末档判定', () => {
  it('只有 progress≥100 才成熟，NaN 不算', () => {
    expect(seedReadyAt(99)).toBe(false)
    expect(seedReadyAt(100)).toBe(true)
    expect(seedReadyAt(101)).toBe(true)
    expect(seedReadyAt(Number.NaN)).toBe(false)
  })
})

describe('makeHarvestSeed · 收获生成', () => {
  it('心情与标签由花型推导，不依赖外部数据', () => {
    const now = new Date('2026-03-01T08:00:00.000Z')
    const seed = makeHarvestSeed('lotus', '荷', now)
    expect(seed.mood).toBe('calm')
    expect(seed.content).toContain('荷')
    expect(seed.createdAt).toBe(now.toISOString())
    expect(seed.waterCount).toBe(0)
    expect(seed.id).toMatch(/^garden_seed_/)
  })
})

describe('useGardenSeedCycle · 沉默默认', () => {
  it('缺省关，开启后持久化', async () => {
    vi.resetModules()
    ;(globalThis as any).localStorage = createMockStorage()
    invalidateCache()
    const { storage } = await import('../../../engine/storage')
    const mod = await import('../seed-cycle')
    const ctrl = mod.useGardenSeedCycle()
    expect(ctrl.enabled.value).toBe(false)
    ctrl.setEnabled(true)
    expect(ctrl.enabled.value).toBe(true)
    expect(storage.getKV<boolean>(GARDEN_SEED_CYCLE_KEY, false)).toBe(true)
  })
})
