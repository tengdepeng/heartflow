// ============================================================
// useViewEntrance 视图入场动画 · 测试
// ============================================================

import { describe, expect, it, afterEach, vi } from 'vitest'
import { getEnterDelay } from '../useViewEntrance'

describe('getEnterDelay', () => {
  function makeEl(dataEnter: string) {
    const el = document.createElement('div')
    el.setAttribute('data-enter', dataEnter)
    return el
  }

  it('data-enter="0" 返回 0', () => {
    expect(getEnterDelay(makeEl('0'), 80)).toBe(0)
  })

  it('data-enter="1" 返回 staggerMs', () => {
    expect(getEnterDelay(makeEl('1'), 80)).toBe(80)
  })

  it('data-enter="3" 返回 3 * staggerMs', () => {
    expect(getEnterDelay(makeEl('3'), 100)).toBe(300)
  })

  it('无 data-enter 属性时返回 0', () => {
    const el = document.createElement('div')
    expect(getEnterDelay(el, 80)).toBe(0)
  })

  it('data-enter 为非数字时返回 NaN * staggerMs', () => {
    const el = makeEl('abc')
    expect(getEnterDelay(el, 80)).toBeNaN()
  })

  it('staggerMs=0 时始终返回 0', () => {
    expect(getEnterDelay(makeEl('5'), 0)).toBe(0)
  })

  it('大数据索引正确计算', () => {
    expect(getEnterDelay(makeEl('999'), 50)).toBe(49950)
  })
})

// ============================================================
// 资源泄漏守卫：路由过渡未完成时，composable 起的 50ms 轮询必须在卸载时清理
// ============================================================

import { defineComponent, h, provide, ref, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useViewEntrance, ROUTE_TRANSITION_DONE_KEY } from '../useViewEntrance'

describe('useViewEntrance 资源泄漏守卫', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('路由过渡未完成时组件卸载必须清理 poll interval（否则泄漏）', async () => {
    const intervalIds: any[] = []
    const clearedIds: any[] = []
    const origSet: any = globalThis.setInterval
    const origClear: any = globalThis.clearInterval
    vi.spyOn(globalThis, 'setInterval').mockImplementation((fn: any, ms?: any) => {
      const id = origSet(fn, ms)
      intervalIds.push(id)
      return id
    })
    vi.spyOn(globalThis, 'clearInterval').mockImplementation((id: any) => {
      clearedIds.push(id)
      return origClear(id)
    })

    const childComp = defineComponent({
      setup() {
        useViewEntrance({ waitForRouteTransition: true, baseDelay: 0 })
        return () => h('div')
      },
    })
    const parentComp = defineComponent({
      setup() {
        const done = ref(false)
        // provide 必须放在父组件，才能被子组件 inject（同组件 provide 不影响自身 inject）
        provide(ROUTE_TRANSITION_DONE_KEY, done)
        return () => h(childComp)
      },
    })

    const wrapper = mount(parentComp)
    await nextTick()
    // 挂载后 composable 应已创建唯一的 50ms 轮询 interval
    expect(intervalIds.length).toBeGreaterThan(0)
    const pollId = intervalIds[intervalIds.length - 1]

    // 卸载：修复版必须在 onUnmounted 中 clearInterval(pollId)
    wrapper.unmount()
    expect(clearedIds).toContain(pollId)
  })
})