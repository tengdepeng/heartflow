import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, nextTick, type Ref } from 'vue'
import { useAppBreathSim } from '../useAppBreathSim'

interface IBreathEngine {
  br: { phase: { value: { styleVars: Record<string, string> } } }
}

const raf = vi.hoisted(() => ({
  queue: new Map<number, FrameRequestCallback>(),
  seq: 0,
}))

function flushFrame(now: number) {
  const pending = Array.from(raf.queue.entries())
  raf.queue.clear()
  for (const [, cb] of pending) cb(now)
}

beforeEach(() => {
  raf.queue.clear()
  raf.seq = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = ++raf.seq
    raf.queue.set(id, cb)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    raf.queue.delete(id)
  })
})

afterEach(() => vi.unstubAllGlobals())

function setup(cycle?: string) {
  const engine: IBreathEngine | null = cycle
    ? { br: { phase: { value: { styleVars: { '--br-cycle-ms': cycle } } } } }
    : null
  const breathingRef = ref(engine) as Ref<unknown>
  const active = ref(false)
  const api = useAppBreathSim(breathingRef, active)
  return { api, active, breathingRef }
}

describe('useAppBreathSim · 安全岛激活驱动 RAF', () => {
  it('初始进度为 0，激活后才启动一帧', async () => {
    const { api, active } = setup('4000ms')
    expect(api.sanctuaryBreathProgress.value).toBe(0)
    expect(raf.queue.size).toBe(0)
    active.value = true
    await nextTick()
    expect(raf.queue.size).toBe(1)
  })

  it('按引擎 --br-cycle-ms 计算 0→1→0 余弦呼吸', async () => {
    const { api, active } = setup('4000ms')
    active.value = true
    await nextTick()
    flushFrame(1000)
    expect(api.sanctuaryBreathProgress.value).toBe(0)
    flushFrame(3000)
    expect(api.sanctuaryBreathProgress.value).toBe(1)
    flushFrame(5000)
    expect(api.sanctuaryBreathProgress.value).toBeCloseTo(0, 10)
  })

  it('无引擎或周期非法时回退 8000ms', async () => {
    const { api, active } = setup()
    active.value = true
    await nextTick()
    flushFrame(1000)
    expect(api.sanctuaryBreathProgress.value).toBe(0)
    flushFrame(3000)
    expect(api.sanctuaryBreathProgress.value).toBeCloseTo(0.5, 10)
    flushFrame(5000)
    expect(api.sanctuaryBreathProgress.value).toBe(1)
  })

  it('退出安全岛取消 RAF 并清零进度，重新激活可再启动', async () => {
    const { api, active } = setup('4000ms')
    active.value = true
    await nextTick()
    flushFrame(1000)
    flushFrame(3000)
    expect(api.sanctuaryBreathProgress.value).toBe(1)
    active.value = false
    await nextTick()
    expect(raf.queue.size).toBe(0)
    expect(api.sanctuaryBreathProgress.value).toBe(0)
    active.value = true
    await nextTick()
    expect(raf.queue.size).toBe(1)
  })

  it('卸载清理只撤销 RAF，不清零进度', async () => {
    const { api, active } = setup('4000ms')
    active.value = true
    await nextTick()
    flushFrame(1000)
    flushFrame(3000)
    expect(api.sanctuaryBreathProgress.value).toBe(1)
    api.disposeBreathSim()
    expect(raf.queue.size).toBe(0)
    expect(api.sanctuaryBreathProgress.value).toBe(1)
  })

  it('重复激活不会叠加多个 RAF 循环', async () => {
    const { active } = setup('4000ms')
    active.value = true
    await nextTick()
    flushFrame(1000)
    active.value = true
    await nextTick()
    expect(raf.queue.size).toBe(1)
  })
})
