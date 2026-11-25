import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useAdaptiveQuality } from '../useAdaptiveQuality'
import { storage } from '@/engine/storage'
import { resetGpuProbeCache } from '../device-tier'

/**
 * setup.ts 已把 HTMLCanvasElement.prototype.getContext 替换为 vi.fn（happy-dom 不实现
 * WebGL）。该 mock 是模块级单例，调用记录跨用例累积 ⇒ 统计前必须 mockClear()。
 */
function getContextMock() {
  return HTMLCanvasElement.prototype.getContext as unknown as ReturnType<typeof vi.fn>
}

/** 统计本次统计窗口内创建的 WebGL 上下文数量 */
function countWebglContexts(): number {
  const calls = getContextMock().mock.calls as unknown[][]
  return calls.filter((c) => c[0] === 'webgl' || c[0] === 'experimental-webgl').length
}

/**
 * 切到手机窄屏视口。
 *
 * 用**真实** useBreakpoint（模块级单例 + resize 监听）而非 mock：mock 掉断点模块会
 * 绕开真实断点判定逻辑，且非响应式状态无法驱动 Vue computed 重算（曾导致手机分支
 * 根本没进入、断言假通过/假失败）。
 * happy-dom 的 window.innerWidth 可写且 resize 事件可派发 ⇒ 与真实浏览器一致。
 */
function setPhoneViewport(): void {
  window.innerWidth = 390
  window.dispatchEvent(new Event('resize'))
}

/** 还原为桌面视口 */
function setDesktopViewport(): void {
  window.innerWidth = 1440
  window.dispatchEvent(new Event('resize'))
}

describe('useAdaptiveQuality', () => {
  const origInnerWidth = window.innerWidth

  beforeEach(() => {
    // 先建立 resize 监听（useBreakpoint 首次调用时挂载），再改视口
    useAdaptiveQuality()
    setDesktopViewport()
    storage.setKV('hf:adaptive-tier', null)
    resetGpuProbeCache()
    getContextMock().mockClear()
  })

  afterEach(() => {
    window.innerWidth = origInnerWidth
    window.dispatchEvent(new Event('resize'))
  })

  it('默认跟随自动探测档', () => {
    const q = useAdaptiveQuality()
    expect(q.override.value).toBeNull()
    expect(q.effectiveTier.value).toBe(q.detectedTier)
    expect(q.profile.value.dprCap).toBeGreaterThan(0)
  })

  it('覆盖为 low → 生效 low 档且持久化', () => {
    const q = useAdaptiveQuality()
    q.setOverride('low')
    expect(q.effectiveTier.value).toBe('low')
    expect(q.profile.value.dprCap).toBe(1)
    expect(q.profile.value.particleScale).toBe(0.4)
    expect(q.profile.value.animationEnabled).toBe(false)
    expect(storage.getKV<unknown>('hf:adaptive-tier', null)).toBe('low')
  })

  it('覆盖为 high → 最高 DPR', () => {
    const q = useAdaptiveQuality()
    q.setOverride('high')
    expect(q.profile.value.dprCap).toBe(2)
    expect(q.profile.value.particleScale).toBe(1)
  })

  it('覆盖置空 → 回到自动档', () => {
    const q = useAdaptiveQuality()
    q.setOverride('low')
    q.setOverride(null)
    expect(q.effectiveTier.value).toBe(q.detectedTier)
    expect(storage.getKV<unknown>('hf:adaptive-tier', null)).toBeNull()
  })

  // ── 性能回归防护（2026-11-25 移动端真机实测）────────────────────
  // 移动端真机实测：创建 WebGL 上下文单次 1092.5ms，且落在首屏长任务里
  // （start=131ms dur=2069ms）⇒ 「一打开就卡」的主要来源。
  // 而手机窄屏下 effectiveTier 恒为 'low'，探测值被完全丢弃 ⇒ 必须零探测。

  it('手机窄屏 + 无覆盖 → 恒 low 档且完全不创建 WebGL 上下文', () => {
    setPhoneViewport()
    getContextMock().mockClear()
    const q = useAdaptiveQuality()
    expect(q.effectiveTier.value).toBe('low')
    expect(q.profile.value.dprCap).toBe(1)
    expect(q.profile.value.animationEnabled).toBe(false)
    // ★ 关键断言：手机端不得付出任何 WebGL 上下文创建代价
    expect(countWebglContexts()).toBe(0)
  })

  it('手机窄屏 + 用户显式覆盖 high → 覆盖优先（宪法第2条）且仍不探测', () => {
    setPhoneViewport()
    getContextMock().mockClear()
    const q = useAdaptiveQuality()
    q.setOverride('high')
    expect(q.effectiveTier.value).toBe('high')
    expect(q.profile.value.dprCap).toBe(2)
    expect(countWebglContexts()).toBe(0)
  })

  it('桌面端仍会探测 GPU（保留软件渲染降档保护，不能被优化误伤）', () => {
    setDesktopViewport()
    getContextMock().mockClear()
    const q = useAdaptiveQuality()
    expect(['mid', 'high']).toContain(q.effectiveTier.value)
    expect(countWebglContexts()).toBeGreaterThanOrEqual(1)
  })
})
