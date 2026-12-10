// ============================================================
// 陪伴精灵面板单测（INCR-488）
// 二级深度 __tests__/ → mock 路径 ../../engine/storage + ../../stores/advisor
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { mockWitnessAll, mockOnTap } = vi.hoisted(() => ({
  mockWitnessAll: vi.fn(),
  mockOnTap: vi.fn(),
}))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: <T>(_k: string, def: T): T => def,
    setKV: vi.fn(),
  },
  storageVersion: { value: 0 },
}))

vi.mock('../../stores/advisor', () => ({
  // advisors 必填：useDesktopCarrierSrc → useCompanionCarrier 读 advisors().find
  useAdvisorStore: () => ({ witnessAll: mockWitnessAll, onTap: mockOnTap, advisors: [] }),
}))

import DesktopCompanionPanel from '../DesktopCompanionPanel.vue'
import { useDesktopCompanion } from '../../modules/desktop-companion'
import { TAP_LINES } from '../../modules/companion/tap-feedback'

describe('DesktopCompanionPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockWitnessAll.mockClear()
    mockOnTap.mockClear()
    // useDesktopCompanion 是模块级单例，用例间必须重置，避免领养态串味
    useDesktopCompanion().reloadCompanionState()
  })

  it('未领养时显示领养流程与三种形态', () => {
    const w = mount(DesktopCompanionPanel)
    expect(w.text()).toContain('陪伴精灵')
    expect(w.text()).toContain('领养')
    expect(w.findAll('.dcp-form').length).toBe(3)
  })

  it('空名字时领养按钮禁用', () => {
    const w = mount(DesktopCompanionPanel)
    const btn = w.find('.dcp-adopt-btn')
    expect((btn.element as HTMLButtonElement).disabled).toBe(true)
  })

  it('领养后可选择六种气质并即时生效', async () => {
    const w = mount(DesktopCompanionPanel)
    await w.find('.dcp-name-input').setValue('小灯')
    await w.find('.dcp-adopt-btn').trigger('click')
    const buttons = w.findAll('.dcp-temper-btn')
    expect(buttons.length).toBe(6)
    await buttons[4].trigger('click') // 毒舌
    expect(buttons[4].classes()).toContain('active')
    expect(w.find('.dcp-pet .cs-img').attributes('src')).toBe('/companion/linxiaoman.png')
  })

  it('领养后展示养成界面，喂食联动幕僚见证', async () => {
    const w = mount(DesktopCompanionPanel)
    await w.find('.dcp-name-input').setValue('小灯')
    await w.find('.dcp-adopt-btn').trigger('click')
    expect(w.text()).toContain('小灯')
    expect(w.findAll('.dcp-act').length).toBeGreaterThanOrEqual(3)

    const feedBtn = w.findAll('.dcp-act').find((b) => b.text().includes('喂食'))!
    await feedBtn.trigger('click')
    expect(mockWitnessAll).toHaveBeenCalledWith('companion_interact')
  })

  it('P3 表现层并入：点立绘走共享 TAP_LINES 台词轮换，连点不同句，气质同源', async () => {
    const w = mount(DesktopCompanionPanel)
    await w.find('.dcp-name-input').setValue('小灯')
    await w.find('.dcp-adopt-btn').trigger('click')
    // 选毒舌气质：气泡台词与动作都按该档，验证气质同源（不再固定「我在呢」）
    const buttons = w.findAll('.dcp-temper-btn')
    await buttons[4].trigger('click') // snarky

    const sprite = w.find('.dcp-pet .cs-root')
    await sprite.trigger('click')
    const first = w.find('.cs-bubble').text()
    expect(TAP_LINES.snarky).toContain(first)
    expect(first).not.toContain('我在呢') // 固定台词覆盖已移除
    expect(mockOnTap).toHaveBeenCalled()

    // 连点第二下：seq 递增取下一句，证明走的是共享层轮换而非静态文案
    await sprite.trigger('click')
    const second = w.find('.cs-bubble').text()
    expect(TAP_LINES.snarky).toContain(second)
    expect(second).not.toBe(first)
  })
})
