// 插件市场 · 能力 API 文档簇（从真实常量派生的开发指南数据源）
import { ref } from 'vue'
import type { CapabilityApiDocs } from './capability-docs'

export function usePmDocs(pluginBridge: any) {
  const capabilityDocs = ref<CapabilityApiDocs>(pluginBridge.capabilityDocs())
  const docsCollapsed = ref(false)

  /** 能力启用/授权状态变化后实时更新「可用能力」 */
  function refreshDocs() {
    capabilityDocs.value = pluginBridge.capabilityDocs()
  }

  function sandboxTierLabel(tier: string): string {
    const map: Record<string, string> = { L0: '只读', L1: '受限', L2: '完全' }
    return map[tier] ?? tier
  }

  function limitText(limit: { maxMemoryMB: number; maxAPICallsPerMinute: number }): string {
    return `${limit.maxMemoryMB} MB · ${limit.maxAPICallsPerMinute} 次/分`
  }

  function permissionLabel(perm: string): string {
    const m: Record<string, string> = {
      'read:current': '读当前上下文',
      'read:history': '读历史',
      'write:data': '写数据',
      'export:data': '导出',
      network: '网络',
      filesystem: '文件系统',
      read_sessions: '读会话',
      read_notes: '读笔记',
    }
    return m[perm] ?? perm
  }

  return {
    capabilityDocs, docsCollapsed, refreshDocs,
    sandboxTierLabel, limitText, permissionLabel,
  }
}
