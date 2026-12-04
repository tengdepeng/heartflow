// ============================================================
// DifferentiationHint 单测：关闭零倾向 DOM / 开启出倾向+证据 / 免责声明常驻
// ============================================================

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { DifferentiationHint as HintData } from '../../modules/body-wisdom/four-diagnosis'

const mockState = vi.hoisted(() => ({
  enabled: false as boolean,
  hints: [] as HintData[],
  toggle: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock('../../composables/useFourDiagnosis', () => ({
  useFourDiagnosisHint: () => ({
    enabled: mockState.enabled,
    hints: mockState.hints,
    disclaimer: '本提示由本地规则生成，仅供养生参考，不构成医疗诊断或治疗建议，如有不适请咨询专业医师',
    toggle: mockState.toggle,
    refresh: mockState.refresh,
  }),
}))

import DifferentiationHint from '../DifferentiationHint.vue'

const SAMPLE: HintData[] = [{
  id: 'rule-damp-heat',
  tendency: '湿热倾向',
  confidence: 'medium',
  evidence: [{ source: 'inspection', field: 'tongueCoating', label: '望诊·舌苔', value: '厚腻' }],
}]

describe('DifferentiationHint', () => {
  it('关闭时没有倾向 DOM，但免责声明常驻', () => {
    mockState.enabled = false
    mockState.hints = []
    const wrapper = mount(DifferentiationHint)
    expect(wrapper.find('.dh-hint').exists()).toBe(false)
    expect(wrapper.find('.dh-toggle').attributes('aria-checked')).toBe('false')
    expect(wrapper.find('.dh-disclaimer').text()).toContain('不构成医疗诊断或治疗建议')
  })

  it('开启后展示倾向、证据来源与免责声明', () => {
    mockState.enabled = true
    mockState.hints = SAMPLE
    const wrapper = mount(DifferentiationHint)
    expect(wrapper.findAll('.dh-hint')).toHaveLength(1)
    expect(wrapper.find('.dh-tendency').text()).toBe('湿热倾向')
    expect(wrapper.find('.dh-ev').text()).toContain('望诊·舌苔：厚腻')
    expect(wrapper.find('.dh-ev-source').text()).toContain('望诊')
    expect(wrapper.find('.dh-disclaimer').exists()).toBe(true)
    expect(wrapper.find('.dh-toggle').attributes('aria-checked')).toBe('true')
  })

  it('点击开关调用 toggle 经宪法 store 持久化', async () => {
    mockState.enabled = false
    mockState.hints = []
    mockState.toggle.mockClear()
    const wrapper = mount(DifferentiationHint)
    await wrapper.find('.dh-toggle').trigger('click')
    expect(mockState.toggle).toHaveBeenCalledTimes(1)
  })
})
