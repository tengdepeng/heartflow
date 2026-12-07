// ============================================================
// 幕僚球独立置顶窗（desktop-companion）
// 与桌面小组件窗同口径：识别窗口 label → 只渲染宠物视图，不加载完整 SPA 壳。
// 原生命令：show/hide/toggle/setCursorPassthrough（全屏自动隐身由 Rust 侧看门线程负责）。
// 非 Tauri 环境全部静默失败，Web 端零副作用。
// ============================================================

import { ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'

export const DESKTOP_COMPANION_LABEL = 'desktop-companion'

const isDesktopCompanionWindow = ref(false)

async function detectDesktopCompanionWindow(): Promise<void> {
  try {
    const mod = await import('@tauri-apps/api/window')
    if (mod.getCurrentWindow().label !== DESKTOP_COMPANION_LABEL) return
    isDesktopCompanionWindow.value = true
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('desktop-companion-window')
    }
  } catch {
    isDesktopCompanionWindow.value = false
  }
}

export async function showDesktopCompanion(): Promise<void> {
  try { await invoke('show_desktop_companion') } catch { /* 非桌面端静默忽略 */ }
}

export async function hideDesktopCompanion(): Promise<void> {
  try { await invoke('hide_desktop_companion') } catch { /* 非桌面端静默忽略 */ }
}

/** 可选：整窗鼠标穿透；默认关，角色本体始终可点。 */
export async function setCompanionCursorPassthrough(passthrough: boolean): Promise<void> {
  try { await invoke('set_companion_cursor_passthrough', { passthrough }) } catch { /* 静默 */ }
}

export function useDesktopCompanionWindow() {
  return {
    isDesktopCompanionWindow,
    detectDesktopCompanionWindow,
    showDesktopCompanion,
    hideDesktopCompanion,
    setCompanionCursorPassthrough,
  }
}
