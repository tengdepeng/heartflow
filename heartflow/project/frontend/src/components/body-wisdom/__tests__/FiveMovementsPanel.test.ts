import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

/** vi.resetModules() 后必须取同一模块图里的 flush，否则读原始 KV 会拿到防抖前旧值。 */
let flushPanelStorage: () => Promise<void> = async () => {}

const KEY = 'hf:body-wisdom:five-movements-on'

async function mountPanel(kv: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: kv,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../FiveMovementsPanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

async function storedKV(): Promise<Record<string, any>> {
  await flushPanelStorage()
  const raw = (globalThis as any).localStorage.getItem('heartflow:storage')
  return JSON.parse(raw).kvStore ?? {}
}

describe('FiveMovementsPanel 五运六气精确推算（默认关）', () => {
  it('默认关闭：不渲染推算结果，只有开关', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-test="fmp-toggle"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="fmp-result"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('默认关闭')
  })

  it('开启后展示本年历法推算事实', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="fmp-toggle"]').trigger('click')
    await wrapper.vm.$nextTick()
    const result = wrapper.find('[data-test="fmp-result"]')
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain(String(new Date().getFullYear()))
    expect(result.text()).toContain('大运')
    expect(result.text()).toContain('司天')
    expect(result.text()).toContain('节气')
  })

  it('只呈现推算：非医疗诊断/处方，且不显示引擎的调理建议文本', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="fmp-toggle"]').trigger('click')
    await wrapper.vm.$nextTick()
    const text = wrapper.text()
    expect(text).toContain('不构成医疗诊断、处方或治疗承诺')
    expect(text).toContain('推算依据')
    // 引擎 healthAdvice 含「宜疏肝理气/多食…」类调理建议，禁止直接展示
    expect(text).not.toContain('宜疏肝理气')
    expect(text).not.toContain('多食绿色蔬菜')
  })

  it('开关状态持久化到 KV', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="fmp-toggle"]').trigger('click')
    const kv = await storedKV()
    expect(kv[KEY]).toBe(true)
  })

  it('重开时读取已持久化的开启态', async () => {
    const wrapper = await mountPanel({ [KEY]: true })
    expect(wrapper.find('[data-test="fmp-result"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="fmp-toggle"]').text()).toContain('已开启')
  })
})
