// 插件市场 · 市场筛选 + 安装/启停/更新/卸载簇
// 依赖 sandbox 簇的 refreshSandbox 与 docs 簇的 refreshDocs 以参数注入，保留原调用序。
import { computed, ref } from 'vue'
import { askConfirm } from '../../composables/useConfirm'
import { showToast } from '../toast'
import type { PluginManifest, PluginTier } from './types'
import type { MarketplaceEntry, PluginCategoryId } from './plugin-registry'
import type { MarketplaceUpdate } from '../../resonance/bridges/plugin'
import type { PluginDependency } from './plugin-marketplace'

export function usePmMarket(pluginBridge: any, deps: { refreshSandbox: () => void; refreshDocs: () => void }) {
  const { refreshSandbox, refreshDocs } = deps
  const marketplace = pluginBridge.marketplace
  const plugins = pluginBridge.plugins

  const catalogTotal = computed(() => marketplace.count())
  const categories = computed(() => marketplace.getCategories())
  const searchQuery = ref('')
  const selectedCategory = ref<PluginCategoryId | null>(null)

  const availablePlugins = computed<MarketplaceEntry[]>(() => {
    const allEntries = marketplace.getAll() as MarketplaceEntry[]
    const kw = searchQuery.value.trim()
    // 有关键词时按 marketplace.search() 的相关性顺序映射（不再用 Set 丢序）；无关键词保持原序
    const ordered = kw
      ? (marketplace.search(searchQuery.value) as PluginManifest[])
          .map(m => allEntries.find(e => e.manifest.meta.id === m.meta.id))
          .filter((e): e is MarketplaceEntry => Boolean(e))
      : allEntries
    return ordered.filter(e =>
      !selectedCategory.value || e.manifest.meta.category === selectedCategory.value,
    )
  })

  function isInstalled(id: string): boolean {
    return plugins.value.some((p: any) => p.manifest.meta.id === id)
  }

  const updates = computed(() => marketplace.listUpdates())
  const updateCount = computed(() => updates.value.length)

  function depsOf(entry: MarketplaceEntry): PluginDependency[] {
    return entry.dependencies ?? []
  }
  function missingDeps(entry: MarketplaceEntry): PluginDependency[] {
    return depsOf(entry).filter(d => !isInstalled(d.pluginId) && !d.optional)
  }
  function depName(id: string): string {
    const entry = marketplace.getAll().find((e: MarketplaceEntry) => e.manifest.meta.id === id)
    return entry?.manifest.meta.name ?? id
  }

  function animateInstalled(pluginId: string) {
    const card = document.querySelector(`[data-plugin-id="${pluginId}"]`)
    if (card) {
      card.classList.add('installed-anim')
      setTimeout(() => card.classList.remove('installed-anim'), 600)
    }
  }

  async function install(entry: MarketplaceEntry) {
    const id = entry.manifest.meta.id
    const resolution = marketplace.resolveDependencies(id)
    const missing = missingDeps(entry)

    if (!resolution.resolved || missing.length > 0) {
      const reasons: string[] = []
      if (missing.length) {
        reasons.push(`缺失依赖：${missing.map(d => `${depName(d.pluginId)} ${d.minVersion}`).join('、')}`)
      }
      if (resolution.conflicts.length) reasons.push('存在依赖版本冲突')
      if (resolution.cycles.length) reasons.push('存在循环依赖')
      showToast(`无法安装「${entry.manifest.meta.name}」：` + (reasons.join('；') || '依赖解析失败'), 'error')
      return
    }

    const toInstall = resolution.installOrder.filter((p: string) => !isInstalled(p))
    if (toInstall.length > 1) {
      const plan = toInstall.map((p: string) => {
        const isSelf = p === id
        return ` · ${depName(p)}${isSelf ? '（本次安装）' : ''}`
      }).join('\n')
      if (!(await askConfirm(`将按顺序安装依赖并安装「${entry.manifest.meta.name}」：\n${plan}\n\n是否继续？`))) return
    }

    for (const pid of toInstall) {
      const e = marketplace.getAll().find((item: MarketplaceEntry) => item.manifest.meta.id === pid)
      if (!e) continue
      if (!pluginBridge.installPlugin(e.manifest)) {
        showToast(`安装失败：${depName(pid)}`, 'error')
        return
      }
      pluginBridge.sandboxRuntime.install(e.manifest)
    }
    refreshSandbox()
    animateInstalled(id)
  }

  function togglePlugin(p: { manifest: { meta: { id: string } }; enabled: boolean }) {
    pluginBridge.toggle(p.manifest.meta.id)
    if (p.enabled) pluginBridge.sandboxRuntime.disable(p.manifest.meta.id)
    else pluginBridge.sandboxRuntime.enable(p.manifest.meta.id)
    refreshSandbox()
    refreshDocs()
  }

  function updatePlugin(u: MarketplaceUpdate) {
    const entry = marketplace.getAll().find((e: MarketplaceEntry) => e.manifest.meta.id === u.pluginId)
    if (!entry) return
    if (pluginBridge.installPlugin(entry.manifest)) {
      pluginBridge.sandboxRuntime.enable(u.pluginId)
      refreshSandbox()
      animateInstalled(u.pluginId)
    }
  }

  async function updateAll() {
    const n = updates.value.length
    if (n === 0) return
    if (!(await askConfirm(`将安装 ${n} 个可用更新，是否继续？`))) return
    let ok = 0
    for (const u of updates.value) {
      const entry = marketplace.getAll().find((e: MarketplaceEntry) => e.manifest.meta.id === u.pluginId)
      if (entry && pluginBridge.installPlugin(entry.manifest)) {
        pluginBridge.sandboxRuntime.enable(u.pluginId)
        ok++
      }
    }
    refreshSandbox()
    if (ok > 0) showToast(`已更新 ${ok} 个插件`)
  }

  async function uninstall(id: string) {
    if (await askConfirm('确定要卸载此插件吗？卸载后数据不受影响。', { danger: true })) {
      pluginBridge.uninstallPlugin(id)
      pluginBridge.sandboxRuntime.uninstall(id)
      refreshSandbox()
    }
  }

  function tierLabel(t: PluginTier): string {
    const map: Record<PluginTier, string> = { official: '官方', community: '社区', experimental: '实验' }
    return map[t] ?? t
  }

  return {
    marketplace, catalogTotal, categories, searchQuery, selectedCategory, availablePlugins,
    isInstalled, updates, updateCount,
    depsOf, missingDeps, depName, animateInstalled,
    install, togglePlugin, updatePlugin, updateAll, uninstall, tierLabel,
  }
}
