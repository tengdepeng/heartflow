// ============================================================
// SkyGazePanel · AR 姿态星图投影测试
// 借鉴 AR星座：陀螺仪朝向驱动天穹视野，手动开启 / 离场清理
// ============================================================
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import SkyGazePanel from '../SkyGazePanel.vue'

function enableOrientation(): void {
  Object.defineProperty(window, 'ondeviceorientationabsolute', {
    value: null,
    configurable: true,
    writable: true,
  })
}

function disableOrientation(): void {
  // @ts-expect-error 清理测试注入属性
  delete window.ondeviceorientationabsolute
}

function firePose(alpha: number, beta: number): void {
  const ev = new Event('deviceorientationabsolute')
  Object.assign(ev, { alpha, beta, gamma: 0, absolute: true })
  window.dispatchEvent(ev)
}

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  disableOrientation()
  vi.restoreAllMocks()
})

describe('SkyGazePanel AR 姿态', () => {
  it('默认不显示 AR 准星，按钮为关闭态', () => {
    enableOrientation()
    wrapper = mount(SkyGazePanel)
    const btn = wrapper.find('.sg-ar-btn')
    expect(btn.exists()).toBe(true)
    expect(btn.classes()).not.toContain('active')
    expect(wrapper.find('.sg-reticle').exists()).toBe(false)
    expect(wrapper.text()).toContain('AR 姿态')
  })

  it('点击开启后等待姿态，收到方向事件即更新朝向并重投影', async () => {
    enableOrientation()
    wrapper = mount(SkyGazePanel)
    await wrapper.find('.sg-ar-btn').trigger('click')
    expect(wrapper.find('.sg-ar-btn').classes()).toContain('active')
    expect(wrapper.text()).toContain('等待方向传感器')

    firePose(210, 30)
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('朝向 150° 东南')
    expect(wrapper.text()).toContain('俯仰 30°')
    expect(wrapper.find('.sg-reticle').exists()).toBe(true)
    expect(wrapper.find('.sg-stage').classes()).toContain('ar-on')
    // SAR 视野重投影仍然有可见星与星座连线
    expect(wrapper.findAll('.sg-star').length).toBeGreaterThan(0)
  })

  it('再次点击关闭后准星消失、姿态清空', async () => {
    enableOrientation()
    wrapper = mount(SkyGazePanel)
    await wrapper.find('.sg-ar-btn').trigger('click')
    firePose(0, 10)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.sg-reticle').exists()).toBe(true)

    await wrapper.find('.sg-ar-btn').trigger('click')
    expect(wrapper.find('.sg-reticle').exists()).toBe(false)
    expect(wrapper.find('.sg-ar-pose').exists()).toBe(false)
    expect(wrapper.find('.sg-stage').classes()).not.toContain('ar-on')
  })

  it('卸载时移除方向监听', async () => {
    enableOrientation()
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    wrapper = mount(SkyGazePanel)
    await wrapper.find('.sg-ar-btn').trigger('click')
    wrapper.unmount()
    wrapper = null
    expect(removeSpy).toHaveBeenCalledWith('deviceorientationabsolute', expect.any(Function))
  })

  it('设备无方向传感器时给出提示且不进入 AR 态', async () => {
    // 模拟设备未暴露方向传感器：happy-dom 默认自带 DeviceOrientationEvent，这里临时摘掉
    const w = window as unknown as Record<string, unknown>
    const doe = w.DeviceOrientationEvent
    const oda = w.ondeviceorientationabsolute
    delete w.DeviceOrientationEvent
    delete w.ondeviceorientationabsolute
    try {
      wrapper = mount(SkyGazePanel)
      await wrapper.find('.sg-ar-btn').trigger('click')
      expect(wrapper.find('.sg-ar-btn').classes()).not.toContain('active')
      expect(wrapper.find('.sg-ar-warn').exists()).toBe(true)
      expect(wrapper.find('.sg-reticle').exists()).toBe(false)
    } finally {
      w.DeviceOrientationEvent = doe
      w.ondeviceorientationabsolute = oda
    }
  })
})
