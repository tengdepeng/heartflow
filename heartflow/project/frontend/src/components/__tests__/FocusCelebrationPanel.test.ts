import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const kv = new Map<string, unknown>()
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => { kv.set(k, v) },
  },
}))

describe('FocusCelebrationPanel', () => {
  async function make() {
    vi.resetModules()
    kv.clear()
    const { default: Panel } = await import('../FocusCelebrationPanel.vue')
    return mount(Panel)
  }

  it('默认关：只显示开关，无强度控件', async () => {
    const w = await make()
    await nextTick()
    expect((w.find('input[type=checkbox]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('.celeb-body').exists()).toBe(false)
    w.unmount()
  })

  it('开启后出现三档强度，点击持久化', async () => {
    const w = await make()
    const cb = w.find('input[type=checkbox]')
    await cb.setValue(true)
    await nextTick()
    expect(w.findAll('.celeb-level').length).toBe(3)
    const vivid = w.findAll('.celeb-level')[2]
    await vivid.trigger('click')
    await nextTick()
    expect(kv.get('ui:focus-celebration-intensity')).toBe('vivid')
    w.unmount()
  })
})
