// ============================================================
// 情绪花房 · 快乐盒子面板测试
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

/** vi.resetModules() 后必须取同一模块图里的 flush，否则读原始 KV 会拿到防抖前旧值。 */
let flushPanelStorage: () => Promise<void> = async () => {}

async function mountPanel(seed: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: seed,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../HappyBoxPanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

async function kvStore() {
  await flushPanelStorage()
  return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore
}

describe('HappyBoxPanel 快乐盒子', () => {
  it('空盒子状态', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('快乐盒子')
    expect(wrapper.text()).toContain('0 件')
    expect(wrapper.text()).toContain('盒子还空着')
  })

  it('收集一条快乐并持久化', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('textarea.hb-textarea').setValue('喝到一杯很棒的咖啡')
    await wrapper.findAll('span.hb-tag').find(t => t.text() === '小确幸')!.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '收进盒子')!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('1 件')
    expect(wrapper.text()).toContain('喝到一杯很棒的咖啡')
    expect(wrapper.text()).toContain('今日已收集 1 条')
    expect((await kvStore())['hf:happy_box']).toHaveLength(1)
    expect((await kvStore())['hf:happy_box'][0].tags).toContain('小确幸')
  })

  it('随机回顾已收集的快乐', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('textarea.hb-textarea').setValue('阳光很好')
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '收进盒子')!.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '随机回顾')!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('阳光很好')
    expect(wrapper.text()).toContain('被回顾 1 次')
  })

  it('删除快乐', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('textarea.hb-textarea').setValue('要删除的一条')
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '收进盒子')!.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('button.hb-del').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('0 件')
    expect(wrapper.text()).toContain('盒子还空着')
    expect((await kvStore())['hf:happy_box']).toHaveLength(0)
  })

  it('标签可键盘激活（role=button + Enter/Space 切换）', async () => {
    const wrapper = await mountPanel()
    const tag = wrapper.findAll('span.hb-tag').find(t => t.text() === '小确幸')!
    expect(tag.attributes('role')).toBe('button')
    expect(tag.attributes('tabindex')).toBe('0')
    expect(tag.attributes('aria-pressed')).toBe('false')
    // 鼠标点击路径
    await tag.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('span.hb-tag[aria-pressed="true"]').exists()).toBe(true)
    // 键盘 Enter 取消
    await wrapper.findAll('span.hb-tag').find(t => t.text() === '小确幸')!.trigger('keydown.enter')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('span.hb-tag[aria-pressed="true"]').exists()).toBe(false)
    // 键盘 Space 再次选中
    await wrapper.findAll('span.hb-tag').find(t => t.text() === '小确幸')!.trigger('keydown.space')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('span.hb-tag[aria-pressed="true"]').exists()).toBe(true)
  })
})
