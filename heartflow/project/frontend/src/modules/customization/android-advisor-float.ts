// ============================================================
// 幕僚悬浮球（超级自定义 · 本地偏好 → Android 系统悬浮窗）
//
// 真源在 useAppearance 的 KV `ui:advisor-float-on`（默认关，零行为变化）；
// 本模块只负责把偏好下发给 Android 原生插件，并查询系统悬浮窗授权状态。
// 设计约束（与 android-status-bar 同口径）：
// - 仅 Android WebView 生效；桌面 / Web 端恒 false，零副作用。
// - 权限由用户手动授予（系统「显示在其他应用上层」），前端只负责拉起授权页，
//   绝不静默申请；未授权时原生不启服务。
// - 调用失败静默降级，不阻断首屏初始化链。
// ============================================================

import { safeInvoke } from '../../engine/tauri-bridge'

export interface IAdvisorFloatState {
  /** 前端偏好镜像（真源在 KV） */
  enabled?: boolean
  /** 系统「显示在其他应用上层」是否已授权 */
  permission?: boolean
  /** 前台服务是否真的在跑 */
  running?: boolean
}

export interface ISetAdvisorFloatResult {
  ok?: boolean
  /** 用户开了开关但没授权 —— 前端据此引导到系统设置页 */
  needPermission?: boolean
  running?: boolean
}

const PLUGIN = 'plugin:heartflowWidgets|'

/** UA 判定：Android WebView 的 UA 同时含 Linux，全局 detectOS() 会先判 Linux。 */
function isAndroidRuntime(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

/** 读原生侧状态（非安卓恒 null）。 */
export async function getAdvisorFloatState(): Promise<IAdvisorFloatState | null> {
  if (!isAndroidRuntime()) return null
  const res = await safeInvoke<IAdvisorFloatState>(PLUGIN + 'getAdvisorFloatState')
  return res.success ? res.data ?? null : null
}

/** 下发开关；返回 needPermission=true 时应调用 openAdvisorFloatPermission 引导用户。 */
export async function applyAdvisorFloat(on: boolean): Promise<ISetAdvisorFloatResult | null> {
  if (!isAndroidRuntime()) return null
  const res = await safeInvoke<ISetAdvisorFloatResult>(PLUGIN + 'setAdvisorFloat', { on })
  return res.success ? res.data ?? null : null
}

/** 拉起系统悬浮窗授权页（仅入口，用户是否授权由系统决定）。非安卓恒 false。 */
export async function openAdvisorFloatPermission(): Promise<boolean> {
  if (!isAndroidRuntime()) return false
  const res = await safeInvoke<{ ok?: boolean }>(PLUGIN + 'openAdvisorFloatPermission')
  return res.success && res.data?.ok !== false
}
