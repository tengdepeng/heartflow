// 首次体验引导 · 纯逻辑与组件测试
// 宪法第二条：总开关默认关、一次展示持久化、勾选才写 KV、跳过零强制。
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
})

async function loadModule() {
  return import('../home-onboarding')
}

describe('home-onboarding · 纯逻辑', () => {
  it('总开关默认关；shouldShowOnboarding 仅开且未展示时为真', async () => {
    const m = await loadModule()
    expect(m.shouldShowOnboarding(false, false)).toBe(false)
    expect(m.shouldShowOnboarding(true, true)).toBe(false)
    expect(m.shouldShowOnboarding(true, false)).toBe(true)
  })

  it('三个推荐项默认关，全部通过写 KV 开启（零强制：不勾选就不写）', async () => {
    const m = await loadModule()
    expect(m.ONBOARDING_ITEMS.map(i => i.key)).toEqual(['garden', 'seed-cycle', 'positive-feedback'])
    expect(m.applyOnboardingChoices([])).toEqual([])
    const applied = m.applyOnboardingChoices(['garden', 'positive-feedback'])
    expect(applied).toEqual(['garden', 'positive-feedback'])
    const { storage } = await import('../../../engine/storage')
    expect(storage.getKV('ui:focus-garden-plant-custom', false)).toBe(true)
    expect(storage.getKV('ui:positive-feedback', false)).toBe(true)
    // 没勾选的种子闭环保持默认关
    expect(storage.getKV('ui:garden-seed-cycle-on', false)).toBe(false)
  })

  it('markOnboardingShown 持久化，重开开关会重置展示标记', async () => {
    const m = await loadModule()
    m.markOnboardingShown()
    const { storage } = await import('../../../engine/storage')
    expect(storage.getKV('ui:home-onboarding-shown', false)).toBe(true)

    const ctrl = m.useHomeOnboarding()
    ctrl.setEnabled(true)
    expect(storage.getKV('ui:home-onboarding-on', false)).toBe(true)
    expect(storage.getKV('ui:home-onboarding-shown', true)).toBe(false)
  })
})

describe('HomeOnboarding · 组件', () => {
  it('总开关关时零 DOM（Teleport 不渲染任何引导节点）', async () => {
    const { default: HomeOnboarding } = await import('../../../components/HomeOnboarding.vue')
    const wrapper = mount(HomeOnboarding, { attachTo: document.body })
    await flushPromises()
    expect(document.querySelector('[data-testid="hf-onboard"]')).toBeNull()
    wrapper.unmount()
  })

  it('开启后首进展示一次；跳过不开任何增强项', async () => {
    const m = await loadModule()
    const { default: HomeOnboarding } = await import('../../../components/HomeOnboarding.vue')
    m.useHomeOnboarding().setEnabled(true)
    const wrapper = mount(HomeOnboarding, { attachTo: document.body })
    await flushPromises()
    expect(document.querySelector('[data-testid="hf-onboard"]')).not.toBeNull()

    ;(document.querySelector('[data-testid="hf-onboard-skip"]') as HTMLButtonElement).click()
    await flushPromises()
    const { storage } = await import('../../../engine/storage')
    expect(storage.getKV('ui:home-onboarding-shown', false)).toBe(true)
    expect(storage.getKV('ui:focus-garden-plant-custom', false)).toBe(false)
    expect(storage.getKV('ui:garden-seed-cycle-on', false)).toBe(false)
    expect(storage.getKV('ui:positive-feedback', false)).toBe(false)
    expect(document.querySelector('[data-testid="hf-onboard"]')).toBeNull()
    wrapper.unmount()
  })

  it('勾选后「开启所选」逐项写 KV 并消费引导', async () => {
    const m = await loadModule()
    const { default: HomeOnboarding } = await import('../../../components/HomeOnboarding.vue')
    m.useHomeOnboarding().setEnabled(true)
    const wrapper = mount(HomeOnboarding, { attachTo: document.body })
    await flushPromises()

    const check = document.querySelector('[data-testid="hf-onboard-check-garden"]') as HTMLInputElement
    check.checked = true
    check.dispatchEvent(new Event('change'))
    await flushPromises()
    ;(document.querySelector('[data-testid="hf-onboard-apply"]') as HTMLButtonElement).click()
    await flushPromises()

    const { storage } = await import('../../../engine/storage')
    expect(storage.getKV('ui:focus-garden-plant-custom', false)).toBe(true)
    expect(storage.getKV('ui:home-onboarding-shown', false)).toBe(true)
    expect(document.querySelector('[data-testid="hf-onboard"]')).toBeNull()
    wrapper.unmount()
  })
})
