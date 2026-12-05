// ============================================================
// 安卓系统状态栏显隐（超级自定义 · 本地偏好 → 原生窗口）
//
// 这条线只负责把 `ui:android-status-bar-hidden` 的当前值下发给 Android 原生插件，
// 由 Kotlin 侧 WindowInsetsControllerCompat 真正 hide/show(statusBars)。
// 设计约束：
// - 仅 Android WebView 生效；桌面 / Web 端直接返回 false，零副作用。
// - 偏好本体在 useAppearance 的本地 KV，这里不另存一份真源；原生侧只做镜像，
//   供 App 启动时在 JS 还没跑起来前先恢复一次。
// - 调用失败静默降级（safeInvoke 会记录错误），不阻断首屏初始化链。
// ============================================================

import { safeInvoke } from '../../engine/tauri-bridge'

/** 已有 heartflowWidgets 插件上的命令，不新增插件注册面。 */
export const ANDROID_STATUS_BAR_COMMAND = 'plugin:heartflowWidgets|setStatusBarHidden'

/**
 * 这里不用 utils/platform 的 os：Android WebView 的 UA 同时含 "Linux"，
 * 而全局 detectOS() 先判 Linux 再判 Android，会得到 'linux'（历史口径）。
 * 状态栏是纯安卓原生窗口能力，故按 UA 本地判定，与 desktop-shortcut 同口径，
 * 不改动全局平台检测结果、避免波及其它房间。
 */
function isAndroidRuntime(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

/** 下发状态栏显隐偏好；返回原生是否确认应用。非安卓恒 false。 */
export async function applyAndroidStatusBar(hidden: boolean): Promise<boolean> {
  if (!isAndroidRuntime()) return false
  const res = await safeInvoke<{ ok?: boolean }>(ANDROID_STATUS_BAR_COMMAND, { hidden })
  return res.success && res.data?.ok !== false
}
