// 性能调试 composable 单测（TDD 红灯先行）
// 契约：默认关闭零采样 / FPS EMA / 画质档可读 / 存储用量汇总 / 开关持久化
import { beforeEach, describe, expect, it, vi } from 'vitest'

const H = vi.hoisted(() => {
  const store: Record<string, any> = {}
  return {
    store,
    getKV: vi.fn((k: string, d: any) => store[k] ?? d),
    setKV: vi.fn((k: string, v: any) => { store[k] = v }),
    list: vi.fn(async () => [{ id: 'm1', size: 2048, mimeType: 'image/png', name: 'a.png' }]),
  }
})

vi.mock('@/engine/storage', () => ({ storage: { getKV: (k: string, d: any) => H.getKV(k, d), setKV: (k: string, v: any) => H.setKV(k, v) } }))
vi.mock('../../settings/media-blob-store', () => ({ listMediaBlobs: () => H.list(), formatBytes: (n: number) => `${n}B` }))

describe('usePerfDebug', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(H.store).forEach(k => delete H.store[k])
  })

  it('默认关闭，不启动 rAF 采样（零行为变化）', async () => {
    vi.resetModules()
    const { usePerfDebug } = await import('../use-perf-debug')
    const api = usePerfDebug()
    expect(api.enabled.value).toBe(false)
    api.stop()
  })

  it('开启后 Fps 采样器按帧时间更新 EMA', async () => {
    vi.resetModules()
    const { FpsSampler } = await import('../use-perf-debug')
    const s = new FpsSampler()
    for (let i = 1; i <= 20; i++) s.sample(i * 16.67)
    expect(s.fps.value).toBeGreaterThan(50)
    expect(s.fps.value).toBeLessThan(70)
  })

  it('极端帧时间被忽略（防止切后台后 EMA 被假低帧拉垮）', async () => {
    vi.resetModules()
    const { FpsSampler } = await import('../use-perf-debug')
    const s = new FpsSampler()
    for (let i = 1; i <= 10; i++) s.sample(i * 16.67)
    const before = s.fps.value
    s.sample(10 * 16.67 + 5000)
    expect(s.fps.value).toBe(before)
  })

  it('存储用量汇总：媒体 blob 字节数', async () => {
    vi.resetModules()
    const { usePerfDebug } = await import('../use-perf-debug')
    const api = usePerfDebug()
    const size = await api.mediaBytes()
    expect(size).toBe(2048)
  })

  it('开关开启/关闭持久化到 KV', async () => {
    vi.resetModules()
    const { usePerfDebug } = await import('../use-perf-debug')
    const api = usePerfDebug()
    api.setEnabled(true)
    expect(api.enabled.value).toBe(true)
    expect(H.setKV).toHaveBeenCalledWith('ui:perf-debug-enabled', true)
    api.setEnabled(false)
    expect(api.enabled.value).toBe(false)
  })
})
