// ============================================================
// 系统桌面/主屏快捷方式 · 前端 API 与组合式（双平台）
//
// Windows 桌面（.lnk，Rust 侧）：
//   create/remove/list → Rust cmd_create/remove/list_desktop_shortcut
//   冷启动接续 → cmd_pending_open_room 读本次进程 argv
//   热接续   → 监听 hf://open-room（single-instance 插件转发的第二次启动 argv）
//   图标格式：ICO
//
// Android（主屏 launcher 快捷方式，Kotlin 侧 ShortcutBridge）：
//   create/remove/list → plugin:heartflowWidgets|createLauncherShortcut 等
//   接续 → plugin:heartflowWidgets|takePendingRoom（插件捕获 Intent，读即清）
//   图标格式：PNG base64（ShortcutInfo.setIcon 要 Bitmap，不能用 ICO）
//
// 其余平台（macOS/Linux/Web/iOS）：不支持，一律 ok=false / 空列表，
// 不抛错、不阻断 UI（入口按平台守卫隐藏即可）。
// ============================================================

import { ref } from 'vue'
import { getPlatform, hasCapability } from '../../utils/platform'
import { resolveShortcutIconBase64 } from './icon'
import { resolveShortcutIconPngBase64 } from './icon'

/** Rust 侧与 lib.rs 的 OPEN_ROOM_EVENT 严格配对 */
export const OPEN_ROOM_EVENT = 'hf://open-room'

/** 一个已创建的快捷方式（Windows 的 .lnk 与 Android 主屏快捷方式共用结构） */
export interface DesktopShortcut {
  /** Windows：.lnk 全路径；Android：空串（主屏快捷方式无文件路径概念） */
  path: string
  name: string
  /** 目标路由；空串 = 打开主窗口 */
  room: string
}

/** 创建结果：ok=false 时 message 为可展示的原因 */
export interface ShortcutResult {
  ok: boolean
  /** Windows：创建成功时的 .lnk 全路径 */
  path?: string
  /** 失败原因（已脱敏为一句话，可直接 toast） */
  message?: string
}

/** 当前是否 Android（含 Tauri 移动端） */
function isAndroid(): boolean {
  return getPlatform().os === 'android'
}

/**
 * 是否当前平台支持创建系统快捷方式。
 * - Windows 桌面 Tauri：.lnk
 * - Android：主屏 launcher 快捷方式
 */
export function isShortcutSupported(): boolean {
  if (!hasCapability('tauriApi')) return false
  const os = getPlatform().os
  return os === 'windows' || os === 'android'
}

async function safeInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    return await invoke<T>(cmd, args)
  } catch {
    return null
  }
}

/**
 * 创建系统快捷方式（按平台自动路由）。
 * @param name  显示名（Windows 侧同时作为 .lnk 文件名，非法字符由 Rust 清洗）
 * @param room  目标路由（空串 = 主窗口）
 * @param iconSource 图标来源（图片 data-uri 或 emoji 字形），空则用默认图标
 */
export async function createDesktopShortcut(
  name: string,
  room: string,
  iconSource?: string | null,
): Promise<ShortcutResult> {
  if (!isShortcutSupported()) {
    return { ok: false, message: '当前平台不支持系统快捷方式' }
  }
  if (!name.trim()) {
    return { ok: false, message: '快捷方式名称不能为空' }
  }

  // ---- Android：主屏 launcher 快捷方式（要 PNG，不能用 ICO） ----
  if (isAndroid()) {
    const iconPng = await resolveShortcutIconPngBase64(iconSource)
    const res = await safeInvoke<{ ok: boolean; message?: string }>(
      'plugin:heartflowWidgets|createLauncherShortcut',
      { room: room.trim(), label: name.trim(), iconPngB64: iconPng },
    )
    if (!res) return { ok: false, message: '创建主屏快捷方式失败' }
    return res.ok
      ? { ok: true }
      : { ok: false, message: res.message || '创建主屏快捷方式失败' }
  }

  // ---- Windows：.lnk（要 ICO） ----
  const iconIco = await resolveShortcutIconBase64(iconSource)
  const path = await safeInvoke<string>('cmd_create_desktop_shortcut', {
    name: name.trim(),
    room: room.trim(),
    iconBase64: iconIco,
  })
  if (!path) return { ok: false, message: '创建桌面快捷方式失败' }
  return { ok: true, path }
}

