import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { classifyTier, detectDeviceTier, resetGpuProbeCache } from '../device-tier'

/**
 * setup.ts 已把 HTMLCanvasElement.prototype.getContext 替换为 vi.fn（happy-dom 不实现
 * WebGL/2D）。该 mock 是**模块级单例**，调用记录跨用例累积 ⇒ 每次统计前必须 mockClear()，
 * 否则读到的是历史累计值（会导致「记忆化」用例假失败）。
 */
function getContextMock() {
  return HTMLCanvasElement.prototype.getContext as unknown as ReturnType<typeof vi.fn>
}

/** 统计本次统计窗口内创建的 WebGL 上下文数量 */
function countWebglContexts(): number {
  const calls = getContextMock().mock.calls as unknown[][]
  return calls.filter((c) => c[0] === 'webgl' || c[0] === 'experimental-webgl').length
}

/** happy-dom 的 navigator 上没有 deviceMemory ⇒ 用 defineProperty 注入（可配置，便于还原） */
function setDeviceMetrics(cores: number, mem: number): void {
  Object.defineProperty(navigator, 'hardwareConcurrency', { value: cores, configurable: true })
  Object.defineProperty(navigator, 'deviceMemory', { value: mem, configurable: true })
}

describe('classifyTier', () => {
  it('high: 8 核 + 8G', () => {
    expect(classifyTier({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe('high')
  })
  it('high: 强核 + 大内存 + 独显', () => {
    expect(classifyTier({ hardwareConcurrency: 16, deviceMemory: 32, webglRenderer: 'Apple M2 Pro' })).toBe('high')
  })
  it('mid: 4 核 + 4G', () => {
    expect(classifyTier({ hardwareConcurrency: 4, deviceMemory: 4 })).toBe('mid')
  })
  it('low: 2 核 + 2G', () => {
    expect(classifyTier({ hardwareConcurrency: 2, deviceMemory: 2 })).toBe('low')
  })
  it('缺省值(4核4G) → mid', () => {
    expect(classifyTier({})).toBe('mid')
  })
  it('软件渲染降级: 8核8G 但 SwiftShader → mid', () => {
    expect(classifyTier({ hardwareConcurrency: 8, deviceMemory: 8, webglRenderer: 'Google SwiftShader' })).toBe('mid')
  })
})

describe('detectDeviceTier', () => {
  const origCores = navigator.hardwareConcurrency
  const origMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory

  beforeEach(() => {
    resetGpuProbeCache()
    getContextMock().mockClear()
  })

  afterEach(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: origCores, configurable: true })
    Object.defineProperty(navigator, 'deviceMemory', { value: origMem, configurable: true })
  })

  it('jsdom 环境下返回合法档（缺省指标 → mid）', () => {
    const t = detectDeviceTier()
    expect(['low', 'mid', 'high']).toContain(t)
  })

  // ── 性能回归防护（2026-11-25 移动端真机实测）──────────────────
  // GPU 渲染器探测必须创建 WebGL 上下文，软件渲染环境下单次实测 1092.5ms，
  // 且落在首屏长任务里（start=131ms dur=2069ms）⇒ 「一打开就卡」的主要来源。
  // 两条优化均为**可证明的等价变换**（输出档位不变），故以下用例同时钉住
  // 「行为不变」与「不再重复付探测代价」。

  it('GPU 探测结果被记忆化：多次调用只创建一次 WebGL 上下文', () => {
    setDeviceMetrics(8, 8)
    detectDeviceTier()
    detectDeviceTier()
    detectDeviceTier()
    expect(countWebglContexts()).toBe(1)
  })

  it('基础档已为 low 时跳过 GPU 探测（结论不可能被探测改变 ⇒ 等价短路）', () => {
    // 2 核 2G ⇒ 基础分 0 ⇒ 即使软件渲染再扣 2 分仍是 low ⇒ 无需探测
    setDeviceMetrics(2, 2)
    const t = detectDeviceTier()
    expect(t).toBe('low')
    expect(countWebglContexts()).toBe(0)
  })

  it('基础档为 mid/high 时仍会探测 GPU（保留软件渲染降档保护）', () => {
    setDeviceMetrics(8, 8)
    const t = detectDeviceTier()
    expect(['mid', 'high']).toContain(t)
    expect(countWebglContexts()).toBe(1)
  })

  it('基础档 mid + 软件渲染 ⇒ 降档为 low（探测语义未因优化而丢失）', () => {
    // 4 核 4G ⇒ 基础分 2 ⇒ 'mid'；若探测到 SwiftShader（软件渲染）则 -2 ⇒ 'low'
    setDeviceMetrics(4, 4)
    const orig = getContextMock().getMockImplementation() as
      | ((type: string) => unknown)
      | undefined
    getContextMock().mockImplementation(((type: string) => {
      if (type === 'webgl' || type === 'experimental-webgl') {
        return {
          getExtension: (n: string) => (n === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null),
          getParameter: () => 'Google SwiftShader',
        } as unknown as WebGLRenderingContext
      }
      return orig?.(type)
    }) as never)
    expect(detectDeviceTier()).toBe('low')
    getContextMock().mockImplementation(orig as never)
  })
})
