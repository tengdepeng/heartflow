// ============================================================
// useEscapeDismiss · 浮层「Esc 关闭」契约单测
// ------------------------------------------------------------
// 契约三条：① 仅打开时响应 ② 嵌套只关最上层 ③ 卸载不泄漏
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useEscapeDismiss } from '../useEscapeDismiss'

/** 契约层用模块级栈管理嵌套层级 ⇒ 每个用例必须清理，否则栈内残留会串扰 */
const wrappers: VueWrapper[] = []

function mountOverlay(isOpen: () => boolean, dismiss: () => void) {
  const C = defineComponent({
    setup() {
      useEscapeDismiss(isOpen, dismiss)
      return () => h('div')
    },
  })
  const w = mount(C)
  wrappers.push(w)
  return w
}

function pressKey(key: string) {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
}

afterEach(() => {
  while (wrappers.length) wrappers.pop()!.unmount()
  vi.restoreAllMocks()
})

describe('useEscapeDismiss · 浮层 Esc 关闭契约', () => {
  it('打开中的浮层响应 Esc 并触发关闭', () => {
    const dismiss = vi.fn()
    mountOverlay(() => true, dismiss)
    pressKey('Escape')
    expect(dismiss).toHaveBeenCalledTimes(1)
  })

  it('关闭态的浮层不响应 Esc（不劫持全局 Esc）', () => {
    const dismiss = vi.fn()
    mountOverlay(() => false, dismiss)
    pressKey('Escape')
    expect(dismiss).not.toHaveBeenCalled()
  })

  it('嵌套时只关最上层', () => {
    const lower = vi.fn()
    const upper = vi.fn()
    mountOverlay(() => true, lower)   // 先挂载 = 下层
    mountOverlay(() => true, upper)   // 后挂载 = 上层
    pressKey('Escape')
    expect(upper).toHaveBeenCalledTimes(1)
    expect(lower).not.toHaveBeenCalled()
  })

  it('上层处于关闭态时，Esc 落到下一个打开的浮层', () => {
    const lower = vi.fn()
    const upper = vi.fn()
    mountOverlay(() => true, lower)
    mountOverlay(() => false, upper)
    pressKey('Escape')
    expect(lower).toHaveBeenCalledTimes(1)
    expect(upper).not.toHaveBeenCalled()
  })

  it('卸载后不再响应（不泄漏）', () => {
    const dismiss = vi.fn()
    const w = mountOverlay(() => true, dismiss)
    w.unmount()
    pressKey('Escape')
    expect(dismiss).not.toHaveBeenCalled()
  })

  it('非 Escape 键不触发', () => {
    const dismiss = vi.fn()
    mountOverlay(() => true, dismiss)
    pressKey('Enter')
    expect(dismiss).not.toHaveBeenCalled()
  })
})
