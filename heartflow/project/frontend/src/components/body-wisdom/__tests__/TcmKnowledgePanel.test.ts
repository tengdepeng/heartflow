import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

async function mountPanel(kv: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../TcmKnowledgePanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('TcmKnowledgePanel 中医知识库 T5', () => {
  it('默认空库：显示占位，不编造内容', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-test="tkp-empty"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('不内置、不编造药效或处方')
    expect(wrapper.text()).toContain('不构成医疗诊断、处方或治疗承诺')
  })

  it('五类 tab 齐全', async () => {
    const wrapper = await mountPanel()
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.length).toBe(5)
    expect(tabs.map(t => t.text())).toEqual(['本草', '方剂', '药品', '医家', '病症'])
  })
})
