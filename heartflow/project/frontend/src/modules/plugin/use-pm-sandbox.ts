// 插件市场 · 沙箱运行状态簇（守卫轮询 / 快照 / 占比）
// 生命周期（onMounted 启守卫、onUnmounted 清 timer）由视图保留调用序；本簇只暴露纯动作。
import { ref, type Ref } from 'vue'
import type { SandboxTier } from './sandbox/types'

export const SANDBOX_TIER_LABEL: Record<SandboxTier, string> = {
  L2: '完全沙箱', L1: '受限沙箱', L0: '只读沙箱',
}

export function usePmSandbox(pluginBridge: any, plugins: Ref<any[]>, refreshDocs: () => void) {
  const sandboxSnapshot = ref(pluginBridge.sandboxRuntime.snapshot())
  let sandboxTimer: ReturnType<typeof setInterval> | null = null

  function refreshSandbox() {
    sandboxSnapshot.value = pluginBridge.sandboxRuntime.snapshot()
  }

  function startGuard() {
    pluginBridge.sandboxRuntime.startGuard()
    // 同步已启用插件 → 沙箱（核心插件默认启用，立即纳入守卫）
    for (const p of plugins.value) {
      if (p.enabled) pluginBridge.sandboxRuntime.enable(p.id)
    }
    // 定时刷新快照，感知守卫检查/资源计数/挂钩变化
    if (!sandboxTimer) sandboxTimer = setInterval(refreshSandbox, 3000)
    refreshSandbox()
    refreshDocs()
  }

  function stopGuard() {
    if (sandboxTimer) {
      clearInterval(sandboxTimer)
      sandboxTimer = null
    }
  }

  function tierLabelMX(t: SandboxTier): string {
    return SANDBOX_TIER_LABEL[t] ?? t
  }

  function sandboxRatio(t: SandboxTier): number {
    const total = sandboxSnapshot.value.totalSandboxes
    if (total === 0) return 0
    return Math.round((sandboxSnapshot.value.tierDistribution[t] / total) * 100)
  }

  return {
    sandboxSnapshot, sandboxTimer, refreshSandbox, startGuard, stopGuard,
    tierLabelMX, sandboxRatio,
  }
}
