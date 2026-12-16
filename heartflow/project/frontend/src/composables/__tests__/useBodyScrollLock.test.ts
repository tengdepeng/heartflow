// ============================================================
// useBodyScrollLock · 浮层「背景滚动锁」契约单测
// ------------------------------------------------------------
// 契约四条：① 打开锁 body ② 关闭还原 ③ 叠层引用计数，最后关闭才还原
// ④ 卸载自动释放，不泄漏；且不覆盖外部原有样式
// ============================================================
import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useBodyScrollLock } from '../useBodyScrollLock'

const wrappers: VueWrapper[] = []

function mountLocker(open: Ref<boolean>) {
  const C = defineComponent({
    setup() {
      useBodyScrollLock(open)
      return () => h('div')
    },
  })
  const w = mount(C)
  wrappers.push(w)
  return w
}

afterEach(() => {
  while (wrappers.length) wrappers.pop()!.unmount()
  document.body.style.overflow = ''
  document.body.style.paddingRight = ''
})

describe('useBodyScrollLock · 浮层背景滚动锁契约', () => {
  it('打开时锁住 body 滚动，关闭时还原', async () => {
    const open = ref(true)
    mountLocker(open)
    expect(document.body.style.overflow).toBe('hidden')
    open.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('')
  })

  it('关闭态的浮层不加锁', () => {
    const open = ref(false)
    mountLocker(open)
    expect(document.body.style.overflow).toBe('')
  })

  it('叠层共用引用计数：关掉上层后下层仍锁着，最后关闭才还原', async () => {
    const lower = ref(true)
    const upper = ref(true)
    mountLocker(lower)
    mountLocker(upper)
    expect(document.body.style.overflow).toBe('hidden')
    upper.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('hidden')
    lower.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('')
  })

  it('关闭时还原外部原有的 overflow，而不是清空', async () => {
    document.body.style.overflow = 'auto'
    const open = ref(true)
    mountLocker(open)
    expect(document.body.style.overflow).toBe('hidden')
    open.value = false
    await nextTick()
    expect(document.body.style.overflow).toBe('auto')
  })

  it('组件在打开状态被卸载时自动释放锁', () => {
    const open = ref(true)
    const w = mountLocker(open)
    expect(document.body.style.overflow).toBe('hidden')
    w.unmount()
    wrappers.pop()
    expect(document.body.style.overflow).toBe('')
  })
})