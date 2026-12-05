// ============================================================
// Stores 入口 · 测试
// 验证所有 store 导出
// ============================================================

import { describe, expect, it, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

describe('stores 入口', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../engine/storage/core')
    invalidateCache()
  })

  it('导出所有 store 名称', async () => {
    const stores = await import('../index')
    expect(typeof stores.useTimerStore).toBe('function')
    expect(typeof stores.useConfigStore).toBe('function')
    expect(typeof stores.useConstitutionStore).toBe('function')
    expect(typeof stores.useStyleStore).toBe('function')
    expect(typeof stores.usePluginStore).toBe('function')
    expect(typeof stores.useRuntimeStore).toBe('function')
    expect(typeof stores.useAdvisorStore).toBe('function')
    expect(typeof stores.useTagsStore).toBe('function')
  })

  it('useTimerStore 创建后返回预期状态', async () => {
    const stores = await import('../index')
    const timer = stores.useTimerStore()
    expect(timer.session).toBeDefined()
    expect(timer.session.status).toBe('idle')
    expect(timer.isIdle).toBe(true)
  })

  it('useConfigStore 创建后返回默认配置', async () => {
    const stores = await import('../index')
    const config = stores.useConfigStore()
    expect(config.config).toBeDefined()
    expect(config.config.theme).toBe('dark')
  })

  it('useConfigStore · appBrandIcon 默认 null，updateAppBrandIcon 写入并持久化', async () => {
    const stores = await import('../index')
    const config = stores.useConfigStore()
    expect(config.config.appBrandIcon).toBeNull()
    config.updateAppBrandIcon('data:image/png;base64,AAA')
    expect(config.config.appBrandIcon).toBe('data:image/png;base64,AAA')
    await flushPromises()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    const raw = (globalThis as any).localStorage.getItem('heartflow:storage')
    expect(raw).toContain('"appBrandIcon":"data:image/png;base64,AAA"')
    config.updateAppBrandIcon(null)
    expect(config.config.appBrandIcon).toBeNull()
    await flushPromises()
    await core.flushStorage()
    const raw2 = (globalThis as any).localStorage.getItem('heartflow:storage')
    expect(raw2).toContain('"appBrandIcon":null')
  })

  it('useConfigStore · 品牌名/标语默认 null，空白回退 null 且持久化', async () => {
    const stores = await import('../index')
    const config = stores.useConfigStore()
    expect(config.config.appBrandName).toBeNull()
    expect(config.config.appBrandSlogan).toBeNull()
    config.updateAppBrandName('  我的工坊  ')
    config.updateAppBrandSlogan('  夜灯长明  ')
    expect(config.config.appBrandName).toBe('我的工坊')
    expect(config.config.appBrandSlogan).toBe('夜灯长明')
    await flushPromises()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    const raw = (globalThis as any).localStorage.getItem('heartflow:storage')
    expect(raw).toContain('"appBrandName":"我的工坊"')
    expect(raw).toContain('"appBrandSlogan":"夜灯长明"')
    config.updateAppBrandName('   ')
    config.updateAppBrandSlogan(null)
    expect(config.config.appBrandName).toBeNull()
    expect(config.config.appBrandSlogan).toBeNull()
  })

  it('useRuntimeStore 创建后返回预期状态', async () => {
    const stores = await import('../index')
    const runtime = stores.useRuntimeStore()
    expect(runtime.isSanctuaryActive).toBeDefined()
    expect(runtime.isSanctuaryActive).toBe(false)
  })

  it('useConstitutionStore 创建后不报错', async () => {
    const stores = await import('../index')
    const constit = stores.useConstitutionStore()
    expect(constit).toBeDefined()
  })

  it('useStyleStore 创建后不报错', async () => {
    const stores = await import('../index')
    const style = stores.useStyleStore()
    expect(style).toBeDefined()
  })

  it('usePluginStore 创建后不报错', async () => {
    const stores = await import('../index')
    const plugin = stores.usePluginStore()
    expect(plugin).toBeDefined()
  })
})