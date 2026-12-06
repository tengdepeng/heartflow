import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useCurrentHour } from '../use-current-hour'

describe('useCurrentHour', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('跨整点后响应式更新，卸载后停止刷新', async () => {
    vi.useFakeTimers()
    let now = new Date(2026, 11, 6, 9, 59)
    const captured: { current: { value: number } | null } = { current: null }

    const Host = defineComponent({
      setup() {
        captured.current = useCurrentHour(() => now)
        return () => h('div', String(captured.current?.value))
      },
    })
    const wrapper = mount(Host)
    expect(captured.current?.value).toBe(9)

    now = new Date(2026, 11, 6, 10, 0)
    vi.advanceTimersByTime(60_000)
    expect(captured.current?.value).toBe(10)

    wrapper.unmount()
    now = new Date(2026, 11, 6, 11, 0)
    vi.advanceTimersByTime(60_000)
    expect(captured.current?.value).toBe(10)
  })
})
