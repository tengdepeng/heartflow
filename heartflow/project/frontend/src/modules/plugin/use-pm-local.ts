// ============================================================
// 插件市场 · 用户本地导入与运行时启停接线
// 导入后默认关闭；启用才创建 iframe sandbox，禁用即移除。
// 权限检查唯一真相 = Pinia store 的 granted ∩ enabled（通过 resolver 注入运行时）。
// ============================================================

import { ref } from 'vue'
import type { PluginManifest, PluginPermission } from './types'
import {
  parsePluginFile,
  validateImportedPlugin,
  savePluginCode,
  loadPluginCode,
  deletePluginCode,
} from './runtime/local-import'
import {
  startPlugin,
  stopPlugin,
  stopAllPlugins,
  setPermissionResolver,
  emitToPlugin,
} from './runtime/plugin-runtime-manager'

interface LocalPluginBridge {
  installPlugin(manifest: PluginManifest): boolean
  uninstallPlugin(id: string): boolean
  toggle(id: string): void
}

interface RuntimeLike {
  manifest: PluginManifest
  enabled: boolean
  granted?: PluginPermission[]
}

export function usePmLocal(
  bridge: LocalPluginBridge,
  plugins: { value: RuntimeLike[] },
  togglePlugin: (p: RuntimeLike) => void,
) {
  const importMessage = ref('')

  /** 把 store 的权限状态注入运行时（唯一门控真相） */
  function installResolver(): void {
    setPermissionResolver((id: string, permission: PluginPermission) => {
      const rt = plugins.value.find(p => p.manifest?.meta?.id === id)
      if (!rt?.enabled) return false
      return (rt.granted ?? rt.manifest?.permissions ?? []).includes(permission)
    })
  }

  /** 导入本地单文件插件：校验 → 安装 → 存代码 → 立即关闭 */
  async function importFile(file: File): Promise<boolean> {
    importMessage.value = ''
    let text: string
    try {
      text = await file.text()
    } catch {
      importMessage.value = '读取文件失败'
      return false
    }
    const parsed = parsePluginFile(text)
    if (!parsed) {
      importMessage.value = '格式错误：文件头缺少 /* @hf-plugin { ... } */ 声明块'
      return false
    }
    const errors = validateImportedPlugin(parsed.manifest, parsed.code)
    if (errors.length) {
      importMessage.value = `校验失败：${errors.join('；')}`
      return false
    }
    const id = parsed.manifest.meta.id
    if (!bridge.installPlugin(parsed.manifest)) {
      importMessage.value = '安装失败：插件 ID 重复或 manifest 不合法'
      return false
    }
    savePluginCode(id, parsed.code)
    // 宪法：默认关。store.installPlugin 目前默认 enabled=true，导入后立刻关闭
    if (plugins.value.find(p => p.manifest?.meta?.id === id)?.enabled) bridge.toggle(id)
    importMessage.value = `已导入「${parsed.manifest.meta.name}」，默认关闭；启用后将在隔离沙箱中运行`
    return true
  }

  /** 启停联动：启用即启动 iframe，禁用即移除（代码终止） */
  async function onToggle(p: RuntimeLike): Promise<void> {
    const id = p.manifest.meta.id
    const wasEnabled = p.enabled
    togglePlugin(p)
    if (wasEnabled) {
      // 先派发再终止：stopPlugin 会清空该插件的 hook 订阅
      emitToPlugin('plugin:disabled', { pluginId: id })
      stopPlugin(id)
    } else {
      const code = loadPluginCode(id)
      if (code && await startPlugin(p.manifest, code)) {
        emitToPlugin('plugin:enabled', { pluginId: id })
      }
    }
  }

  function onUninstall(id: string): void {
    stopPlugin(id)
    deletePluginCode(id)
  }

  return { importMessage, importFile, installResolver, onToggle, onUninstall, stopAllPlugins }
}
