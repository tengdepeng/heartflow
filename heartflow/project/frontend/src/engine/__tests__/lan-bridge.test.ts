// ============================================================
// lan-bridge · 扫码即配对桥接单元验证（B1.4）
// 覆盖：
//   - publishSharedSnapshot：移动端拒绝 / 桌面成功 / 失败降级 / 非 Tauri 降级
//   - startLanSnapshotServer：命令名与 bind_lan/token 参数（对齐 Rust snake_case）
//   - stopLanSnapshotServer：命令名
//   - takeIncomingSnapshot：事件缓存的一次性消费
//   - R1 竞态回归：listen('snapshot-incoming') 必须在 invoke 开服之前注册
// 策略：
//   - invoke / listen 用稳定 mock 实例，经 getter 读全局占位，可按用例切换行为；
//   - 有状态用例用 vi.resetModules() + 动态 import 拿到全新模块实例，避免
//     _incomingListenerRegistered / incomingSnapshot 等模块级缓存串扰。
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'

vi.stubGlobal('localStorage', {
  _data: {} as Record<string, string>,
  get length() { return Object.keys((this as any)._data).length },
  key(i: number) { return Object.keys((this as any)._data)[i] ?? null },
  getItem(k: string) { return (this as any)._data[k] ?? null },
  setItem(k: string, v: string) { (this as any)._data[k] = v },
  removeItem(k: string) { delete (this as any)._data[k] },
  clear() { (this as any)._data = {} },
})

// 动态 invoke：经 getter 读取全局占位，可按用例切换成功 / 失败（对象引用稳定）
vi.mock('@tauri-apps/api/core', () => ({
  get invoke() {
    return (globalThis as any).__tauriInvoke
  },
}))

// 动态 listen：同上，捕获注册的 handler 并记录调用顺序（R1 顺序断言用）
vi.mock('@tauri-apps/api/event', () => ({
  get listen() {
    return (globalThis as any).__tauriListen
  },
}))

vi.mock('../../utils/platform', () => ({
  hasCapability: vi.fn(() => true),
}))

import { hasCapability } from '../../utils/platform'
import { publishSharedSnapshot as publishStable } from '../lan-bridge'

// 稳定 invoke 桩（被 @tauri-apps/api/core 的 getter 透出）
const invokeFn = vi.fn()
// 调用顺序（'listen' / 'invoke'），用于断言 R1：监听先于开服注册
const callOrder: string[] = []
// listen 捕获到的 handler（模拟对端 emit 写入快照）
let capturedHandler: ((e: { payload: string }) => void) | null = null
const listenFn = vi.fn(async (event: string, handler: (e: { payload: string }) => void) => {
  callOrder.push('listen')
  if (event === 'snapshot-incoming') capturedHandler = handler
  return () => {}
})

beforeEach(() => {
  localStorage.clear()
  ;(globalThis as any).__tauriInvoke = invokeFn
  ;(globalThis as any).__tauriListen = listenFn
  invokeFn.mockReset()
  invokeFn.mockImplementation(async () => { callOrder.push('invoke'); return undefined })
  listenFn.mockReset()
  listenFn.mockImplementation(async (event: string, handler: (e: { payload: string }) => void) => {
    callOrder.push('listen')
    if (event === 'snapshot-incoming') capturedHandler = handler
    return () => {}
  })
  callOrder.length = 0
  capturedHandler = null
  vi.mocked(hasCapability).mockReturnValue(true)
})

