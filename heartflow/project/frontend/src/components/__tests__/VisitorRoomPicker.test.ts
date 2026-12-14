// ============================================================
// 访客房间勾选器测试
// 默认收起 / 展开渲染房间 / 勾选 emit / 快捷按钮 / summary 文案
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import VisitorRoomPicker from '../VisitorRoomPicker.vue'

function mountPicker(modelValue: string[] = ['garden', 'home-space']) {
  return mount(VisitorRoomPicker, {
    props: { modelValue, 'onUpdate:modelValue': () => {} },
  })
}

describe('VisitorRoomPicker 访客房间勾选器', () => {
  it('默认收起：只显示摘要，不渲染房间面板', () => {
    const w = mountPicker()
    expect(w.find('[data-test="vrp-toggle"]').exists()).toBe(true)
    expect(w.find('[data-test="vrp-panel"]').exists()).toBe(false)
    expect(w.find('[data-test="vrp-summary"]').text()).toContain('情绪花房')
  })

  it('展开：渲染房间复选框，默认两房处于勾选态', async () => {
    const w = mountPicker()
    await w.find('[data-test="vrp-toggle"]').trigger('click')
    expect(w.find('[data-test="vrp-panel"]').exists()).toBe(true)
    const boxes = w.findAll('input[type="checkbox"]')
    expect(boxes.length).toBeGreaterThan(10)
    const garden = w.findAll('.vrp-item').find(el => el.text().includes('情绪花房'))
    expect(garden?.classes()).toContain('on')
  })

  it('勾选/取消：emit 更新后的完整数组', async () => {
    const w = mountPicker(['garden', 'home-space'])
    await w.find('[data-test="vrp-toggle"]').trigger('click')
    // 取消 garden（情绪花房）
    const items = w.findAll('.vrp-item')
    const garden = items.find(el => el.text().includes('情绪花房'))!
    await garden.find('input').setValue(false)
    const emitted = w.emitted('update:modelValue')!
    const last = emitted[emitted.length - 1][0] as string[]
    expect(last).not.toContain('garden')
    expect(last).toContain('home-space')
  })

  it('快捷按钮：全选/清空/仅默认两房', async () => {
    const w = mountPicker([])
    await w.find('[data-test="vrp-toggle"]').trigger('click')
    await w.find('[data-test="vrp-all"]').trigger('click')
    let last = w.emitted('update:modelValue')!.slice(-1)[0][0] as string[]
    expect(last.length).toBeGreaterThan(10)

    await w.find('[data-test="vrp-none"]').trigger('click')
    last = w.emitted('update:modelValue')!.slice(-1)[0][0] as string[]
    expect(last).toEqual([])

    await w.find('[data-test="vrp-default"]').trigger('click')
    last = w.emitted('update:modelValue')!.slice(-1)[0][0] as string[]
    expect(last).toEqual(['garden', 'home-space'])
  })

  it('空白名单摘要：未开放任何房间', () => {
    const w = mountPicker([])
    expect(w.find('[data-test="vrp-summary"]').text()).toBe('未开放任何房间')
  })
})
