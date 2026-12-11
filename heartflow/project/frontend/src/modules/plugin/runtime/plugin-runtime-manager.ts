// ============================================================
// 插件运行时 · 生命周期管理器
// 启用 → 创建 iframe sandbox；禁用/卸载 → 移除 iframe（代码立即终止）
// 权限门控唯一真相：usePluginStore 的 granted ∩ enabled
// ============================================================

import type { PluginManifest, PluginPermission } from '../types'
import type { IframeHost } from './types'
import { createIframeHost } from './iframe-host'
import { createApiBroker, pluginKeyPrefix } from './api-broker'
import { getKV, setKV } from '../../../engine/storage/kv'
import { invokePluginCapability } from '../capability-registry'

/** 运行时句柄集合（与 store 的 enabled 状态保持同步） */
const hosts = new Map<string, IframeHost>()
/** 已声明 hook → 插件 ID 索引（事件派发用） */
const hookIndex = new Map<string, Set<string>>()
/** 运行时错误回调 */
let errorReporter: ((pluginId: string, message: string) => void) | null = null
/** 权限唯一真相解析器：由宿主（Pinia store）注入，运行时不再自建镜像 */
type PermissionResolver = (pluginId: string, permission: PluginPermission) => boolean
let resolvePermission: PermissionResolver | null = null

export function setRuntimeErrorReporter(fn: (pluginId: string, message: string) => void): void {
  errorReporter = fn
}

/** 注入 store 权限解析器（唯一门控真相） */
export function setPermissionResolver(fn: PermissionResolver): void {
  resolvePermission = fn
}

export function isRunning(pluginId: string): boolean {
  return hosts.has(pluginId)
}

/** 启动插件：创建受限 iframe + 白名单 API 桥 */
export async function startPlugin(manifest: PluginManifest, code: string): Promise<boolean> {
  const id = manifest.meta.id
  if (hosts.has(id)) return true
  const host = createIframeHost({
    pluginId: id,
    code,
    allowedEvents: manifest.hooks ?? [],
    onError: message => errorReporter?.(id, message),
    requestHandler: createApiBroker({
      pluginId: id,
      hasPermission: permission => resolvePermission?.(id, permission) ?? false,
      getKV,
      setKV,
      invokeCapability: (pluginId, capabilityId, args) =>
        invokePluginCapability(pluginId, capabilityId, args as Record<string, unknown>),
    }),
  })
  hosts.set(id, host)
  try {
    await host.ready
    for (const event of manifest.hooks ?? []) {
      if (!hookIndex.has(event)) hookIndex.set(event, new Set())
      hookIndex.get(event)!.add(id)
    }
    return true
  } catch {
    host.destroy()
    hosts.delete(id)
    return false
  }
}

/** 禁用/卸载：移除 iframe，插件代码随即终止 */
export function stopPlugin(pluginId: string): boolean {
  const host = hosts.get(pluginId)
  if (!host) return false
  host.destroy()
  hosts.delete(pluginId)
  for (const ids of hookIndex.values()) ids.delete(pluginId)
  return true
}

/** 宿主事件派发（只发给声明过该 hook 的插件） */
export function emitToPlugin(event: string, payload: unknown = null): void {
  for (const id of hookIndex.get(event) ?? []) {
    hosts.get(id)?.sendEvent(event, payload)
  }
}

/** 停止全部插件（应用退出 / 测试清理） */
export function stopAllPlugins(): void {
  for (const id of [...hosts.keys()]) stopPlugin(id)
}

/** 仅测试用：清空运行时状态 */
export function __resetRuntimeManager(): void {
  stopAllPlugins()
  hookIndex.clear()
  errorReporter = null
}

export { pluginKeyPrefix }
