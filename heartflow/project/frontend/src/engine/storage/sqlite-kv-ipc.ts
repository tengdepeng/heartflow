// ============================================================
// SQLite KV IPC 辅助 — 供存储核心层读取/写入单键信封
// 直接从 tauri-invoke 获取 invoke，避免 core → tauri-bridge → local-backend → kv → core 循环。
// ============================================================

import type { CommandResult } from '../tauri-bridge'
import { getTauriInvoke } from '../tauri-invoke'

async function invokeSqlite<T>(cmd: string, args?: Record<string, unknown>): Promise<CommandResult<T>> {
  try {
    const invoke = await getTauriInvoke()
    if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
    const data = args ? await invoke<T>(cmd, args) : await invoke<T>(cmd)
    return { success: true, data }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error(`[TauriBridge] ${cmd} 失败:`, message)
    return { success: false, error: message }
  }
}

/** 获取单个键值 */
export function sqliteGetKv(key: string): Promise<CommandResult<string>> {
  return invokeSqlite<string>('cmd_sqlite_get_kv', { key })
}

/** 设置键值 */
export function sqliteSetKv(key: string, value: string): Promise<CommandResult<void>> {
  return invokeSqlite<void>('cmd_sqlite_set_kv', { key, value })
}

/** 批量设置多个键值对（单次 IPC + Rust 侧 SQLite 事务） */
export async function sqliteSetKvBatch(entries: Array<{ key: string; value: string }>): Promise<CommandResult<void>> {
  const invoke = await getTauriInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    await invoke('cmd_sqlite_set_kv_batch', { entries })
    return { success: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 批量获取多个键值（单次 IPC + Rust 侧单次 Mutex 锁 + 共享连接读） */
export async function sqliteGetKvBatch(keys: string[]): Promise<CommandResult<Record<string, string | null>>> {
  const invoke = await getTauriInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_sqlite_get_kv_batch', { keys })
    const parsed = JSON.parse(raw) as Record<string, string | null>
    return { success: true, data: parsed }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 批量删除多个键值（单次 IPC + Rust 侧 SQLite 事务） */
export async function sqliteDeleteKvBatch(keys: string[]): Promise<CommandResult<void>> {
  const invoke = await getTauriInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    await invoke('cmd_sqlite_delete_kv_batch', { keys })
    return { success: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}