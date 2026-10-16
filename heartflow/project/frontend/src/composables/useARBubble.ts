// ============================================================
// useARBubble · AR 悬浮标注球（地图室）
//
// 借鉴来源：AR星座 SYSTEM_ALERT_WINDOW（Android 原生覆盖层）
// Tauri 桌面端等效：Rust 端已在 lib.rs 创建 "ar-bubble" 透明无边框 80x80 窗
// 前端控制 show/hide + setIgnoreCursorEvents(true) 让点击穿透
// 悬浮在主窗口之上，可在地图 3D 星空图上叠加星座标注球。
//
// 纯本地零联网。
// ============================================================

import { WebviewWindow } from '@tauri-apps/api/webviewWindow'

const BUBBLE_LABEL = 'ar-bubble'

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/** 获取 ar-bubble WebviewWindow 实例 */
async function getBubble(): Promise<WebviewWindow | null> {
  if (!isTauri()) return null
  try {
    return WebviewWindow.getByLabel(BUBBLE_LABEL) ?? null
  } catch {
    return null
  }
}

/** 激活标注球：显示 + 忽略光标事件（点击穿透到主窗） */
export async function showARBubble(): Promise<boolean> {
  const bubble = await getBubble()
  if (!bubble) return false
  try {
    await bubble.show()
    // 核心：让小球不拦截点击事件，点击会穿透到主窗口
    if (typeof (bubble as any).setIgnoreCursorEvents === 'function') {
      await (bubble as any).setIgnoreCursorEvents(true)
    }
    return true
  } catch {
    return false
  }
}

/** 隐藏标注球 */
export async function hideARBubble(): Promise<boolean> {
  const bubble = await getBubble()
  if (!bubble) return false
  try {
    await bubble.hide()
    return true
  } catch {
    return false
  }
}

/** 是否可见 */
export async function isARBubbleVisible(): Promise<boolean> {
  const bubble = await getBubble()
  if (!bubble) return false
  try {
    return await bubble.isVisible()
  } catch {
    return false
  }
}

export function useARBubble() {
  return { show: showARBubble, hide: hideARBubble, isVisible: isARBubbleVisible }
}
