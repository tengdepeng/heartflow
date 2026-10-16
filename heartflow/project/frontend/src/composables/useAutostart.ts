// ============================================================
// useAutostart · 开机自启守护
//
// 借鉴来源：夜间模式 RECEIVE_BOOT_COMPLETED / OpenWrite 开机自启恢复
// Tauri v2 桌面端（Windows/macOS/Linux）：
//   Windows → 注册表 HKCU\Software\Microsoft\Windows\CurrentVersion\Run
//   macOS   → launchd plist
//   Linux   → .desktop 文件
//
// 纯本地零联网。守护室宪法开关 allowAutostart（默认 false）控制。
// 传递参数 --guardian-mode → 守护室模式启动（跳过主界面，直接进入护眼+白噪音）。
// ============================================================

/** 守护室宪法覆盖字段：是否允许开机自启守护 */
export function useAutostart() {
  /** 当前是否已启用开机自启 */
  async function isEnabled(): Promise<boolean> {
    try {
      // 纯前端降级：无 Tauri 运行时返回 false
      if (!isTauri()) return false
      const { isEnabled } = await import('@tauri-apps/plugin-autostart')
      return await isEnabled()
    } catch {
      return false
    }
  }

  /** 启用开机自启守护（Windows Hello / macOS LaunchAgent / Linux .desktop） */
  async function enable(): Promise<boolean> {
    try {
      if (!isTauri()) return false
      const { enable } = await import('@tauri-apps/plugin-autostart')
      await enable()
      return true
    } catch {
      return false
    }
  }

  /** 禁用开机自启守护 */
  async function disable(): Promise<boolean> {
    try {
      if (!isTauri()) return false
      const { disable } = await import('@tauri-apps/plugin-autostart')
      await disable()
      return true
    } catch {
      return false
    }
  }

  /** 切换开关 */
  async function toggle(): Promise<boolean> {
    const on = await isEnabled()
    return on ? disable() : enable()
  }

  return { isEnabled, enable, disable, toggle }
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}
