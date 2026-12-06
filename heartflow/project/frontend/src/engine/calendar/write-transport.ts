// ============================================================
// 多日历同步 · 外部源写入传输抽象（纯软件层，零凭据）
// ------------------------------------------------------------
// 只负责「把结构化写请求交给某个传输实现」，不判断业务新旧，
// 不持有 OAuth token，不连接任何真实服务。未注入时保持既有
// unsupported 口径：浏览器内仍只能写本地/mock 源。
// ============================================================

import { safeInvoke } from '../tauri-bridge'
import type { CalendarEvent, CalendarSourceKind } from './types'

export interface ICalendarWriteTransportRequest {
  sourceId: string
  kind: CalendarSourceKind
  event: CalendarEvent
  config: Record<string, unknown>
}

export interface ICalendarWriteAck {
  ok: boolean
  status?: string
  error?: string
}

export type TCalendarWriteTransport = (req: ICalendarWriteTransportRequest) => Promise<ICalendarWriteAck>

let injected: TCalendarWriteTransport | null = null

/** 注入测试/未来桌面适配层实现；传 null 恢复默认口径 */
export function setCalendarWriteTransport(transport: TCalendarWriteTransport | null): void {
  injected = typeof transport === 'function' ? transport : null
}

export function getCalendarWriteTransport(): TCalendarWriteTransport | null {
  return injected
}

/** 默认 Tauri 传输：仍走现有 Rust 命令，后端未实现时如实返回失败 */
export const tauriCalendarWriteTransport: TCalendarWriteTransport = async (req) => {
  const res = await safeInvoke<string>('cmd_calendar_upsert_event', {
    source_id: req.sourceId,
    kind: req.kind,
    event_json: JSON.stringify(req.event),
    config_json: JSON.stringify(req.config),
  })
  if (!res.success) {
    return { ok: false, status: 'error', error: res.error ?? '写入命令不可用' }
  }
  try {
    const parsed = JSON.parse(res.data ?? '{}') as ICalendarWriteAck
    if (!parsed.ok) {
      return { ok: false, status: 'error', error: parsed.error ?? '外部源未确认写入' }
    }
    return { ok: true, status: parsed.status ?? 'synced', error: '' }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, status: 'error', error: `写入结果解析失败: ${message}` }
  }
}

/** 内存 mock：只记录请求并返回预定 ack，不产生任何网络/磁盘副作用 */
export function createMockCalendarWriteTransport(ack: ICalendarWriteAck = { ok: true, status: 'synced' }) {
  const calls: ICalendarWriteTransportRequest[] = []
  const transport: TCalendarWriteTransport = async (req) => {
    calls.push(req)
    return ack
  }
  return { transport, calls }
}
