// 骨架完整展示 · 超级自定义开关（默认关 · 零行为变化）
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { kv } = vi.hoisted(() => ({ kv: new Map<string, unknown>() }))
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => { kv.set(k, v) },
  },
}))

import {
  setSceneSkeletonHold,
  useSceneSkeletonHold,
  sceneSkeletonHoldMs,
} from '../scene-skeleton-hold'

function setSpeed(v: string) {
  document.documentElement.style.setProperty('--hf-animate-speed', v)
}

describe('scene-skeleton-hold · 骨架完整展示开关', () => {
  beforeEach(() => {
    kv.clear()
    document.documentElement.style.cssText = ''
    setSceneSkeletonHold(false)
  })

  it('默认关闭：holdMs=0（零行为变化）', () => {
    expect(useSceneSkeletonHold().sceneSkeletonHold.value).toBe(false)
    expect(sceneSkeletonHoldMs()).toBe(0)
  })

  it('开启：写 KV + holdMs=一个 spinner 周期（基准 700ms）', () => {
    setSpeed('1')
    setSceneSkeletonHold(true)
    expect(useSceneSkeletonHold().sceneSkeletonHold.value).toBe(true)
    expect(kv.get('ui:scene-skeleton-hold')).toBe(true)
    expect(sceneSkeletonHoldMs()).toBe(700)
  })

  it('holdMs 随动效速度缩放：calm 0.8→875ms，brisk 1.25→560ms', () => {
    setSceneSkeletonHold(true)
    setSpeed('0.8')
    expect(sceneSkeletonHoldMs()).toBe(875)
    setSpeed('1.25')
    expect(sceneSkeletonHoldMs()).toBe(560)
  })

  it('动效速度读到无效值（空 / 0 / 负数）时回退 700ms', () => {
    setSceneSkeletonHold(true)
    setSpeed('')
    expect(sceneSkeletonHoldMs()).toBe(700)
    setSpeed('0')
    expect(sceneSkeletonHoldMs()).toBe(700)
    setSpeed('-2')
    expect(sceneSkeletonHoldMs()).toBe(700)
    setSpeed('garbage')
    expect(sceneSkeletonHoldMs()).toBe(700)
  })

  it('关闭后 holdMs 立即回 0（关闭零残留）', () => {
    setSpeed('1')
    setSceneSkeletonHold(true)
    expect(sceneSkeletonHoldMs()).toBe(700)
    setSceneSkeletonHold(false)
    expect(sceneSkeletonHoldMs()).toBe(0)
    expect(kv.get('ui:scene-skeleton-hold')).toBe(false)
  })
})
