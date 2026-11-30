import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import type { Router, RouteLocationNormalized, NavigationGuardNext } from 'vue-router'
import { useAppRouteProgress } from '../useAppRouteProgress'

interface IRouteProgress {
  start: () => void
  finish: () => void
}

function setup() {
  let before: ((to: RouteLocationNormalized, from: RouteLocationNormalized, next: NavigationGuardNext) => unknown) | null = null
  let after: ((to: RouteLocationNormalized, from: RouteLocationNormalized) => void) | null = null
  const router = {
    beforeEach: vi.fn((fn: typeof before) => { before = fn }),
    afterEach: vi.fn((fn: typeof after) => { after = fn }),
  } as unknown as Router
  const progress: IRouteProgress = { start: vi.fn(), finish: vi.fn() }
  const progressRef = ref(progress as unknown)
  const api = useAppRouteProgress(router, progressRef)
  return {
    api,
    progress,
    go(path: string) {
      const to = { path } as RouteLocationNormalized
      const result = before?.(to, to, vi.fn())
      after?.(to, to)
      return result
    },
  }
}

describe('useAppRouteProgress · 骨架屏变体', () => {
  it('挂载时注册 beforeEach 与 afterEach 各一次', () => {
    const ctx = setup()
    expect(ctx.api.currentSkeletonVariant.value).toBe('default')
    expect(ctx.go('/garden')).toBe(true)
  })

  it('已映射路由切到对应变体并启动顶部进度条', () => {
    const ctx = setup()
    ctx.go('/sanctuary')
    expect(ctx.api.currentSkeletonVariant.value).toBe('stats')
    ctx.go('/constitution')
    expect(ctx.api.currentSkeletonVariant.value).toBe('detail')
    ctx.go('/')
    expect(ctx.api.currentSkeletonVariant.value).toBe('home')
    expect(ctx.progress.start).toHaveBeenCalledTimes(3)
  })

  it('未映射路由回退 default', () => {
    const ctx = setup()
    ctx.go('/unknown-route')
    expect(ctx.api.currentSkeletonVariant.value).toBe('default')
  })

  it('路由落地后收束顶部进度条', () => {
    const ctx = setup()
    ctx.go('/garden')
    expect(ctx.progress.finish).toHaveBeenCalledTimes(1)
  })
})
