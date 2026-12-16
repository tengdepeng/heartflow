// ============================================================
// 插件更新策略面板测试（plugin · usePluginMarketplace）
// 策略配置 / 批量更新 / UI 交互
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

const POLICY_KEY = 'hf:plugin:policy'
const UPDATES_KEY = 'hf:plugin:updates'

async function mountPanel(kv: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: kv,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const mod = await import('../PluginUpdatePolicyPanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('PluginUpdatePolicyPanel 插件更新策略', () => {
  it('渲染标题、策略概览、空状态', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('更新策略')
    expect(wrapper.text()).toContain('手动')
    expect(wrapper.text()).toContain('当前无更新记录')
    // 4 个策略概览 stat（用共享 hf-stat class）
    expect(wrapper.findAll('.hf-stat').length).toBe(4)
  })

  it('渲染已有策略（自动 + 次版本允许 + 已装插件前备份关闭）', async () => {
    const policy = JSON.stringify({
      autoUpdate: true,
      allowedTypes: ['patch', 'minor'],
      backupBeforeUpdate: false,
      checkInterval: 24,
      lastCheckAt: '2026-08-20T10:00:00.000Z',
    })
    const updates = JSON.stringify([
      { id: 'u1', pluginId: 'p1', fromVersion: '1.0.0', toVersion: '1.1.0', type: 'minor', description: '', changelog: [], breaking: false, publishedAt: '', installed: false },
    ])
    const wrapper = await mountPanel({ [POLICY_KEY]: policy, [UPDATES_KEY]: updates })
    expect(wrapper.text()).toContain('自动')
    expect(wrapper.text()).toContain('待更新')
    expect(wrapper.text()).toContain('p1')
    expect(wrapper.text()).toContain('未开')
  })

  it('批量安装后 UI 显示 "待更新 0"', async () => {
    const policy = JSON.stringify({
      autoUpdate: false,
      allowedTypes: ['patch', 'minor', 'major'],
      backupBeforeUpdate: true,
      checkInterval: 24,
      lastCheckAt: null,
    })
    const updates = JSON.stringify([
      { id: 'u1', pluginId: 'p1', fromVersion: '1.0.0', toVersion: '1.1.0', type: 'patch', description: '', changelog: [], breaking: false, publishedAt: '', installed: false },
    ])
    const wrapper = await mountPanel({ [POLICY_KEY]: policy, [UPDATES_KEY]: updates })

    expect(wrapper.text()).toContain('批量安装（1 项）')

    const btn = wrapper.findAll('button').find((b: any) => b.text().includes('批量安装'))!
    await btn.trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('批量安装（0 项）')
  })

  it('策略类型切换后 chip 样式变化（is-on class）', async () => {
    const policy = JSON.stringify({
      autoUpdate: false,
      allowedTypes: ['patch'],
      backupBeforeUpdate: true,
      checkInterval: 24,
      lastCheckAt: null,
    })
    const wrapper = await mountPanel({ [POLICY_KEY]: policy })
    const chips = wrapper.findAll('button.hf-chip')
    expect(chips[0].classes()).toContain('is-on')
    expect(chips[1].classes()).not.toContain('is-on')
    expect(chips[2].classes()).not.toContain('is-on')

    await chips[1].trigger('click')
    await wrapper.vm.$nextTick()
    expect(chips[0].classes()).toContain('is-on')
    expect(chips[1].classes()).toContain('is-on')
  })

  it('破坏性 major 更新在策略不允许 major 时禁用安装按钮', async () => {
    const policy = JSON.stringify({
      autoUpdate: false,
      allowedTypes: ['patch', 'minor'],
      backupBeforeUpdate: true,
      checkInterval: 24,
      lastCheckAt: null,
    })
    const updates = JSON.stringify([
      { id: 'u1', pluginId: 'p1', fromVersion: '2.0.0', toVersion: '3.0.0', type: 'major', description: '', changelog: [], breaking: true, publishedAt: '', installed: false },
    ])
    const wrapper = await mountPanel({ [POLICY_KEY]: policy, [UPDATES_KEY]: updates })
    // 共享小尺寸按钮 class
    const installBtns = wrapper.findAll('button.hf-btn.hf-btn--sm')
    expect(installBtns.length).toBe(1)
    expect(installBtns[0].attributes('disabled')).toBeDefined()
  })

  it('检查类型 class 渲染正确', async () => {
    const updates = JSON.stringify([
      { id: 'u1', pluginId: 'p1', fromVersion: '1.0.0', toVersion: '1.0.1', type: 'patch', description: '', changelog: [], breaking: false, publishedAt: '', installed: false },
      { id: 'u2', pluginId: 'p2', fromVersion: '2.0.0', toVersion: '3.0.0', type: 'major', description: '', changelog: [], breaking: true, publishedAt: '', installed: false },
    ])
    const wrapper = await mountPanel({ [UPDATES_KEY]: updates })
    const badges = wrapper.findAll('.pup-badge')
    expect(badges[0].classes()).toContain('type-patch')
    expect(badges[1].classes()).toContain('type-major')
    const breakingBadge = wrapper.findAll('.pup-badge').find((b: any) => b.classes().includes('type-breaking'))
    expect(breakingBadge).toBeTruthy()
  })
})
