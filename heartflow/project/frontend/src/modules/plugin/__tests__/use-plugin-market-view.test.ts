// PluginMarket 视图逻辑簇抽出 — 功能守恒测试（bridge 注入，不直连 store）
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { usePmDocs } from '../use-pm-docs'
import { usePmSandbox } from '../use-pm-sandbox'
import { usePmMarket } from '../use-pm-market'

function pluginBridgeFixture() {
  const b: any = {
    capabilityDocs: vi.fn(() => ({ capabilities: [], permissions: [] })),
    sandboxRuntime: {
      snapshot: vi.fn(() => ({ totalSandboxes: 4, tierDistribution: { L0: 1, L1: 2, L2: 1 } })),
      startGuard: vi.fn(), enable: vi.fn(), disable: vi.fn(), install: vi.fn(), uninstall: vi.fn(),
    },
    marketplace: {
      count: vi.fn(() => 2),
      getCategories: vi.fn(() => [{ id: 'productivity', label: '效率' }]),
      search: vi.fn(() => []),
      getAll: vi.fn(() => [
        { manifest: { meta: { id: 'a', name: '插件A', category: 'productivity' } }, dependencies: [] },
        { manifest: { meta: { id: 'b', name: '插件B', category: 'tools' } }, dependencies: [{ pluginId: 'a', minVersion: '1.0' }] },
      ]),
      listUpdates: vi.fn(() => [{ pluginId: 'a', current: '1.0', latest: '1.1' }]),
      resolveDependencies: vi.fn(() => ({ resolved: true, installOrder: ['a'], conflicts: [], cycles: [] })),
    },
    installPlugin: vi.fn(() => true), toggle: vi.fn(), uninstallPlugin: vi.fn(),
    plugins: ref([{ manifest: { meta: { id: 'a' } }, enabled: true }]),
  }
  return b
}

describe('usePmDocs', () => {
  it('能力文档折叠/刷新与中文标签映射', () => {
    const b = pluginBridgeFixture()
    const d = usePmDocs(b as any)
    expect(d.docsCollapsed.value).toBe(false)
    d.refreshDocs()
    expect(b.capabilityDocs).toHaveBeenCalledTimes(2)
    expect(d.sandboxTierLabel('L0')).toBe('只读')
    expect(d.sandboxTierLabel('unknown')).toBe('unknown')
    expect(d.limitText({ maxMemoryMB: 64, maxAPICallsPerMinute: 10 })).toBe('64 MB · 10 次/分')
    expect(d.permissionLabel('network')).toBe('网络')
    expect(d.permissionLabel('zzz')).toBe('zzz')
  })
})

describe('usePmSandbox', () => {
  it('快照/占比/tier 标签，startGuard 同步已启用插件并刷新文档', () => {
    const b = pluginBridgeFixture()
    const refreshDocs = vi.fn()
    const s = usePmSandbox(b as any, b.plugins, refreshDocs)
    expect(s.sandboxSnapshot.value.totalSandboxes).toBe(4)
    expect(s.sandboxRatio('L1')).toBe(50)
    expect(s.sandboxRatio('L2')).toBe(25)
    expect(s.tierLabelMX('L2')).toBe('完全沙箱')
    s.startGuard()
    expect(b.sandboxRuntime.startGuard).toHaveBeenCalled()
    expect(b.sandboxRuntime.enable).toHaveBeenCalledWith(undefined)
    expect(s.sandboxSnapshot.value.totalSandboxes).toBe(4)
    expect(refreshDocs).toHaveBeenCalled()
  })

  it('沙箱占比总量为 0 时回退 0', () => {
    const b = pluginBridgeFixture()
    b.sandboxRuntime.snapshot = vi.fn(() => ({ totalSandboxes: 0, tierDistribution: {} }))
    const s = usePmSandbox(b as any, b.plugins, vi.fn())
    expect(s.sandboxRatio('L0')).toBe(0)
  })
})

describe('usePmMarket', () => {
  it('市场筛选：关键词+分类、下载量格式、依赖缺口', () => {
    const b = pluginBridgeFixture()
    const m = usePmMarket(b as any, { refreshSandbox: vi.fn(), refreshDocs: vi.fn() } as any)
    expect(m.catalogTotal.value).toBe(2)
    expect(m.availablePlugins.value).toHaveLength(2)
    m.selectedCategory.value = 'productivity' as any
    expect(m.availablePlugins.value).toHaveLength(1)
    m.selectedCategory.value = null
    m.searchQuery.value = '插件B'
    b.marketplace.search = vi.fn(() => [{ meta: { id: 'b' } }])
    expect(m.availablePlugins.value.map(e => e.manifest.meta.id)).toEqual(['b'])
    expect(m.formatDownload(999)).toBe('999')
    expect(m.formatDownload(1500)).toBe('1.5k')
    expect(m.formatDownload(20000)).toBe('2.0w')
    expect(m.isInstalled('a')).toBe(true)
    expect(m.missingDeps(m.availablePlugins.value[0])).toHaveLength(0)
    expect(m.depName('a')).toBe('插件A')
    expect(m.updateCount.value).toBe(1)
  })

  it('安装：依赖不满足或冲突中止，不落盘', () => {
    const b = pluginBridgeFixture()
    const m = usePmMarket(b as any, { refreshSandbox: vi.fn(), refreshDocs: vi.fn() } as any)
    const entry = m.availablePlugins.value[1] // b 依赖 a（已装）
    b.marketplace.resolveDependencies = vi.fn(() => ({ resolved: false, installOrder: [], conflicts: ['x'], cycles: [] }))
    ;(globalThis as any).alert = vi.fn()
    const alertSpy = vi.spyOn(globalThis, 'alert')
    m.install(entry)
    expect(b.installPlugin).not.toHaveBeenCalled()
    expect(alertSpy).toHaveBeenCalled()
    alertSpy.mockRestore()
  })

  it('启停/卸载同步沙箱，tier 标签', () => {
    const b = pluginBridgeFixture()
    const refreshSandbox = vi.fn()
    const refreshDocs = vi.fn()
    const m = usePmMarket(b as any, { refreshSandbox, refreshDocs } as any)
    m.togglePlugin(b.plugins.value[0] as any)
    expect(b.sandboxRuntime.disable).toHaveBeenCalledWith('a')
    expect(refreshDocs).toHaveBeenCalled()
    ;(globalThis as any).confirm = vi.fn(() => true)
    m.uninstall('a')
    expect(b.sandboxRuntime.uninstall).toHaveBeenCalledWith('a')
    expect(refreshSandbox).toHaveBeenCalled()
    expect(m.tierLabel('official')).toBe('官方')
  })
})
