// ============================================================
// WebDAV 可选备份（静读天下借鉴清单 P3）· 用户主动导出的加密快照
// ------------------------------------------------------------
// 宪法第 1 条「本地私有」的三重防线：
//   1) 默认关：hf:webdav-backup-on 缺省 false，不开则本模块所有上传函数
//      直接返回 disabled，一个字节都不发；
//   2) 用户主动：没有定时器、没有后台轮询——只有点「立即备份」才走一次
//      uploadEncryptedBackup()；不开/不点 = 零出网；
//   3) 只传密文：复用 external-room/sync 的 buildSnapshot（AES-GCM 口令加密），
//      WebDAV 服务器拿到的是 SyncFilePayload 密文，看不到任何明文笔记。
//
// 配置（URL / 用户 / 口令 / 加密口令）只存本地 KV，不上传、不回传。
// Rust 命令 cmd_webdav_put 只负责 PUT 密文到用户自建地址（默认 SSRF fail-closed）。
// ============================================================

import { safeInvoke } from '../../engine/tauri-bridge'
import { storage } from '../../engine/storage'
import {
  buildSnapshot,
  serializeSnapshot,
  type SyncFilePayload,
} from '../external-room/sync'

// ---- KV 键（须登记 check-kv-registry.mjs 基线）----
const KV_ON = 'hf:webdav-backup-on'
const KV_URL = 'hf:webdav-url'
const KV_USER = 'hf:webdav-user'
const KV_PASS = 'hf:webdav-pass'
const KV_SYNC_PASS = 'hf:webdav-sync-pass'
const KV_LAST_AT = 'hf:webdav-last-at'
const KV_LAST_ERROR = 'hf:webdav-last-error'

export interface WebDavConfig {
  enabled: boolean
  url: string
  username: string
  password: string
  /** 快照加密口令（与 CloudSync 可不同；留空则不允许备份） */
  syncPassphrase: string
  lastAt: string | null
  lastError: string | null
}

export type UploadOutcome =
  | { ok: true; status: number; bytes: number; uploadedAt: string }
  | { ok: false; reason: 'disabled' | 'incomplete' | 'encryption-failed' | 'not-tauri' | 'network'; message: string }

/** 读取本地 WebDAV 配置（所有字段默认安全值）。 */
export function getWebDavConfig(): WebDavConfig {
  return {
    enabled: storage.getKV<boolean>(KV_ON, false),
    url: storage.getKV<string>(KV_URL, ''),
    username: storage.getKV<string>(KV_USER, ''),
    password: storage.getKV<string>(KV_PASS, ''),
    syncPassphrase: storage.getKV<string>(KV_SYNC_PASS, ''),
    lastAt: storage.getKV<string | null>(KV_LAST_AT, null),
    lastError: storage.getKV<string | null>(KV_LAST_ERROR, null),
  }
}

export function setWebDavEnabled(on: boolean): void {
  storage.setKV(KV_ON, on)
}

/** 保存配置（口令仅存本地 KV，不出网）。 */
export function saveWebDavConfig(patch: Partial<Pick<WebDavConfig, 'url' | 'username' | 'password' | 'syncPassphrase'>>): void {
  if (patch.url !== undefined) storage.setKV(KV_URL, patch.url.trim())
  if (patch.username !== undefined) storage.setKV(KV_USER, patch.username.trim())
  if (patch.password !== undefined) storage.setKV(KV_PASS, patch.password)
  if (patch.syncPassphrase !== undefined) storage.setKV(KV_SYNC_PASS, patch.syncPassphrase)
}

/** 清除上次错误标记（下次备份成功后自动调用）。 */
function clearLastError(): void {
  storage.removeKV(KV_LAST_ERROR)
}

/** 是否具备上传所需的最小配置（开关由调用方单独判定）。 */
export function hasRequiredConfig(cfg: WebDavConfig): boolean {
  return Boolean(cfg.url.trim() && cfg.username.trim() && cfg.password && cfg.syncPassphrase)
}

/**
 * 用户主动触发的一次性加密备份上传。
 * - 未开启 → disabled，零请求；
 * - 配置不全 → incomplete，零请求；
 * - 仅在 Tauri 桌面端可用（Web/移动端无原生 HTTP 出站命令）；
 * - 上传内容为 AES-GCM 密文，失败原因写入本地 KV 供 UI 展示。
 */
export async function uploadEncryptedBackup(device = ''): Promise<UploadOutcome> {
  const cfg = getWebDavConfig()
  if (!cfg.enabled) {
    return { ok: false, reason: 'disabled', message: 'WebDAV 备份未开启' }
  }
  if (!hasRequiredConfig(cfg)) {
    return { ok: false, reason: 'incomplete', message: '请先填写 WebDAV 地址、账号、密码与快照加密口令' }
  }

  let payload: SyncFilePayload
  try {
    payload = await buildSnapshot(cfg.syncPassphrase, device)
  } catch (e) {
    return {
      ok: false,
      reason: 'encryption-failed',
      message: `快照加密失败：${e instanceof Error ? e.message : String(e)}`,
    }
  }
  const content = serializeSnapshot(payload)

  const filename = `heartflow-sync-${payload.syncedAt.slice(0, 10)}.json`
  const res = await safeInvoke<{ ok: boolean; status: number; bytes: number }>(
    'cmd_webdav_put',
    {
      url: cfg.url.trim(),
      username: cfg.username.trim(),
      password: cfg.password,
      filename,
      content,
    },
  )

  if (!res.success) {
    const message = res.error || '上传失败'
    storage.setKV(KV_LAST_ERROR, message)
    const reason = message.includes('Tauri environment') ? 'not-tauri' : 'network'
    return { ok: false, reason, message }
  }

  clearLastError()
  storage.setKV(KV_LAST_AT, new Date().toISOString())
  const data = res.data
  return {
    ok: true,
    status: data?.status ?? 200,
    bytes: data?.bytes ?? content.length,
    uploadedAt: payload.syncedAt,
  }
}

/** 清除全部本地配置（含口令）——退出/撤销 backup 用。 */
export function clearWebDavConfig(): void {
  for (const key of [KV_ON, KV_URL, KV_USER, KV_PASS, KV_SYNC_PASS, KV_LAST_AT, KV_LAST_ERROR]) {
    storage.removeKV(key)
  }
}