describe('publishSharedSnapshot', () => {
  it('移动端直接拒绝（守宪法第1条本地私有·移动端不可用）', async () => {
    vi.mocked(hasCapability).mockReturnValue(false)
    const res = await publishStable('{"format":"hf-snapshot/v1"}')
    expect(res.success).toBe(false)
    expect(res.error).toContain('移动端')
    expect(invokeFn).not.toHaveBeenCalled()
  })

  it('桌面端 invoke 成功返回 success 并透传 payload（对齐 Rust set_share_payload）', async () => {
    const snapshot = '{"format":"hf-snapshot/v1"}'
    const res = await publishStable(snapshot)
    expect(res.success).toBe(true)
    expect(invokeFn).toHaveBeenCalledWith('set_share_payload', { payload: snapshot })
  })

  it('桌面端 invoke 抛错降级为 failure（带错误信息）', async () => {
    invokeFn.mockRejectedValue(new Error('后端未实现该命令'))
    const res = await publishStable('x')
    expect(res.success).toBe(false)
    expect(res.error).toBe('后端未实现该命令')
  })

  it('非 Tauri 环境（invoke 未注入）降级为 failure', async () => {
    // 必须重置模块使 getInvoke 重新读取到 undefined，走「Not running in Tauri」分支
    vi.resetModules()
    ;(globalThis as any).__tauriInvoke = undefined
    const { publishSharedSnapshot } = await import('../lan-bridge')
    const res = await publishSharedSnapshot('x')
    expect(res.success).toBe(false)
    expect(res.error).toContain('Tauri')
  })
})

describe('startLanSnapshotServer · 对齐 Rust pairing 命令', () => {
  it('非回环地址 → bind_lan:true，invoke 携带 port/token（snake_case）', async () => {
    vi.resetModules()
    const { startLanSnapshotServer } = await import('../lan-bridge')
    const res = await startLanSnapshotServer(54321, '192.168.1.30', 'TOK')
    expect(res.success).toBe(true)
    expect(invokeFn).toHaveBeenCalledWith('start_pairing_server', {
      port: 54321,
      bind_lan: true,
      token: 'TOK',
    })
  })

  it('回环地址 127.0.0.1 → bind_lan:false（仅绑本机）', async () => {
    vi.resetModules()
    const { startLanSnapshotServer } = await import('../lan-bridge')
    await startLanSnapshotServer(54321, '127.0.0.1', 'TOK')
    expect(invokeFn).toHaveBeenCalledWith('start_pairing_server', {
      port: 54321,
      bind_lan: false,
      token: 'TOK',
    })
  })

  it('R1 回归：snapshot-incoming 监听在 invoke 开服之前已注册（消除 emit 竞态）', async () => {
    vi.resetModules()
    const { startLanSnapshotServer } = await import('../lan-bridge')
    await startLanSnapshotServer(54321, '127.0.0.1', 'TOK')
    expect(listenFn).toHaveBeenCalledWith('snapshot-incoming', expect.any(Function))
    // 调用顺序断言（非时间断言）：listen 必在 invoke 之前，否则 PUT 的 emit 会被丢弃
    expect(callOrder).toEqual(['listen', 'invoke'])
  })
})

describe('stopLanSnapshotServer', () => {
  it('invoke 调用 stop_pairing_server', async () => {
    vi.resetModules()
    const { stopLanSnapshotServer } = await import('../lan-bridge')
    const res = await stopLanSnapshotServer()
    expect(res.success).toBe(true)
    expect(invokeFn).toHaveBeenCalledWith('stop_pairing_server')
  })
})

describe('takeIncomingSnapshot · 一次性消费', () => {
  it('事件写入后第一次读到快照、第二次读到「没有待接续」', async () => {
    vi.resetModules()
    const { startLanSnapshotServer, takeIncomingSnapshot } = await import('../lan-bridge')
    // 开服触发监听注册，拿到该模块实例捕获的 handler
    await startLanSnapshotServer(54321, '127.0.0.1', 'TOK')
    expect(capturedHandler).not.toBeNull()
    const snapshot = JSON.stringify({ format: 'hf-snapshot/v1', exportedAt: '', schema: {} })
    // 模拟 Rust emit("snapshot-incoming", body)
    capturedHandler!({ payload: snapshot })

    const first = await takeIncomingSnapshot()
    expect(first.success).toBe(true)
    expect(first.data).toBe(snapshot)

    const second = await takeIncomingSnapshot()
    expect(second.success).toBe(false)
    expect(second.error).toContain('没有待接续的快照')
  })
})
