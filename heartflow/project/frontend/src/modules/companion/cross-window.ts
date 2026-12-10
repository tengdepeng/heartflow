// 幕僚三形态统一 · 跨窗指令通道（桌面独立窗 / 养成面板 → 主窗）
// 桌面窗（label=desktop-companion）不加载 SPA 壳、没有 vue-router，
// 跳转类菜单项须把指令 emit 给主窗（label=main），由主窗复用同一套路由 switch 执行。
// 复用底座：WebviewWindow.getByLabel('main')（useARBubble 先例）+ emit/listen（useRustShortcutEvents 先例）。
// 非 Tauri（Web 预览）全程 fail-soft：emit 静默失败、listen 注册空操作，不报错不白屏。

import { getRoom } from '../../engine/room-graph'
import { ROOM_SCENES } from '../../composables/useRoomAtmosphere'

/** 跨窗事件名：主窗 listen 与桌面窗 emit 共用，避免两处硬编码漂移。 */
export const COMPANION_COMMAND_EVENT = 'companion:command'

/** 与流星菜单 8 项一一对应；hide/status 由宿主就地处理，不进入跨窗。 */
export type CompanionCommandKey =
  | 'dialogue'
  | 'status'
  | 'focus'
  | 'emotion'
  | 'note'
  | 'echo'
  | 'room'
  | 'hide'

export interface ICompanionCommandPayload {
  key: CompanionCommandKey
  /** 可选房间 id（room 项切到指定房间；缺省时主窗切下一间） */
  roomId?: string
  at: number
}

/** 需要主窗执行的跳转类（不含 dialogue/status/hide 这类就地/面板项）。 */
export const CROSS_WINDOW_ROUTABLE: readonly CompanionCommandKey[] = [
  'focus', 'emotion', 'note', 'echo', 'room',
]

/** room 项「切下一间」的路由目标——单一真源（原 use-meteor-menu 与 App.vue 各写一份，口径还漂移）。
 *  currentRoomId 找不到时从第 0 间开始。纯函数：只读 ROOM_SCENES 常量，不碰 composable/DOM/router。 */
export function nextRoomRouteOf(currentRoomId: string | null | undefined): { path: string; query: Record<string, string> } {
  const ids = ROOM_SCENES.map((s) => s.id)
  const idx = currentRoomId ? ids.indexOf(currentRoomId) : -1
  const base = idx < 0 ? 0 : idx
  const next = ids[(base + 1) % ids.length]
  return { path: '/home-space', query: { room: next } }
}

/**
 * 跳转类指令 → 路由目标（单一真源：应用内球就地执行与跨窗主窗执行共用本函数）。
 * 返回 null 表示该项不走路由（dialogue/status/hide）或房间不存在（静默不跳）。
 * 纯函数：不碰 DOM / router / composable，可独立测试。
 * @param currentRoomId 仅 room 项缺省（切下一间）时使用；有 roomId 时忽略。
 */
export function commandToRoute(
  key: CompanionCommandKey,
  roomId?: string,
  currentRoomId?: string | null,
): { path: string; query?: Record<string, string> } | null {
  switch (key) {
    case 'focus': {
      const room = getRoom('home')
      return room ? { path: room.path } : null
    }
    case 'emotion': {
      const room = getRoom('garden')
      return room ? { path: room.path } : null
    }
    case 'note': {
      const room = getRoom('study')
      return room ? { path: room.path } : null
    }
    case 'echo':
      return { path: '/association-graph' }
    case 'room':
      return roomId ? { path: '/home-space', query: { room: roomId } } : nextRoomRouteOf(currentRoomId)
    default:
      return null
  }
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 桌面窗/面板 → 主窗发指令。先拉起并聚焦主窗，再 emit，保证用户看得见跳转结果。
 * 非 Tauri 静默返回 false（Web 预览无第二窗口，UI 层据此给就地提示）。
 */
export async function emitCompanionCommand(
  key: CompanionCommandKey,
  roomId?: string,
): Promise<boolean> {
  if (!isTauri()) return false
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const main = await WebviewWindow.getByLabel('main')
    if (!main) return false
    await main.show()
    try { await main.setFocus() } catch { /* 平台不支持聚焦时静默 */ }
    const { emit } = await import('@tauri-apps/api/event')
    const payload: ICompanionCommandPayload = { key, roomId, at: Date.now() }
    await emit(COMPANION_COMMAND_EVENT, payload)
    return true
  } catch {
    return false
  }
}

/**
 * 主窗侧监听跨窗指令。返回取消监听函数，非 Tauri 返回 null。
 * 多个监听者（App.vue 处理路由类、MirrorSelf 处理面板类）会各自收到全部指令，
 * 按 key 自行忽略无关项即可——Tauri emit 是广播，这是预期行为。
 */
export async function listenCompanionCommand(
  handler: (payload: ICompanionCommandPayload) => void,
): Promise<(() => void) | null> {
  if (!isTauri()) return null
  try {
    const { listen } = await import('@tauri-apps/api/event')
    const un = await listen<ICompanionCommandPayload>(COMPANION_COMMAND_EVENT, (e) => handler(e.payload))
    return () => { try { un() } catch { /* 已自动清理 */ } }
  } catch {
    return null
  }
}
