// ClingingInquiry 组件测试 · 省察室自省探查六步引导
// 真引擎（clinging-inquiry / light-checkin）+ mock storage，证明六步真流转、驱动力多选、真落盘。
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

let flushHF: () => Promise<void> = async () => {}
const KEY_CLG = 'hf:introspection:clinging_records'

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
  const mod = await import('../ClingingInquiry.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return { wrapper, storageMock }
}

async function typeAndNext(wrapper: any, text: string) {
  await wrapper.find('.clg-area').setValue(text)
  await wrapper.findAll('.clg-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
}

async function fillFirstFive(wrapper: any, withDrives = false) {
  await typeAndNext(wrapper, '我必须让所有人觉得我有用')
  await typeAndNext(wrapper, '睡前反复回想那句评价')
  // 第 3 步：守住什么 + 可选驱动力
  await wrapper.find('.clg-area').setValue('怕被当成没用的人')
  if (withDrives) {
    await wrapper.findAll('.clg-drive')[1].trigger('click') // recognition
    await wrapper.findAll('.clg-drive').find((d: any) => d.text().includes('其它'))?.trigger('click')
    await wrapper.find('.clg-input').setValue('不被忽略')
  }
  await wrapper.findAll('.clg-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
  // 第 4 步"从哪来"可留白，直接下一步
  await wrapper.findAll('.clg-nav .hf-btn.hf-btn--primary')[0].trigger('click')
  await wrapper.vm.$nextTick()
  await typeAndNext(wrapper, '睡不好，做事先看别人脸色')
}

describe('ClingingInquiry 六步引导', () => {
  it('初始渲染六步引导，第一步为「我在抓着什么」', async () => {
    const { wrapper } = await mountPanel()
    expect(wrapper.find('.clg-title').text()).toContain('执着本质自查')
    expect(wrapper.find('.clg-step-title').text()).toBe('我在抓着什么')
    expect(wrapper.findAll('.clg-dot')).toHaveLength(6)
    expect(wrapper.find('.clg-nav .hf-btn.hf-btn--primary').attributes('disabled')).toBeDefined()
  })

  it('未填必填项时下一步禁用', async () => {
    const { wrapper } = await mountPanel()
    await wrapper.find('.clg-area').setValue('   ')
    expect(wrapper.find('.clg-nav .hf-btn.hf-btn--primary').attributes('disabled')).toBeDefined()
  })

  it('第 4 步"从哪来"可留白，不禁用下一步', async () => {
    const { wrapper } = await mountPanel()
    await typeAndNext(wrapper, '抓着')
    await typeAndNext(wrapper, '形状')
    await typeAndNext(wrapper, '守住')
    expect(wrapper.find('.clg-step-title').text()).toBe('它大概从哪来')
    expect(wrapper.find('.clg-nav .hf-btn.hf-btn--primary').attributes('disabled')).toBeUndefined()
  })

  it('第 3 步驱动力可多选，选其它时出现自填框', async () => {
    const { wrapper } = await mountPanel()
    await typeAndNext(wrapper, '抓着')
    await typeAndNext(wrapper, '形状')
    await wrapper.find('.clg-area').setValue('守住')
    await wrapper.findAll('.clg-drive')[0].trigger('click')
    await wrapper.findAll('.clg-drive')[1].trigger('click')
    expect(wrapper.findAll('.clg-drive.active')).toHaveLength(2)
    expect(wrapper.find('.clg-input').exists()).toBe(false)
    await wrapper.findAll('.clg-drive').find((d: any) => d.text().includes('其它'))?.trigger('click')
    expect(wrapper.find('.clg-input').exists()).toBe(true)
  })

  it('走完六步并保存，记录落盘含驱动力与自填', async () => {
    const { wrapper } = await mountPanel()
    await fillFirstFive(wrapper, true)
    expect(wrapper.find('.clg-step-title').text()).toBe('看见它，不急着改')
    await wrapper.find('.clg-area').setValue('我注意到我有一个执着，它不是我')
    await wrapper.find('.clg-nav .hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.clg-done-title').text()).toContain('已记下')
    await flushHF()
    const core = await import('../../engine/storage/core')
    core.invalidateCache()
    const store = await import('../../engine/storage/index')
    const list = store.storage.getKV<any[]>(KEY_CLG, [])
    expect(list).toHaveLength(1)
    expect(list[0].object).toBe('我必须让所有人觉得我有用')
    expect(list[0].drives).toEqual(['recognition', 'other'])
    expect(list[0].driveOther).toBe('不被忽略')
  })

  it('保存后复测跳过时不生成情绪变化条目', async () => {
    const { wrapper } = await mountPanel()
    await fillFirstFive(wrapper)
    await wrapper.find('.clg-area').setValue('我注意到我有一个执着，它不是我')
    await wrapper.find('.clg-nav .hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.clg-diff').exists()).toBe(false)
  })
})
