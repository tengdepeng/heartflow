// ============================================================
// HydrationPanel 补水追踪面板测试（INCR-590）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HydrationPanel from '../HydrationPanel.vue'
import type { BodyMetric, BodyMetricType } from '../../modules/body/types'
import { getLocalDateKey } from '../../utils/time'

function mkMetric(type: BodyMetricType, value: number, date = getLocalDateKey(new Date())): BodyMetric {
  return { id: `${type}_${value}`, type, value, unit: '', timestamp: new Date().toISOString(), date }
}

function mountPanel(metrics: BodyMetric[] = [], goalOverrideMl = 0) {
  return mount(HydrationPanel, { props: { metrics, goalOverrideMl } })
}

describe('HydrationPanel', () => {
  it('渲染标题与说明', () => {
    const w = mountPanel()
    expect(w.text()).toContain('补水追踪')
    expect(w.text()).toContain('非医疗口径')
  })

  it('无记录时显示空态与默认参考目标', () => {
    const w = mountPanel()
    expect(w.text()).toContain('还没有补水记录')
    expect(w.find('.hp-bars').exists()).toBe(false)
    // 默认体重 60kg → 1800ml
    expect(w.text()).toContain('参考目标 1.8 L')
    expect(w.find('.hp-ring-pct').text()).toBe('0%')
  })

  it('有当日补水时渲染进度环与逐日柱', () => {
    const w = mountPanel([mkMetric('water', 500), mkMetric('water', 250)])
    expect(w.find('.hp-ring-pct').text()).toBe('42%')
    expect(w.text()).toContain('750 ml')
    expect(w.findAll('.hp-bar-col').length).toBe(7)
    expect(w.text()).toContain('记录 1 天')
  })

  it('体重记录驱动个性化参考目标', () => {
    const w = mountPanel([mkMetric('weight', 70)])
    // 70 × 30 = 2100
    expect(w.text()).toContain('参考目标 2.1 L')
  })

  it('活动量计入参考目标', () => {
    const w = mountPanel([mkMetric('exercise', 30)])
    // 60 × 30 + 30 × 8 = 2040
    expect(w.text()).toContain('参考目标 2 L')
  })

  it('手动覆盖目标优先于自动估算', () => {
    const w = mountPanel([], 3000)
    expect(w.text()).toContain('参考目标 3 L')
    expect(w.find('.hp-auto-btn').exists()).toBe(true)
  })

  it('修改目标触发 update:goalOverrideMl', async () => {
    const w = mountPanel()
    const input = w.find('.hp-goal-input')
    await input.setValue(2400)
    await input.trigger('change')
    expect(w.emitted('update:goalOverrideMl')?.[0]).toEqual([2400])
  })

  it('点击「按体重估算」清除覆盖（回传 0）', async () => {
    const w = mountPanel([], 3000)
    await w.find('.hp-auto-btn').trigger('click')
    expect(w.emitted('update:goalOverrideMl')?.[0]).toEqual([0])
  })
})