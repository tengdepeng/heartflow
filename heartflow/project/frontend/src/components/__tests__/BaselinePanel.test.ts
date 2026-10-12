// ============================================================
// BaselinePanel 个人基线面板测试（INCR-594）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BaselinePanel from '../BaselinePanel.vue'
import type { BodyMetric } from '../../modules/body/types'
import { getLocalDateKey } from '../../utils/time'

function dayKeyBefore(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return getLocalDateKey(d)
}

function mkMetric(type: BodyMetric['type'], value: number, date: string): BodyMetric {
  return {
    id: `${type}-${date}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    value,
    unit: '',
    timestamp: `${date}T12:00:00Z`,
    date,
  }
}

function mountPanel(metrics: BodyMetric[] = []) {
  return mount(BaselinePanel, { props: { metrics } })
}

describe('BaselinePanel', () => {
  it('渲染标题、非医疗提示与免责声明', () => {
    const w = mountPanel()
    expect(w.text()).toContain('个人基线')
    expect(w.text()).toContain('参考区间 · 非医疗')
    expect(w.text()).toContain('不构成任何医疗建议或诊断')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('无记录时显示空态', () => {
    const w = mountPanel()
    expect(w.text()).toContain('还没有可对照的指标记录')
    expect(w.find('.bln-track').exists()).toBe(false)
    expect(w.find('.bln-dev-line').exists()).toBe(false)
  })

  it('样本充足时渲染基线带与在平常范围内的档位', () => {
    const metrics = [1, 2, 3, 4, 5, 6].map(n => mkMetric('sleep', 7, dayKeyBefore(n)))
    const w = mountPanel(metrics)
    const row = w.find('.bln-row')
    expect(row.text()).toContain('睡眠')
    expect(row.text()).toContain('6.86~7.14小时')
    expect(row.text()).toContain('当前 7小时')
    expect(row.text()).toContain('在平常范围内')
    expect(row.text()).toContain('6 次')
    expect(w.find('.bln-band').exists()).toBe(true)
    expect(w.find('.bln-dot').exists()).toBe(true)
    expect(w.text()).toContain('近 30 日各类指标都在个人平常范围内。')
  })

  it('样本不足时显示记录待积累进度', () => {
    const metrics = [1, 2, 3].map(n => mkMetric('weight', 65, dayKeyBefore(n)))
    const w = mountPanel(metrics)
    const accum = w.find('.bln-row-accum')
    expect(accum.exists()).toBe(true)
    expect(accum.text()).toContain('体重')
    expect(accum.text()).toContain('记录待积累 3/5')
    expect(w.find('.bln-band').exists()).toBe(false)
    expect(w.find('.bln-deviations').exists()).toBe(false)
  })

  it('最新记录偏离时给出中性偏离提示行', () => {
    const metrics = [
      ...[1, 2, 3, 4, 5].map(n => mkMetric('sleep', 7, dayKeyBefore(n))),
      mkMetric('sleep', 7.6, dayKeyBefore(0)),
    ]
    const w = mountPanel(metrics)
    const line = w.find('.bln-dev-line')
    expect(line.exists()).toBe(true)
    expect(line.text()).toContain('睡眠')
    expect(line.text()).toContain('当前 7.6小时')
    expect(line.text()).toContain('略高于个人平常范围（6.66~7.54小时）')
  })
})