// ============================================================
// 守护室 · 护眼模式面板测试
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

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
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../EyeCarePanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

async function kvStore() {
  await flushPanelStorage()
  return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore
}

describe('EyeCarePanel 护眼模式', () => {
  it('默认关闭状态', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('护眼模式')
    expect(wrapper.text()).toContain('已关闭')
    expect(wrapper.text()).toContain('开启护眼')
    // 预设可见
    expect(wrapper.text()).toContain('柔和夜间')
    expect(wrapper.text()).toContain('极致护眼')
    expect(wrapper.text()).toContain('灰度专注')
  })

  it('应用预设开启并持久化', async () => {
    const wrapper = await mountPanel()
    await wrapper.findAll('button.ec-chip').find(b => b.text().includes('柔和夜间'))!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已开启')
    expect(wrapper.text()).toContain('关闭护眼')
    expect((await kvStore())['hf:eye_care']).toMatchObject({ enabled: true, blueLight: 45, grayscale: 0, brightness: 25 })
  })

  it('开关切换', async () => {
    const wrapper = await mountPanel()
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '开启护眼')!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已开启')
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '关闭护眼')!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已关闭')
  })

  it('重置恢复默认', async () => {
    const wrapper = await mountPanel()
    await wrapper.findAll('button.ec-chip').find(b => b.text().includes('极致护眼'))!.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.findAll('button.hf-btn').find(b => b.text() === '重置')!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('已关闭')
    expect((await kvStore())['hf:eye_care']).toMatchObject({ enabled: false, blueLight: 0, grayscale: 0, brightness: 0 })
  })

  it('滑杆微调持久化', async () => {
    const wrapper = await mountPanel()
    const blueLightRange = wrapper.findAll('input[type="range"]')[0]
    await blueLightRange.setValue('60')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('60')
    expect((await kvStore())['hf:eye_care'].blueLight).toBe(60)
  })

  it('定时启停块渲染并勾选持久化（第10类借鉴点④）', async () => {
    const wrapper = await mountPanel()
    // 标题与说明可见
    expect(wrapper.text()).toContain('定时启停')
    expect(wrapper.text()).toContain('本地计算，不联网')
    // 启用复选框 + 起止两个时间输入存在
    const checkbox = wrapper.find('input[type="checkbox"]')
    expect(checkbox.exists()).toBe(true)
    const times = wrapper.findAll('input[type="time"]')
    expect(times).toHaveLength(2)
    // 勾选启用 → 持久化到 hf:eye_care_schedule
    await checkbox.setValue(true)
    await wrapper.vm.$nextTick()
    expect((await kvStore())['hf:eye_care_schedule']).toMatchObject({ enabled: true })
  })

  it('临时暂停与恢复持久化，排除房间可增删（K24）', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="ec-pause-15"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="ec-paused"]').exists()).toBe(true)
    expect((await kvStore())['hf:eye_care'].pausedUntil).toBeGreaterThan(Date.now())

    await wrapper.find('[data-test="ec-resume"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="ec-paused"]').exists()).toBe(false)
    expect((await kvStore())['hf:eye_care'].pausedUntil).toBeUndefined()

    await wrapper.find('[data-test="ec-room-select"]').setValue('study')
    await wrapper.find('[data-test="ec-exclude-add"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="ec-exclude-study"]').exists()).toBe(true)
    expect((await kvStore())['hf:eye_care'].excludeRooms).toEqual(['study'])

    await wrapper.find('[data-test="ec-exclude-study"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect((await kvStore())['hf:eye_care'].excludeRooms).toBeUndefined()
  })
})
