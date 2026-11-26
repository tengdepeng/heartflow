// ============================================================
// 方案 C · 空闲期落盘 定向单测
// 断言：默认走 idle（交互帧内零 setItem）、KV 可关、clear/flush 取消、
//       maxWait timeout 兜底（持续交互不丢数据）。
// ============================================================

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

type IdleCb = { handle: number; fn: () => void; opts?: { timeout: number } }

describe('storage idle flush (方案 C)', () => {
  let mockStore: Record<string, string> = {}
  let idleQueue: IdleCb[] = []
  let cancelled: number[] = []
  let nextHandle = 1
  let setItemSpy: ReturnType<typeof vi.fn>
  let originalWindow: unknown

  beforeEach(() => {
    mockStore = {}
    idleQueue = []
    cancelled = []
    nextHandle = 1
    originalWindow = (globalThis as any).window
    setItemSpy = vi.fn((k: string, v: string) => { mockStore[k] = v })
    ;(globalThis as any).localStorage = {
      getItem: vi.fn((k: string) => mockStore[k] ?? null),
      setItem: setItemSpy,
      removeItem: vi.fn((k: string) => { delete mockStore[k] }),
      clear: vi.fn(() => { mockStore = {} }),
    }
    ;(globalThis as any).window = {
      // platform.ts detectPWA 需要这两个字段，否则 isTauri() 抛错
      matchMedia: vi.fn(() => ({ matches: false })),
      navigator: { standalone: false },
      requestIdleCallback: vi.fn((fn: () => void, opts?: { timeout: number }) => {
        const handle = nextHandle++
        idleQueue.push({ handle, fn, opts })
        return handle
      }),
      cancelIdleCallback: vi.fn((h: number) => {
        cancelled.push(h)
        idleQueue = idleQueue.filter((x) => x.handle !== h)
      }),
    }
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    if (originalWindow === undefined) delete (globalThis as any).window
    else (globalThis as any).window = originalWindow
  })

  async function fresh() {
    // 后端是模块级单例（含 pending / idle 句柄）：换 mock 前必须重置模块
    vi.resetModules()
    const core = await import('../core')
    core.invalidateCache()
    return core
  }

  function schema(idleOff = false) {
    const kvStore: Record<string, unknown> = {}
    if (idleOff) kvStore['perf:idle-flush'] = false
    return { version: 10, kvStore, sessions: [], crystals: [], notes: [], config: { theme: 'dark' } } as any
  }

  function runIdle() {
    const cb = idleQueue.shift()
    expect(cb, 'idle callback 应已排入').toBeDefined()
    cb!.fn()
  }

  it('T1 默认开：防抖到期只排 idle，真正落盘发生在 idle 回调', async () => {
    vi.useFakeTimers()
    const core = await fresh()
    core.saveSchema(schema())
    expect(idleQueue.length).toBe(0)
    expect(setItemSpy).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(300)
    expect(idleQueue.length).toBe(1)
    expect(setItemSpy).not.toHaveBeenCalled() // 关键：交互帧内零 setItem

    runIdle()
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(mockStore['heartflow:storage']).version).toBe(10)
  })

  it('T2 KV=false：不排 idle，防抖到期直接同步落盘（回归原行为）', async () => {
    vi.useFakeTimers()
    const core = await fresh()
    core.saveSchema(schema(true))
    await core.flushStorage()
    setItemSpy.mockClear()

    const s2 = schema(true)
    s2.version = 11
    core.saveSchema(s2) // _schemaCache 仍带 false ⇒ 下一次 save 立即读到关闭态
    await vi.advanceTimersByTimeAsync(300)

    expect(idleQueue.length).toBe(0)
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(mockStore['heartflow:storage']).version).toBe(11)
  })

  it('T3 clear 取消挂起 idle，旧快照不复活', async () => {
    vi.useFakeTimers()
    const core = await fresh()
    core.saveSchema(schema())
    await vi.advanceTimersByTimeAsync(300)
    expect(idleQueue.length).toBe(1)

    core.clearAll()
    expect(cancelled.length).toBe(1)
    expect(idleQueue.length).toBe(0)
    expect(mockStore['heartflow:storage']).toBeUndefined()
  })

  it('T4 flush 取消 idle 并同步落盘（关闭前不丢数据）', async () => {
    vi.useFakeTimers()
    const core = await fresh()
    core.saveSchema(schema())
    await vi.advanceTimersByTimeAsync(300)
    expect(idleQueue.length).toBe(1)

    await core.flushStorage()
    expect(cancelled.length).toBe(1)
    expect(idleQueue.length).toBe(0)
    expect(setItemSpy).toHaveBeenCalledTimes(1)
  })

  it('T5 idle 调度带 maxWait timeout 兜底（≤2s）', async () => {
    vi.useFakeTimers()
    const core = await fresh()
    core.saveSchema(schema())
    await vi.advanceTimersByTimeAsync(300)
    expect(idleQueue.length).toBe(1)
    expect(idleQueue[0].opts?.timeout).toBeGreaterThan(0)
    expect(idleQueue[0].opts!.timeout).toBeLessThanOrEqual(2000)
  })
})
