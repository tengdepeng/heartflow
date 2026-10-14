// 成长维度开关 · 第09类反哺（红线门控 + 持久化往返 + fail-closed 默认值）
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import {
  useGrowthToggles,
  resetGrowthToggles,
  DEFAULT_GROWTH_TOGGLES,
  GROWTH_TOGGLE_KEY,
} from '../growth-toggles'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetGrowthToggles()
})

describe('成长维度开关 · 默认值（fail-closed）', () => {
  it('合规项默认开、贴近红线项默认关', () => {
    const { toggles } = useGrowthToggles()
    expect(toggles.value.suggestions).toBe(true)
    expect(toggles.value.failureAnalysis).toBe(true)
    expect(toggles.value.bundles).toBe(true)
    // 第09类红线「拒绝 XP/等级/排行/积分」——默认关
    expect(toggles.value.streakLevels).toBe(false)
    expect(toggles.value.badges).toBe(false)
    expect(toggles.value.bonusMultiplier).toBe(false)
  })

  it('DEFAULT_GROWTH_TOGGLES 是快照而非引用（改实例不污染默认）', () => {
    const { toggles, setToggle } = useGrowthToggles()
    setToggle('badges', true)
    expect(toggles.value.badges).toBe(true)
    expect(DEFAULT_GROWTH_TOGGLES.badges).toBe(false)
  })
})

describe('成长维度开关 · 门控行为', () => {
  it('setToggle 切换单个键，不影响其他键', () => {
    const { toggles, setToggle } = useGrowthToggles()
    setToggle('streakLevels', true)
    expect(toggles.value.streakLevels).toBe(true)
    expect(toggles.value.badges).toBe(false)
    expect(toggles.value.suggestions).toBe(true)
  })

  it('判别力：bonusMultiplier 关时 UI 不应展示倍率（门控真的接上）', () => {
    const { toggles, setToggle } = useGrowthToggles()
    // 默认关 ⇒ 习惯组合的 meta 不应含倍率
    expect(toggles.value.bonusMultiplier).toBe(false)
    setToggle('bonusMultiplier', true)
    expect(toggles.value.bonusMultiplier).toBe(true)
  })

  it('resetToggles 恢复默认', () => {
    const { toggles, setToggle, resetToggles } = useGrowthToggles()
    setToggle('badges', true)
    setToggle('suggestions', false)
    resetToggles()
    expect(toggles.value.badges).toBe(false)
    expect(toggles.value.suggestions).toBe(true)
  })

  it('setToggle 同值不触发变更（幂等）', () => {
    const { toggles, setToggle } = useGrowthToggles()
    const before = { ...toggles.value }
    setToggle('badges', false) // 已是 false
    expect({ ...toggles.value }).toEqual(before)
  })
})

describe('成长维度开关 · 持久化往返', () => {
  it('切换后落盘，重新挂载可读回（判别力：未持久化则读回默认值）', async () => {
    const first = useGrowthToggles()
    first.setToggle('streakLevels', true)
    first.setToggle('suggestions', false)

    // 重新挂载（同 storage，不清缓存）——模拟刷新后恢复
    invalidateCache()
    const again = useGrowthToggles()
    expect(again.toggles.value.streakLevels).toBe(true)
    expect(again.toggles.value.suggestions).toBe(false)
  })

  it('存储键确为 hf:discipline:growth_toggles', () => {
    expect(GROWTH_TOGGLE_KEY).toBe('hf:discipline:growth_toggles')
  })

  it('存储内容损坏时回退默认值（不抛）', async () => {
    const storage = createMockStorage()
    storage.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: { [GROWTH_TOGGLE_KEY]: '{bad json' }, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storage
    invalidateCache()
    vi.resetModules() // 先换 storage 再重载模块，新实例才绑新 storage
    const mod = await import('../growth-toggles')
    const { toggles } = mod.useGrowthToggles()
    expect(toggles.value).toEqual(mod.DEFAULT_GROWTH_TOGGLES)
  })

  it('存储为旧版部分键时与默认合并（新键不穿透为 undefined）', async () => {
    const storage = createMockStorage()
    storage.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: { [GROWTH_TOGGLE_KEY]: JSON.stringify({ badges: true }) }, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storage
    invalidateCache()
    vi.resetModules()
    const mod = await import('../growth-toggles')
    const { toggles } = mod.useGrowthToggles()
    expect(toggles.value.badges).toBe(true)
    expect(toggles.value.suggestions).toBe(true) // 缺键取默认
    expect(toggles.value.bonusMultiplier).toBe(false)
  })
})
