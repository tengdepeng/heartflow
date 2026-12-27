// ============================================================
// 书签后台保活桥接（Rust: src-tauri/src/bookmark_keeper.rs）
//
// 职责：
//   - 封装 8 个 Tauri commands，非 Tauri 环境统一安全降级（返回 null / false）
//   - 提供与 Rust canonical_bookmark_url 同口径的 URL 规范化纯函数
//   - 把 Bookmark[] 转成保活清单（只读：不改书签本体）
//   - 防抖同步：书签保存后自动把清单交给 Rust 调度器
// ============================================================

import type { Bookmark } from './bookmarks'
import { getTauriInvoke } from '../../engine/tauri-invoke'

export interface KeeperSyncItem {
  url: string
  title: string
  enabled: boolean
  intervalDays?: number | null
}

export interface KeeperState {
  url: string
  title: string
  enabled: boolean
  interval_days: number
  last_checked_at: number | null
  last_success_at: number | null
  last_error: string
  content_hash: string
  version_count: number
  attempts: number
  next_retry_at: number | null
  updated_at: number
}

export interface KeeperVersion {
  version_no: number
  content_hash: string
  title: string
  html_rel: string
  md_rel: string
  created_at: number
  bytes: number
}

export interface KeeperStatus {
  enabled: boolean
  interval_days: number
  total: number
  checked: number
  changed: number
  failed: number
  queued: number
  total_bytes: number
  items: KeeperState[]
}

export interface KeeperRefreshResult {
  state: KeeperState
  changed: boolean
  message: string
}

const DEFAULT_DAYS = 7
const MIN_DAYS = 1
const MAX_DAYS = 365

/** 与 Rust canonical_bookmark_url 同口径：仅 http(s)、去 hash；SSRF 字面量由 Rust 侧二次校验 */
export function normalizeKeeperUrl(raw: string): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  const withoutHash = trimmed.split('#')[0]
  try {
    const u = new URL(withoutHash)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return withoutHash
  } catch {
    return ''
  }
}

/** 把书签列表转成保活清单；重复 URL 去重，无效/非 http(s) 链接跳过 */
export function keeperItemsFromBookmarks(list: readonly Bookmark[]): KeeperSyncItem[] {
  const seen = new Set<string>()
  const out: KeeperSyncItem[] = []
  for (const b of list) {
    const url = normalizeKeeperUrl(b?.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    out.push({ url, title: String(b.title || '').trim(), enabled: true })
  }
  return out
}

export function clampKeeperDays(days: unknown): number {
  const n = Number(days)
  if (!Number.isFinite(n)) return DEFAULT_DAYS
  return Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(n)))
}

export function formatKeeperBytes(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function formatKeeperTime(ms: number | null | undefined): string {
  if (!ms) return '尚未检查'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '尚未检查'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function keeperSummary(status: KeeperStatus | null): string {
  if (!status) return '未启用'
  const parts = [`${status.total} 条`]
  if (status.checked) parts.push(`已检 ${status.checked}`)
  if (status.changed) parts.push(`留存 ${status.changed}`)
  if (status.failed) parts.push(`失败 ${status.failed}`)
  if (status.total_bytes) parts.push(formatKeeperBytes(status.total_bytes))
  return parts.join(' · ')
}

async function callKeeper<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    const invoke = await getTauriInvoke()
    if (!invoke) return null
    return await invoke<T>(cmd, args)
  } catch {
    return null
  }
}

/** Rust 侧返回 Result<(), String> 的命令：成功 resolve undefined/null，失败 reject */
async function callKeeperVoid(cmd: string, args?: Record<string, unknown>): Promise<boolean> {
  try {
    const invoke = await getTauriInvoke()
    if (!invoke) return false
    await invoke(cmd, args)
    return true
  } catch {
    return false
  }
}

/** 同步保活清单（只读：Rust 侧绝不覆盖正文哈希/版本/错误，也不删历史） */
export async function syncKeeperItems(items: KeeperSyncItem[]): Promise<number> {
  const n = await callKeeper<number>('cmd_bk_keeper_sync', { items })
  return typeof n === 'number' ? n : 0
}

export async function syncKeeperFromBookmarks(list: readonly Bookmark[]): Promise<number> {
  const items = keeperItemsFromBookmarks(list)
  if (!items.length) return 0
  return syncKeeperItems(items)
}

export async function getKeeperStatus(): Promise<KeeperStatus | null> {
  const raw = await callKeeper<string>('cmd_bk_keeper_status')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as KeeperStatus
    return Array.isArray(parsed.items) ? parsed : null
  } catch {
    return null
  }
}

export async function setKeeperGlobal(opts: {
  enabled?: boolean
  intervalDays?: number
}): Promise<boolean> {
  const args: Record<string, unknown> = {}
  if (opts.enabled !== undefined) args.enabled = opts.enabled
  if (opts.intervalDays !== undefined) args.intervalDays = clampKeeperDays(opts.intervalDays)
  return callKeeperVoid('cmd_bk_keeper_set_global', args)
}

export async function setKeeperItem(
  url: string,
  opts: { enabled?: boolean; intervalDays?: number }
): Promise<boolean> {
  const canonical = normalizeKeeperUrl(url)
  if (!canonical) return false
  const args: Record<string, unknown> = { url: canonical }
  if (opts.enabled !== undefined) args.enabled = opts.enabled
  if (opts.intervalDays !== undefined) args.intervalDays = clampKeeperDays(opts.intervalDays)
  return callKeeperVoid('cmd_bk_keeper_set', args)
}

/** 立即重抓一条（含失败重试），与后台队列共用唯一索引避免重复任务 */
export async function refreshKeeperItem(url: string): Promise<KeeperRefreshResult | null> {
  const canonical = normalizeKeeperUrl(url)
  if (!canonical) return null
  const raw = await callKeeper<string>('cmd_bk_keeper_refresh', { url: canonical })
  if (!raw) return null
  try {
    return JSON.parse(raw) as KeeperRefreshResult
  } catch {
    return null
  }
}

export async function listKeeperVersions(url: string): Promise<KeeperVersion[]> {
  const canonical = normalizeKeeperUrl(url)
  if (!canonical) return []
  const raw = await callKeeper<string>('cmd_bk_keeper_versions', { url: canonical })
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as KeeperVersion[]) : []
  } catch {
    return []
  }
}

/** 读取历史快照 HTML，仅用于 sandbox iframe 离线查看 */
export async function readKeeperVersion(url: string, versionNo: number): Promise<string | null> {
  const canonical = normalizeKeeperUrl(url)
  if (!canonical) return null
  return callKeeper<string>('cmd_bk_keeper_read_version', { url: canonical, versionNo })
}

export async function removeKeeperItem(url: string): Promise<boolean> {
  const canonical = normalizeKeeperUrl(url)
  if (!canonical) return false
  return callKeeperVoid('cmd_bk_keeper_remove', { url: canonical })
}

// 防抖同步：书签保存后 1.2s 合并一次 IPC，避免批量导入时上百次调用
let syncTimer: ReturnType<typeof setTimeout> | null = null

export function scheduleKeeperSync(provider: () => readonly Bookmark[]): void {
  if (syncTimer) clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncTimer = null
    void syncKeeperFromBookmarks(provider())
  }, 1200)
  // Vitest / Node 下不因定时器挂起进程
  const maybeUnref = syncTimer as unknown as { unref?: () => void }
  maybeUnref.unref?.()
}
