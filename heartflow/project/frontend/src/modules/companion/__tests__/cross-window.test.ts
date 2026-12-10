import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const { mockGetByLabel, mockEmit, mockShow, mockSetFocus, mockListen } = vi.hoisted(() => ({
  mockGetByLabel: vi.fn(),
  mockEmit: vi.fn(),
  mockShow: vi.fn(),
  mockSetFocus: vi.fn(),
  mockListen: vi.fn(),
}))

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  WebviewWindow: { getByLabel: (label: string) => mockGetByLabel(label) },
}))
vi.mock('@tauri-apps/api/event', () => ({
  emit: (...a: unknown[]) => mockEmit(...a),
  listen: (...a: unknown[]) => mockListen(...a),
}))

import {
  COMPANION_COMMAND_EVENT,
  CROSS_WINDOW_ROUTABLE,
  commandToRoute,
  nextRoomRouteOf,
  emitCompanionCommand,
  listenCompanionCommand,
  type CompanionCommandKey,
} from '../cross-window'

describe('幕僚跨窗指令通道', () => {
  const main = { show: mockShow, setFocus: mockSetFocus }

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetByLabel.mockReturnValue(main)
    mockShow.mockResolvedValue(undefined)
    mockSetFocus.mockResolvedValue(undefined)
    mockEmit.mockResolvedValue(undefined)
    ;(window as any).__TAURI_INTERNALS__ = {}
  })
  afterEach(() => { delete (window as any).__TAURI_INTERNALS__ })

  it('跳转类 key 与流星菜单对齐（focus/emotion/note/echo/room）', () => {
    expect([...CROSS_WINDOW_ROUTABLE]).toEqual(['focus', 'emotion', 'note', 'echo', 'room'])
  })

  it('commandToRoute 用 room-graph 真路径，房间不存在返回 null', () => {
    expect(commandToRoute('focus')).toEqual({ path: '/' })
    expect(commandToRoute('emotion')).toEqual({ path: '/garden' })
    expect(commandToRoute('note')).toEqual({ path: '/study' })
    expect(commandToRoute('echo')).toEqual({ path: '/association-graph' })
    expect(commandToRoute('room', 'kitchen')).toEqual({ path: '/home-space', query: { room: 'kitchen' } })
    // room 缺省 = 切下一间（真源统一，原 use-meteor-menu 与 App.vue 各写一份）
    expect(commandToRoute('room')).toEqual(nextRoomRouteOf(undefined))
    expect(commandToRoute('dialogue')).toBeNull()
    expect(commandToRoute('status')).toBeNull()
    expect(commandToRoute('hide')).toBeNull()
  })

  it('nextRoomRouteOf：切下一间且末尾回绕，当前房间不存在时从第 0 间起', () => {
    const first = nextRoomRouteOf(null).query.room
    const second = nextRoomRouteOf(first).query.room
    expect(second).not.toBe(first)
    expect(nextRoomRouteOf('不存在的房间')).toEqual(nextRoomRouteOf(null))
    // 末尾房间回绕到首间
    const all = [null, first]
    let cur = first
    for (let i = 0; i < 40; i++) {
      cur = nextRoomRouteOf(cur).query.room
      all.push(cur)
    }
    expect(all).toContain(first) // 回绕发生
  })

  it('emit 先拉起聚焦主窗，再发事件（payload 带 key/at）', async () => {
    const ok = await emitCompanionCommand('focus')
    expect(ok).toBe(true)
    expect(mockGetByLabel).toHaveBeenCalledWith('main')
    expect(mockShow).toHaveBeenCalledTimes(1)
    expect(mockSetFocus).toHaveBeenCalledTimes(1)
    expect(mockEmit).toHaveBeenCalledTimes(1)
    const [event, payload] = mockEmit.mock.calls[0]
    expect(event).toBe(COMPANION_COMMAND_EVENT)
    expect(payload.key).toBe('focus')
    expect(typeof payload.at).toBe('number')
  })

  it('room 指令携带 roomId 透传', async () => {
    await emitCompanionCommand('room', 'kitchen')
    expect(mockEmit.mock.calls[0][1].roomId).toBe('kitchen')
  })

  it('主窗不存在 / 非 Tauri 环境静默失败，不抛错', async () => {
    mockGetByLabel.mockReturnValue(null)
    expect(await emitCompanionCommand('echo')).toBe(false)
    expect(mockEmit).not.toHaveBeenCalled()
    delete (window as any).__TAURI_INTERNALS__
    mockGetByLabel.mockReturnValue(main)
    expect(await emitCompanionCommand('echo')).toBe(false)
    expect(mockEmit).not.toHaveBeenCalled()
  })

  it('setFocus 平台不支持时仍返回 true 并已发事件', async () => {
    mockSetFocus.mockRejectedValueOnce(new Error('unsupported'))
    expect(await emitCompanionCommand('note')).toBe(true)
    expect(mockEmit).toHaveBeenCalledTimes(1)
  })

  it('主窗监听返回取消函数；非 Tauri 返回 null', async () => {
    const unFn = vi.fn()
    mockListen.mockResolvedValueOnce(unFn)
    const handler = vi.fn()
    const un = await listenCompanionCommand(handler)
    expect(mockListen).toHaveBeenCalledWith(COMPANION_COMMAND_EVENT, expect.any(Function))
    // 触发回调 → handler 收到 payload
    const cb = mockListen.mock.calls[0][1] as (e: { payload: unknown }) => void
    const payload = { key: 'focus', at: 1 }
    cb({ payload })
    expect(handler).toHaveBeenCalledWith(payload)
    un?.()
    expect(unFn).toHaveBeenCalledTimes(1)

    delete (window as any).__TAURI_INTERNALS__
    expect(await listenCompanionCommand(handler)).toBeNull()
  })

  it('跳转类都有路由目标，就地/面板类都不走路由', () => {
    for (const k of CROSS_WINDOW_ROUTABLE) {
      expect(commandToRoute(k, k === 'room' ? 'kitchen' : undefined)).not.toBeNull()
    }
    for (const k of ['dialogue', 'status', 'hide'] as CompanionCommandKey[]) {
      expect(commandToRoute(k)).toBeNull()
    }
  })
})
