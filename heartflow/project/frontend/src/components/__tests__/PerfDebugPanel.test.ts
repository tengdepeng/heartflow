// 性能调试面板组件测试（TDD 红灯先行）
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import PerfDebugPanel from '../PerfDebugPanel.vue'

const H = vi.hoisted(() => ({
  setEnabled: vi.fn(),
  startIfEnabled: vi.fn(),
  stop: vi.fn(),
  enabled: false,
  fps: 60,
  memoryMB: 128 as number | null,
  mediaSummary: vi.fn(async () => '3.2 MB'),
}))

vi.mock('../../modules/perf/use-perf-debug', async () => {
  const { ref } = await import('vue')
  return {
    usePerfDebug: () => ({
      enabled: ref(H.enabled), setEnabled: H.setEnabled,
      fps: ref(H.fps), memoryMB: ref(H.memoryMB),
      mediaSummary: H.mediaSummary,
      startIfEnabled: H.startIfEnabled, stop: H.stop, dispose: vi.fn(),
    }),
  }
})

vi.mock('../../modules/customization/useAppearance', () => ({
  useAppearance: () => ({
    tileLiteMode: { value: 'off' }, setTileLiteMode: vi.fn(),
    tileLiteBgAlpha: { value: 85 }, setTileLiteBgAlpha: vi.fn(),
  }),
}))
vi.mock('../../modules/perf/prefetch-switch', () => ({
  useRoutePrefetch: () => ({ enabled: { value: true }, setEnabled: vi.fn() }),
}))

describe('PerfDebugPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    H.enabled = false
    H.fps = 60
  })

  it('默认关闭：不渲染指标、不启动采样', async () => {
    const w = mount(PerfDebugPanel)
    await flushPromises()
    expect(w.find('[data-test="perf-debug-metrics"]').exists()).toBe(false)
    expect(H.startIfEnabled).not.toHaveBeenCalled()
  })

  it('开启后显示 FPS / 内存 / 媒体占用并启动采样', async () => {
    H.enabled = true
    const w = mount(PerfDebugPanel)
    await w.find('.sub-group__head').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="perf-debug-metrics"]').exists()).toBe(true)
    expect(w.text()).toContain('60')
    expect(w.text()).toContain('128')
    expect(w.text()).toContain('3.2 MB')
    expect(H.startIfEnabled).toHaveBeenCalled()
  })

  it('开关点击调用 setEnabled', async () => {
    const w = mount(PerfDebugPanel)
    await w.find('.sub-group__head').trigger('click')
    await w.find('[data-test="perf-debug-toggle"]').trigger('click')
    expect(H.setEnabled).toHaveBeenCalledWith(true)
  })

  it('卸载时停止采样', async () => {
    const w = mount(PerfDebugPanel)
    w.unmount()
    expect(H.stop).toHaveBeenCalled()
  })
})
