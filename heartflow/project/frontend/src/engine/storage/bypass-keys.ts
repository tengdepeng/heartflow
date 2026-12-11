/**
 * 旁路 localStorage 键登记 · 数据模型普查 P1
 *
 * 以下四个键因启动时序或安全边界无法走主 Schema 的 kvStore：
 *   - hf:storage:sqlite-envelope：存储后端开关，必须在 loadSchema 之前读取（鸡生蛋）
 *   - hf:scheduled_reminders：提醒调度配置（原生 localStorage 存量）
 *   - hf:wallpaper_rotator：壁纸轮换配置（原生 localStorage 存量）
 *   - hf:webauthn_credential：WebAuthn credential ID（不是私钥，仅在本地快照内流转）
 *
 * 不登记 ⇒ 这四项不进 exportAllData / 备份加密 / clearAll，换端与清除时静默丢配置。
 * 本模块只做「登记 + 读写 + 清除」，**不改各消费方的存储方式**（零行为变化）；
 * 存量原生 localStorage 数据原样保留，仅被纳入快照回路。
 */

/** 存储后端开关：core.ts 与该注册表共用此键名，避免两处硬编码分叉 */
export const SQLITE_ENVELOPE_KEY = 'hf:storage:sqlite-envelope'

export const BYPASS_KEY_NAMES = [
  SQLITE_ENVELOPE_KEY,
  'hf:scheduled_reminders',
  'hf:wallpaper_rotator',
  'hf:webauthn_credential',
] as const

export type BypassKeyName = (typeof BYPASS_KEY_NAMES)[number]
export type BypassSnapshot = Record<BypassKeyName, string | null>

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** 读取当前旁路键快照（未设置的键为 null）。 */
export function readBypassSnapshot(): BypassSnapshot {
  const ls = storage()
  const out = {} as BypassSnapshot
  for (const key of BYPASS_KEY_NAMES) {
    try {
      out[key] = ls ? ls.getItem(key) : null
    } catch {
      out[key] = null
    }
  }
  return out
}

/**
 * 从快照恢复旁路键。
 * - string ⇒ 写回；null ⇒ 删除；undefined / 其它类型 ⇒ 不动（兼容旧快照缺字段）。
 */
export function writeBypassSnapshot(snapshot: unknown): void {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return
  const ls = storage()
  if (!ls) return
  const src = snapshot as Record<string, unknown>
  for (const key of BYPASS_KEY_NAMES) {
    const value = src[key]
    try {
      if (typeof value === 'string') ls.setItem(key, value)
      else if (value === null) ls.removeItem(key)
    } catch {
      /* 单键失败不影响其余键恢复 */
    }
  }
}

/** 清除全部旁路键（clearAll 调用）。单键失败不阻断整体清除。 */
export function clearBypassSnapshot(): void {
  const ls = storage()
  if (!ls) return
  for (const key of BYPASS_KEY_NAMES) {
    try {
      ls.removeItem(key)
    } catch {
      /* 同上 */
    }
  }
}
