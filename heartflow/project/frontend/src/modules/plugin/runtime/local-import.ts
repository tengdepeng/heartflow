// ============================================================
// 插件运行时 · 用户本地导入
// 格式：单文件 JS，文件头带 /* @hf-plugin { ...manifest json... } */ 声明块，
//       其余部分为插件代码（在 iframe sandbox 内同步执行）。
// 不联网、不自动发现、不自动运行；导入后默认关闭。
// ============================================================

import type { PluginManifest } from '../types'
import { validatePluginManifest } from '../manifest-validator'
import { getKV, setKV } from '../../../engine/storage/kv'
import { pluginKeyPrefix } from './api-broker'

/** 从文件文本解析 manifest 声明与代码 */
export function parsePluginFile(text: string): { manifest: PluginManifest; code: string } | null {
  const match = text.match(/\/\*\s*@hf-plugin\s*([\s\S]*?)\s*\*\//)
  if (!match || match.index === undefined) return null
  let manifest: unknown
  try {
    manifest = JSON.parse(match[1])
  } catch {
    return null
  }
  const code = text.slice(match.index + match[0].length).trim()
  return { manifest: manifest as PluginManifest, code }
}

/** 导入期校验：复用注册表校验器，并加社区插件与代码非空约束 */
export function validateImportedPlugin(manifest: unknown, code: string): string[] {
  const errors = validatePluginManifest(manifest)
    .filter(i => i.severity === 'error')
    .map(i => `${i.field}: ${i.message}`)
  const tier = (manifest as { meta?: { tier?: string } } | null)?.meta?.tier
  if (tier !== 'community') errors.push('meta.tier: 用户导入插件必须为 community')
  if (!code.trim()) errors.push('code: 插件代码不能为空')
  return errors
}

/** 插件代码持久化（与 manifest 注册表分离，卸载时一并删除） */
export function savePluginCode(pluginId: string, code: string): void {
  setKV(pluginKeyPrefix(pluginId) + 'code', code)
}

export function loadPluginCode(pluginId: string): string {
  return getKV<string>(pluginKeyPrefix(pluginId) + 'code', '')
}

export function deletePluginCode(pluginId: string): void {
  setKV(pluginKeyPrefix(pluginId) + 'code', '')
}
