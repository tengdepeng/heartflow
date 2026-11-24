// ============================================================
// 局域网接续 · 后端桥接（B1.4）
// 仅桌面端：在本机启动一个仅绑定 localhost / 私有网段的临时 HTTP 服务，
// 供对端经局域网拉取/推送快照（守宪法第1条本地私有）。
// 独立成文件以避免改动并行会话占用的 tauri-bridge.ts；桥接 Rust 已注册的
// pairing 命令（start_pairing_server / stop_pairing_server / set_share_payload）
// 并通过 snapshot-incoming 事件接收对端推送，桌面端开箱即用。
//
// 跨设备闭环（入站模型）：
//  - 接收端「本机开启接收」：startLanSnapshotServer(port, bindHost, token) 以非回环
//    bindHost 推导 bind_lan=true，使对端能推送进来（默认 127.0.0.1 仅本机可达）。
//  - 发送端「推送到对端」：由 CrossDevicePanel 经 createLanTransportAdapter 把快照 PUT 到对端
//    /snapshot（携带 x-hf-pair-token）。
//  - 接收端「从对端拉取」：Rust emit snapshot-incoming → 前端监听缓存 → importIncomingSnapshot 接续。
// ============================================================

import { hasCapability } from '../utils/platform'
import { storage } from './storage'

/** 通用命令结果 */
export interface CommandResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

let _invoke: (<T>(cmd: string, args?: Record<string, unknown>) => Promise<T>) | null = null
let _invokeInitialized = false

async function getInvoke() {
  if (_invokeInitialized) return _invoke
  _invokeInitialized = true
  try {
    const mod = await import('@tauri-apps/api/core')
    _invoke = mod.invoke
  } catch {
    _invoke = null
  }
  return _invoke
}

async function safeInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<CommandResult<T>> {
  try {
    const invoke = await getInvoke()
    if (!invoke) {
      return { success: false, error: 'Not running in Tauri environment' }
    }
    const data = args ? await invoke<T>(cmd, args) : await invoke<T>(cmd)
    return { success: true, data }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ---- snapshot-incoming 事件接收（对端 PUT /snapshot 后由 Rust emit）----
// Rust touchpoints.rs 收到快照后只 emit("snapshot-incoming", body)，不落盘；
// 前端在此注册一次监听并缓存载荷，由 takeIncomingSnapshot() 一次性消费。
let incomingSnapshot: string | null = null
let _incomingListenerRegistered = false

type ListenFn = typeof import('@tauri-apps/api/event').listen
let _listen: ListenFn | null = null
let _listenInitialized = false

/** 懒加载 Tauri 事件 listen（与 getInvoke 同构，避免非 Tauri 环境顶层导入崩） */
async function getListener(): Promise<ListenFn | null> {
  if (_listenInitialized) return _listen
  _listenInitialized = true
  try {
    const mod = await import('@tauri-apps/api/event')
    _listen = mod.listen
  } catch {
    _listen = null
  }
  return _listen
}

/**
 * 确保 snapshot-incoming 监听已注册（幂等，仅 Tauri 环境）。
 * 导出供开服路径在 invoke 之前预注册：Rust 收到 PUT 当刻即 emit 且不缓存事件，
 * Tauri 事件不缓冲——若等用户点「拉取」才注册，emit 已发生、快照丢失（R1 竞态）。
 */
export async function ensureIncomingListener(): Promise<void> {
  if (_incomingListenerRegistered || !hasCapability('tauriApi')) return
  const listen = await getListener()
  if (!listen) return
  try {
    await listen<string>('snapshot-incoming', (e) => {
      incomingSnapshot = e.payload as string
    })
    _incomingListenerRegistered = true
  } catch {
    // 注册失败不阻断，下次仍可重试
  }
}

/** 在本机指定端口开启局域网快照接收服务（仅本地边界绑定） */
export async function startLanSnapshotServer(
  port: number,
  bindHost?: string,
  token = '',
): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '局域网接续在移动端不可用' }
  }
  // R1：必须在开服前完成监听注册。Rust 收到对端 PUT 当刻就 emit("snapshot-incoming")，
  // 且 Tauri 事件不缓冲；若等用户点「从对端拉取」才注册，事件早已丢失。
  // ensureIncomingListener 幂等，重复开服不会重复注册。
  await ensureIncomingListener()
  // bind_lan：仅当显式指定非回环地址时为 true（绑 0.0.0.0 供局域网配对）；
  // 不传 / 127.0.0.1 / localhost / ::1 一律仅绑本机。token 必填且非空——
  // Rust 侧 auth_guard 对空 token 拒绝全部请求（fail-closed）。
  const host = (bindHost ?? '').trim().toLowerCase()
  const bindLan = !!bindHost && !['127.0.0.1', 'localhost', '::1'].includes(host)
  return safeInvoke<void>('start_pairing_server', { port, bind_lan: bindLan, token })
}

/** 关闭本机局域网快照接收服务 */
export async function stopLanSnapshotServer(): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true }
  }
  return safeInvoke<void>('stop_pairing_server')
}

/** 取回对端经局域网推送进本机 incoming 的快照（一次性消费；无则 failure） */
export async function takeIncomingSnapshot(): Promise<CommandResult<string | null>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '局域网接续在移动端不可用' }
  }
  await ensureIncomingListener()
  const value = incomingSnapshot
  if (value === null) {
    return { success: false, error: '没有待接续的快照（对端尚未推送）' }
  }
  // 一次性消费：取回后立即清空，避免重复导入覆盖本机新数据
  incomingSnapshot = null
  return { success: true, data: value }
}

/**
 * 取回对端推送进本机的快照并真实接续（覆盖本机当前数据）。
 * 失败返回 success:false；对端尚未推送返回 success:false（error 提示）。
 */
export async function importIncomingSnapshot(): Promise<CommandResult<boolean>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '局域网接续在移动端不可用' }
  }
  const res = await takeIncomingSnapshot()
  if (!res.success) {
    return { success: false, error: res.error ?? '取回快照失败' }
  }
  if (!res.data) {
    return { success: false, error: '没有待接续的快照（对端尚未推送）' }
  }
  try {
    // 与 modules/sync/transport.ts 的 SNAPSHOT_FORMAT 保持一致（'hf-snapshot/v1'）
    const blob = JSON.parse(res.data) as {
      format: string
      exportedAt: string
      schema: Record<string, unknown>
    }
    if (blob.format !== 'hf-snapshot/v1') {
      return { success: false, error: `不支持的快照格式：${blob.format}` }
    }
    storage.importAllData(blob.schema)
    return { success: true, data: true }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : '快照解析失败' }
  }
}

/**
 * 本机发布一份待对端「扫码拉取」的快照（写入后端 shared，供对端经 GET /snapshot 取得）。
 * 用于「扫码即配对」：源端把完整 SnapshotBlob JSON 发布到本机 pairing 服务，
 * 目标端扫码得到本机 URL 后直接 GET /snapshot 拉取并导入，全程零手动填 IP。
 */
export async function publishSharedSnapshot(snapshotJson: string): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '局域网接续在移动端不可用' }
  }
  return safeInvoke<void>('set_share_payload', { payload: snapshotJson })
}
