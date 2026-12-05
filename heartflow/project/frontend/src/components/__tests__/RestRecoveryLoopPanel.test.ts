// ============================================================
// 息壤 · 恢复闭环面板测试（真挂载，验证 ref 模板访问与开关交互）
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const kvStore: Record<string, any> = {}
vi.mock('../../engine/storage/kv', () => ({
  getKV: (key: string, defaultVal: any) => {
    const val = kvStore[key]
    return val !== undefined ? val : defaultVal
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
}))

import RestRecoveryLoopPanel from '../RestRecoveryLoopPanel.vue'

const routerLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }

describe('RestRecoveryLoopPanel', () => {
  beforeEach(() => { for (const k of Object.keys(kvStore)) delete kvStore[k] })

  it('默认关闭时显示开启提示，不显示分析内容', () => {
    const w = mount(RestRecoveryLoopPanel, { global: { stubs: { 'router-link': routerLinkStub } } })
    expect(w.text()).toContain('默认关闭，不影响原有功能')
    expect(w.text()).not.toContain('综合恢复度')
    expect(w.find('.rrl-toggle').attributes('aria-checked')).toBe('false')
  })

  it('点击开关后开启并触发展开分析', async () => {
    const w = mount(RestRecoveryLoopPanel, { global: { stubs: { 'router-link': routerLinkStub } } })
    await w.find('.rrl-toggle').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('.rrl-toggle').attributes('aria-checked')).toBe('true')
    expect(w.text()).toContain('综合恢复度')
    expect(w.text()).toContain('重新分析')
    expect(kvStore['hf:rest:recovery-loop-on']).toBe('true')
  })

  it('在无数据时 summary 提示先记录', async () => {
    const w = mount(RestRecoveryLoopPanel, { global: { stubs: { 'router-link': routerLinkStub } } })
    await w.find('.rrl-toggle').trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('还没有足够数据')
  })

  it('有工作日志数据时渲染四维度条与建议', async () => {
    kvStore['worklog:entries'] = [
      { createdAt: new Date().toISOString(), mood: 'tired' },
      { createdAt: new Date().toISOString(), mood: 'tired' },
    ]
    const w = mount(RestRecoveryLoopPanel, { global: { stubs: { 'router-link': routerLinkStub } } })
    await w.find('.rrl-toggle').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.rrl-dim').length).toBe(4)
    expect(w.text()).toContain('精力余量')
    expect(w.text()).toContain('情绪余量')
    expect(w.text()).toContain('睡眠恢复')
    expect(w.text()).toContain('数字节奏')
    expect(w.find('.rrl-sug-link').exists()).toBe(true)
  })

  it('重新分析按钮可触发刷新不报错', async () => {
    const w = mount(RestRecoveryLoopPanel, { global: { stubs: { 'router-link': routerLinkStub } } })
    await w.find('.rrl-toggle').trigger('click')
    await w.vm.$nextTick()
    await w.find('.rrl-btn').trigger('click')
    await w.vm.$nextTick()
    expect(w.text()).toContain('综合恢复度')
  })
})