/** 删除系统快捷方式（按平台自动路由）。不存在视为成功。 */
export async function removeDesktopShortcut(
  name: string,
  room: string,
): Promise<ShortcutResult> {
  if (!isShortcutSupported()) {
    return { ok: false, message: '当前平台不支持系统快捷方式' }
  }

  if (isAndroid()) {
    const res = await safeInvoke<{ ok: boolean }>(
      'plugin:heartflowWidgets|removeLauncherShortcut',
      { room: room.trim() },
    )
    return { ok: Boolean(res?.ok) }
  }

  // Windows：需区分成功/失败，故不用 safeInvoke（它把异常吞成 null）
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('cmd_remove_desktop_shortcut', { name: name.trim() })
    return { ok: true }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '删除失败' }
  }
}

/** 列出已创建的系统快捷方式。失败降级为空数组。 */
export async function listDesktopShortcuts(): Promise<DesktopShortcut[]> {
  if (!isShortcutSupported()) return []

  if (isAndroid()) {
    const list = await safeInvoke<Array<{ room: string; name: string }>>(
      'plugin:heartflowWidgets|listLauncherShortcuts',
    )
    if (!Array.isArray(list)) return []
    return list.map(it => ({ path: '', name: it.name ?? '', room: it.room ?? '' }))
  }

  const list = await safeInvoke<DesktopShortcut[]>('cmd_list_desktop_shortcuts')
  return Array.isArray(list) ? list : []
}

/**
 * 一站式：按图标来源创建快捷方式（自动完成图标解析与平台路由）。
 * 供 UI 直接调用：createShortcutForRoom('古典语引', '/morphology', '🏛')
 */
export async function createShortcutForRoom(
  name: string,
  room: string,
  iconSource?: string | null,
): Promise<ShortcutResult> {
  return createDesktopShortcut(name, room, iconSource)
}

/** 已创建列表的响应式缓存（模块级单例，跨组件共享） */
const shortcuts = ref<DesktopShortcut[]>([])

/** 刷新并缓存已创建列表 */
export async function refreshShortcutList(): Promise<DesktopShortcut[]> {
  shortcuts.value = await listDesktopShortcuts()
  return shortcuts.value
}

/** 某房间是否已有快捷方式 */
export function hasShortcutFor(room: string): boolean {
  const target = room.trim()
  return shortcuts.value.some(s => s.room === target)
}

/**
 * 监听「从快捷方式进来」的路由变更，交由回调处理（两平台各有落点）。
 * 返回取消监听函数。
 *
 * 三条通路都要覆盖：
 *   - Windows 冷启动：cmd_pending_open_room 读 argv
 *   - Windows 热接续：hf://open-room 事件（single-instance 插件转发）
 *   - Android：takePendingRoom（HeartflowWidgetsPlugin 捕获 Intent，读即清）
 *   Android 的 pendingRoom 还会在「从后台切回前台」时被插件写入，
 *   故每次 visibilitychange 到 visible 都补拉一次。
 */
export async function watchOpenRoom(handler: (room: string) => void): Promise<() => void> {
  if (!hasCapability('tauriApi')) return () => {}

  // --- Windows：热接续事件 ---
  let unlisten: (() => void) | null = null
  try {
    const { listen } = await import('@tauri-apps/api/event')
    const stop = await listen<string>(OPEN_ROOM_EVENT, (e) => {
      const room = e.payload
      if (room && typeof room === 'string') handler(room)
    })
    unlisten = stop
  } catch {
    unlisten = null
  }

  // --- Android：从插件 pendingRoom 取（HeartflowWidgetsPlugin.init / onNewIntent 捕获）---
  let pollAndroid = false
  async function pullPending() {
    if (!isAndroid()) return
    const res = await safeInvoke<{ room?: string }>(
      'plugin:heartflowWidgets|takePendingRoom',
    )
    const room = res?.room
    if (room && typeof room === 'string' && room.length > 0) handler(room)
  }

  const onVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void pullPending()
    }
  }
  if (isAndroid()) {
    pollAndroid = true
    // 冷启动 + 从后台切回
    await pullPending()
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible)
    }
  } else {
    // Windows 冷启动兜底：读本次进程 argv
    const pending = await safeInvoke<string>('cmd_pending_open_room')
    if (pending) handler(pending)
  }

  return () => {
    try {
      unlisten?.()
    } catch {
      /* 已注销 */
    }
    if (pollAndroid && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}