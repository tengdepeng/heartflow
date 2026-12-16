// CbtThoughtRecord 组件测试 · 省察室情绪拆解七步引导
// 真引擎（cbt-record / light-checkin）+ mock storage，证明七步真流转、真落盘。
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

let flushHF: () => Promise<void> = async () => {}
const KEY_CBT = 'hf:introspection:cbt_records'

async function mountPanel(kv: Record<string, unknown> = {}) {
  await flushHF()
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem(
    'heartflow:storage',
    JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }),
  )
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  flushHF = core.flushStorage
  const mod = await import('../CbtThoughtRecord.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return { wrapper, storageMock }
}

async function typeAndNext(wrapper: any, selector: string, text: string) {
  await wrapper.find(selector).setValue(text)
  await wrapper.findAll('.cbt-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
}

async function fillSevenSteps(wrapper: any) {
  await typeAndNext(wrapper, '.cbt-area', '会上他说我这周没做出东西')
  await typeAndNext(wrapper, '.cbt-area', '我确实没用')
  // 第 3 步情绪：跳过直接下一步
  await wrapper.findAll('.cbt-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
  await typeAndNext(wrapper, '.cbt-area', '两件事延期了')
  await typeAndNext(wrapper, '.cbt-area', '上周按时交付三件')
  // 第 6 步分类
  await wrapper.findAll('.cbt-kind')[1].trigger('click')
  await wrapper.findAll('.cbt-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
}

describe('CbtThoughtRecord 七步引导', () => {
  it('初始渲染七步引导，第一步为「发生了什么」', async () => {
    const { wrapper } = await mountPanel()
    expect(wrapper.find('.cbt-title').text()).toContain('情绪拆解')
    expect(wrapper.find('.cbt-step-title').text()).toBe('发生了什么')
    expect(wrapper.findAll('.cbt-dot')).toHaveLength(7)
    expect(wrapper.find('.cbt-nav .hf-btn.hf-btn--primary').attributes('disabled')).toBeDefined()
  })

  it('未填必填项时下一步禁用', async () => {
    const { wrapper } = await mountPanel()
    await wrapper.find('.cbt-area').setValue('   ')
    expect(wrapper.find('.cbt-nav .hf-btn.hf-btn--primary').attributes('disabled')).toBeDefined()
  })

  it('走完七步并保存，记录落盘且可切换历史查看', async () => {
    const { wrapper } = await mountPanel()
    await fillSevenSteps(wrapper)
    expect(wrapper.find('.cbt-step-title').text()).toBe('更平衡的说法 + 复测')
    await wrapper.find('.cbt-area').setValue('延期不等于没用')
    await wrapper.find('.cbt-nav .hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.cbt-done-title').text()).toContain('已记下')
    await flushHF()
    // 落盘断言：flush 后 storage 里有该键（用组件保存走的同一 core 读回）
    const core = await import('../../engine/storage/core')
    core.invalidateCache()
    const store = await import('../../engine/storage/index')
    const list = store.storage.getKV<any[]>(KEY_CBT, [])
    expect(list).toHaveLength(1)
    expect(list[0].balancedThought).toBe('延期不等于没用')
    expect(list[0].thoughtKinds).toEqual(['judgment'])
  })

  it('保存后复测跳过时不生成情绪变化条目', async () => {
    const { wrapper } = await mountPanel()
    await fillSevenSteps(wrapper)
    await wrapper.find('.cbt-area').setValue('延期不等于没用')
    await wrapper.find('.cbt-nav .hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.cbt-diff').exists()).toBe(false)
  })

  it('分类可多选', async () => {
    const { wrapper } = await mountPanel()
    await fillSevenSteps(wrapper)
    // fillSevenSteps 已选了 judgment，回到第 6 步再选一个
    await wrapper.findAll('.cbt-nav .hf-btn')[0].trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.findAll('.cbt-kind')[0].trigger('click')
    expect(wrapper.findAll('.cbt-kind.active')).toHaveLength(2)
  })
})
