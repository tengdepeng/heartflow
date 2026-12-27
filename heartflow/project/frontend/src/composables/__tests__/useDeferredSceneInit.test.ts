import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { useDeferredSceneInit } from '../useDeferredSceneInit'

function mountComposable(
  init: () => void | Promise<void>,
  options?: Parameters<typeof useDeferredSceneInit>[1],
) {
  let api!: ReturnType<typeof useDeferredSceneInit>
  const Wrapper = defineComponent({
    setup() {
      api = useDeferredSceneInit(init, options)
      return () => null
    },
  })
  const wrapper = mount(Wrapper)
  return { wrapper, api }
}

describe('useDeferredSceneInit · 重量级场景延迟初始化', () => {
  beforeEach(() => {
    // 测试环境 MODE==='test' ⇒ composable 走 microtask 降级路径
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('初始 sceneReady=false，schedule 后 init 执行且 sceneReady=true', async () => {
    const init = vi.fn()
    const { api } = mountComposable(init)
    expect(api.sceneReady.value).toBe(false)
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledOnce()
    expect(api.sceneReady.value).toBe(true)
  })

  it('async init 完成后才置 sceneReady=true', async () => {
    let resolveInit!: () => void
    const init = vi.fn(() => new Promise<void>((r) => { resolveInit = r }))
    const { api } = mountComposable(init)
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledOnce()
    // Promise 尚未 resolve ⇒ 仍未就绪
    expect(api.sceneReady.value).toBe(false)
    resolveInit()
    await flushPromises()
    expect(api.sceneReady.value).toBe(true)
  })

  it('init 抛错不会外泄，sceneReady 仍置 true（骨架不永久卡住）', async () => {
    const init = vi.fn(() => { throw new Error('boom') })
    const { api } = mountComposable(init)
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledOnce()
    expect(api.sceneReady.value).toBe(true)
  })

  it('重复 schedule：running 期间不重复执行 init', async () => {
    let resolveInit!: () => void
    const init = vi.fn(() => new Promise<void>((r) => { resolveInit = r }))
    const { api } = mountComposable(init)
    api.schedule()
    api.schedule()
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledOnce()
    resolveInit()
    await flushPromises()
    // 完成后可再次调度（用于重新挂载）
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledTimes(2)
  })

  it('重新 schedule 会先重置 sceneReady=false，再在 init 后置 true', async () => {
    const init = vi.fn()
    const { api } = mountComposable(init)
    api.schedule()
    await flushPromises()
    expect(api.sceneReady.value).toBe(true)
    api.schedule()
    // 调度瞬间即重置为 false（骨架重新出现）
    expect(api.sceneReady.value).toBe(false)
    await flushPromises()
    expect(api.sceneReady.value).toBe(true)
  })

  it('卸载后调度不执行 init（避免向已销毁 canvas 初始化）', async () => {
    const init = vi.fn()
    const { wrapper, api } = mountComposable(init)
    wrapper.unmount()
    api.schedule()
    await flushPromises()
    expect(init).not.toHaveBeenCalled()
  })
})

describe('useDeferredSceneInit · minSkeletonMs 骨架最短展示（超级自定义，默认 0）', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('默认不传 minSkeletonMs：init 完成即就绪（零行为变化）', async () => {
    const init = vi.fn()
    const { api } = mountComposable(init)
    api.schedule()
    await flushPromises()
    expect(init).toHaveBeenCalledOnce()
    expect(api.sceneReady.value).toBe(true)
  })

  it('minSkeletonMs>0：init 完成后仍保持骨架，直到补足最短展示时长才就绪', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const init = vi.fn()
    const { api } = mountComposable(init, { minSkeletonMs: 700 })
    api.schedule()
    await flushPromises() // microtask 让 init 执行完（fake timer 下 flushPromises 仍可 resolve）
    expect(init).toHaveBeenCalledOnce()
    // init 已完成但骨架尚未展示满 700ms ⇒ 仍不就绪
    expect(api.sceneReady.value).toBe(false)
    vi.advanceTimersByTime(699)
    expect(api.sceneReady.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(api.sceneReady.value).toBe(true)
  })

  it('minSkeletonMs 传 getter：按动态读取的时长补足', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const init = vi.fn()
    const getter = vi.fn(() => 500)
    const { api } = mountComposable(init, { minSkeletonMs: getter })
    api.schedule()
    await flushPromises()
    expect(getter).toHaveBeenCalled()
    expect(api.sceneReady.value).toBe(false)
    vi.advanceTimersByTime(500)
    expect(api.sceneReady.value).toBe(true)
  })

  it('重新 schedule 会清掉旧 hold 定时器：不会被上一轮定时器提前置就绪', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const init = vi.fn()
    const { api } = mountComposable(init, { minSkeletonMs: 700 })
    api.schedule()
    await flushPromises()
    expect(api.sceneReady.value).toBe(false)
    // 走到 500ms 时重新调度：startedAt 重置，旧定时器应被清除
    vi.advanceTimersByTime(500)
    api.schedule()
    expect(api.sceneReady.value).toBe(false)
    await flushPromises()
    // 再走 300ms（累计 800ms，但新一轮才 300ms）——旧定时器若未清会在此误触发
    vi.advanceTimersByTime(300)
    expect(api.sceneReady.value).toBe(false)
    // 新一轮满 700ms 才就绪
    vi.advanceTimersByTime(400)
    expect(api.sceneReady.value).toBe(true)
  })

  it('卸载时清掉 hold 定时器：不会向已销毁组件置就绪', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const init = vi.fn()
    const { wrapper, api } = mountComposable(init, { minSkeletonMs: 700 })
    api.schedule()
    await flushPromises()
    wrapper.unmount()
    vi.advanceTimersByTime(1000)
    expect(api.sceneReady.value).toBe(false)
  })
})
