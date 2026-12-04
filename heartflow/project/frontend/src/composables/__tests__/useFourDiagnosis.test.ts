// ============================================================
// useFourDiagnosis 单测：门控默认关 / toggle 持久化 / 跳转意图一次性消费
// ============================================================

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'

const mockState = vi.hoisted(() => ({
  active: false,
  listeners: [] as Array<() => void>,
  toggleRule: vi.fn(),
  deriveCalls: 0,
}))

vi.mock('../../engine/constitution-effect', () => ({
  isTargetActive: () => mockState.active,
  onEffectEvent: (listener: () => void) => {
    mockState.listeners.push(listener)
    return () => {
      const idx = mockState.listeners.indexOf(listener)
      if (idx >= 0) mockState.listeners.splice(idx, 1)
    }
  },
}))

vi.mock('../../stores/constitution', () => ({
  useConstitutionStore: () => ({ toggleRule: mockState.toggleRule }),
}))

vi.mock('../../modules/body-wisdom/four-diagnosis', async () => {
  const actual = await vi.importActual<typeof import('../../modules/body-wisdom/four-diagnosis')>(
    '../../modules/body-wisdom/four-diagnosis'
  )
  return {
    ...actual,
    deriveHints: (ctx: Parameters<typeof actual.deriveHints>[0]) => {
      mockState.deriveCalls += 1
      return actual.deriveHints(ctx)
    },
  }
})

import {
  consumeFourDiagnosisFocus,
  resetFourDiagnosisFocus,
  setFourDiagnosisFocus,
  useFourDiagnosisHint,
  FOUR_DIAGNOSIS_HINT_RULE_ID,
} from '../useFourDiagnosis'
import { addRecord } from '../../modules/body-wisdom/four-diagnosis'

let captured: ReturnType<typeof useFourDiagnosisHint> | null = null

const Host = defineComponent({
  setup() {
    captured = useFourDiagnosisHint()
    return () => h('div', { class: 'host' }, String(captured!.hints.value.length))
  },
})

function emitEffect(): void {
  for (const listener of mockState.listeners.slice()) listener()
}

describe('useFourDiagnosisHint 门控', () => {
  beforeEach(() => {
    clearAll()
    mockState.active = false
    mockState.listeners = []
    mockState.deriveCalls = 0
    mockState.toggleRule.mockClear()
    captured = null
  })

  it('默认关闭 → hints 为空且 deriveHints 完全不调用', async () => {
    addRecord({ category: 'inspection', inspection: { tongueCoating: 'thick-greasy' } })
    const wrapper = mount(Host)
    await nextTick()
    expect(captured!.enabled.value).toBe(false)
    expect(captured!.hints.value).toEqual([])
    expect(mockState.deriveCalls).toBe(0)
    expect(wrapper.find('.host').text()).toBe('0')
  })

  it('toggle 经 toggleRule 持久化，effect 事件驱动 enabled 与 hints 刷新', async () => {
    addRecord({ category: 'inspection', inspection: { tongueCoating: 'thick-greasy' } })
    mount(Host)
    await nextTick()

    captured!.toggle()
    expect(mockState.toggleRule).toHaveBeenCalledWith(FOUR_DIAGNOSIS_HINT_RULE_ID)

    // 模拟宪法引擎开关落盘后广播事件
    mockState.active = true
    emitEffect()
    await nextTick()
    expect(captured!.enabled.value).toBe(true)
    expect(captured!.hints.value.some(h => h.tendency === '湿热倾向')).toBe(true)
    expect(mockState.deriveCalls).toBeGreaterThan(0)
  })

  it('关闭时常驻免责声明常量可读', async () => {
    mount(Host)
    await nextTick()
    expect(captured!.disclaimer).toContain('不构成医疗诊断或治疗建议')
  })
})

describe('四诊跳转意图', () => {
  it('set 后只被 consume 一次，随后归零', () => {
    resetFourDiagnosisFocus()
    expect(consumeFourDiagnosisFocus()).toBe(false)
    setFourDiagnosisFocus()
    expect(consumeFourDiagnosisFocus()).toBe(true)
    expect(consumeFourDiagnosisFocus()).toBe(false)
  })
})
