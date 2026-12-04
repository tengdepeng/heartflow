// ============================================================
// FourDiagnosisPanel 单测：面板渲染 / 子 tab 切换 / 门控显隐 / 免责声明常驻
// ============================================================

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'
import type { DifferentiationHint } from '../../modules/body-wisdom/four-diagnosis'

const mockState = vi.hoisted(() => ({
  enabled: false as boolean,
  hints: [] as DifferentiationHint[],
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

import FourDiagnosisPanel from '../FourDiagnosisPanel.vue'

const SAMPLE: DifferentiationHint[] = [{
  id: 'rule-damp-heat',
  tendency: '湿热倾向',
  confidence: 'medium',
  evidence: [{ source: 'inspection', field: 'tongueCoating', label: '望诊·舌苔', value: '厚腻' }],
}]

async function getWrapper() {
  return mount(FourDiagnosisPanel, {
    global: { stubs: { Teleport: true, Transition: true, 'router-link': true } },
  })
}

describe('FourDiagnosisPanel', () => {
  beforeEach(() => {
    clearAll()
    mockState.enabled = false
    mockState.hints = []
  })

  it('渲染四诊记录/历史回溯主 tab 与望闻问切子 tab', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.findAll('.fdp-main-tab')).toHaveLength(2)
    expect(wrapper.findAll('.fdp-sub-tab').map(t => t.text())).toEqual(['望诊', '闻诊', '问诊', '切诊'])
    expect(wrapper.find('.fdform').exists()).toBe(true)
    expect(wrapper.text()).toContain('望诊记录')
  })

  it('切到切诊子 tab 渲染脉象多选，切到历史回溯渲染回溯面板', async () => {
    const wrapper = await getWrapper()
    const subs = wrapper.findAll('.fdp-sub-tab')
    await subs[3].trigger('click')
    expect(wrapper.text()).toContain('脉象（可多选）')

    const mains = wrapper.findAll('.fdp-main-tab')
    await mains[1].trigger('click')
    expect(wrapper.find('.fdform').exists()).toBe(false)
    expect(wrapper.find('.fdhist').exists()).toBe(true)
  })

  it('体质记录与十二时辰养生同屏可达', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('体质记录')
    expect(wrapper.text()).toContain('十二时辰养生')
    expect(wrapper.findAll('.fdp-mer-row').length).toBe(12)
    expect(wrapper.find('.fdp-mer-now').exists()).toBe(true)
  })

  it('门控关闭时零倾向 DOM，但免责声明常驻', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.dh-hint').exists()).toBe(false)
    expect(wrapper.find('.dh-disclaimer').text()).toContain('不构成医疗诊断或治疗建议')
  })

  it('门控开启后展示倾向与证据，免责声明仍在', async () => {
    mockState.enabled = true
    mockState.hints = SAMPLE
    const wrapper = await getWrapper()
    expect(wrapper.find('.dh-tendency').text()).toBe('湿热倾向')
    expect(wrapper.find('.dh-ev').text()).toContain('望诊·舌苔：厚腻')
    expect(wrapper.find('.dh-disclaimer').exists()).toBe(true)
  })
})
