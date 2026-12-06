// ============================================================
// 用机记录 · Android 使用情况访问权（滕 2026-12-06 授权翻案）
//
// 早期蓝图「只追踪专注、不追踪分心」被用户显式推翻；本模块守住两条宪法红线：
// ① 本地私有 —— 数据只落应用私有存储，绝不联网/上报；
// ② 超级自定义 —— 默认关、手动授权、可随时关与清空，零强制。
//
// 权限为系统级 PACKAGE_USAGE_STATS，无运行时弹窗，前端只拉起系统设置页，
// 由用户手动授予；未授权时原生返回空数据，不预读、不缓存。
// 与 android-advisor-float / android-status-bar 同口径：UA 门控 + 静默降级。
// ============================================================

import { safeInvoke } from '../../engine/tauri-bridge'

export interface IUsageStatsState {
  enabled?: boolean
  permission?: boolean
  running?: boolean
}

export interface IUsageStatsItem {
  package: string
  minutes: number
}

export interface IUsageStatsRead {
  items?: IUsageStatsItem[]
  permission?: boolean
}

const PLUGIN = 'plugin:heartflowWidgets|'

/** UA 判定：Android WebView 的 UA 同时含 Linux，全局 detectOS() 会先判 Linux。 */
function isAndroidRuntime(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

/** 统一静默降级：native 命令抛错不冒泡，首屏初始化链不中断（同 android-status-bar 契约） */
async function invokeSafe<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    // 无 args 时不传第二参数，保持与既有模块（android-status-bar）调用签名一致
    const res = args === undefined
      ? await safeInvoke<T>(cmd)
      : await safeInvoke<T>(cmd, args)
    return res.success ? res.data ?? null : null
  } catch {
    return null
  }
}

export async function getUsageStatsState(): Promise<IUsageStatsState | null> {
  if (!isAndroidRuntime()) return null
  return invokeSafe<IUsageStatsState>(PLUGIN + 'getUsageStatsState')
}

export async function setUsageStats(on: boolean): Promise<{ ok?: boolean; needPermission?: boolean; running?: boolean } | null> {
  if (!isAndroidRuntime()) return null
  return invokeSafe<{ ok?: boolean; needPermission?: boolean; running?: boolean }>(PLUGIN + 'setUsageStats', { on })
}

export async function openUsageStatsPermission(): Promise<boolean> {
  if (!isAndroidRuntime()) return false
  try {
    const res = await safeInvoke<{ ok?: boolean }>(PLUGIN + 'openUsageStatsPermission')
    return res.success && res.data?.ok !== false
  } catch {
    return false
  }
}

export async function readUsageStats(): Promise<IUsageStatsRead | null> {
  if (!isAndroidRuntime()) return null
  return invokeSafe<IUsageStatsRead>(PLUGIN + 'readUsageStats')
}

/**
 * 纯函数：把原生 [{ package, minutes }] 映射为可视化数据项。
 * 接受外部注入的「包名→中文名」映射（来自前端 PackageManager 枚举），未知包名回退短包名。
 * 排序按分钟降序（原生已排，这里再排保证前端独立正确），至多 limit 条。
 */
export function toUsageChartItems(
  items: IUsageStatsItem[] | undefined,
  labelOf: (pkg: string) => string,
  limit = 8,
): { label: string; value: number; pkg: string }[] {
  if (!Array.isArray(items)) return []
  return items
    .filter((it) => it && typeof it.package === 'string' && it.package.trim().length > 0 && Number.isFinite(it.minutes) && it.minutes > 0)
    .map((it) => ({ label: labelOf(it.package) || it.package.split('.').pop() || it.package, value: it.minutes, pkg: it.package }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
}
