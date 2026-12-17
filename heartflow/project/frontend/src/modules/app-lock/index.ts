// ============================================================
// 应用锁（静读天下借鉴清单 P3）· 全局启动锁 + 书架锁 · 默认关
// ------------------------------------------------------------
// 与既有 usePrivacyLock（守护账本）、useRoomLock（按房间）完全独立，
// 各自一份配置，互不干扰、不改其行为。
//
// 默认关：两把锁的配置缺省 null，未 setup 即没有任何遮罩/拦截。
// 仅存指纹不存明文（复用 crypto-utils.hashHex + randomSalt，与隐私锁同强度）；
// 诚实边界：本地混淆级口令校验，不是系统级加密，别当真安全。
//
// 会话态：解锁为内存态（刷新/冷启动后重新上锁），符合启动锁语义。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { hashHex, randomSalt } from '../reward/crypto-utils'

export type AppLockKind = 'startup' | 'shelf'

export interface AppLockConfig {
  enabled: boolean
  passwordHash: string
  salt: string
  hint?: string
}

export const APP_LOCK_KEYS: Record<AppLockKind, string> = {
  startup: 'hf:app-lock:startup',
  shelf: 'hf:app-lock:shelf',
}

// ---- 纯函数 ----

export function fingerprintLockPassword(password: string, salt: string): string {
  return hashHex(password, salt, 768)
}

export function verifyLockConfig(config: AppLockConfig | null | undefined, password: string): boolean {
  if (!config || !config.enabled || !config.passwordHash) return false
  return fingerprintLockPassword(password, config.salt) === config.passwordHash
}

export function isLockConfigured(config: AppLockConfig | null | undefined): boolean {
  return !!config && config.enabled && !!config.passwordHash
}

// ---- 存储 + 会话态（模块级单例，跨组件一致）----

function loadConfig(kind: AppLockKind): AppLockConfig | null {
  const raw = storage.getKV<AppLockConfig | null>(APP_LOCK_KEYS[kind], null)
  return raw && typeof raw === 'object' ? { ...raw } : null
}

const startupConfig = ref<AppLockConfig | null>(loadConfig('startup'))
const shelfConfig = ref<AppLockConfig | null>(loadConfig('shelf'))

/** 本会话已解锁的锁种（内存态，刷新后清空 → 重新上锁） */
const unlocked = ref<Set<AppLockKind>>(new Set())

/** 测试用：重载存储并清空会话解锁集，避免用例串味 */
export function resetAppLockStore(): void {
  startupConfig.value = loadConfig('startup')
  shelfConfig.value = loadConfig('shelf')
  unlocked.value = new Set()
}

function configRef(kind: AppLockKind) {
  return kind === 'startup' ? startupConfig : shelfConfig
}

export function useAppLock() {
  function getConfig(kind: AppLockKind): AppLockConfig | null {
    return configRef(kind).value
  }

  function isConfigured(kind: AppLockKind): boolean {
    return isLockConfigured(configRef(kind).value)
  }

  function isLocked(kind: AppLockKind): boolean {
    return isConfigured(kind) && !unlocked.value.has(kind)
  }

  function getHint(kind: AppLockKind): string | undefined {
    return configRef(kind).value?.hint
  }

  /** 设置/重置某把锁的密码（覆盖式，setup 后视为已解锁当前会话） */
  function setup(kind: AppLockKind, password: string, hint?: string): boolean {
    if (!password) return false
    const salt = randomSalt()
    configRef(kind).value = {
      enabled: true,
      passwordHash: fingerprintLockPassword(password, salt),
      salt,
      hint: hint || undefined,
    }
    storage.setKV(APP_LOCK_KEYS[kind], configRef(kind).value)
    unlocked.value = new Set([...unlocked.value, kind])
    return true
  }

  function changePassword(kind: AppLockKind, oldPwd: string, newPwd: string, hint?: string): boolean {
    if (!verifyLockConfig(configRef(kind).value, oldPwd)) return false
    return setup(kind, newPwd, hint)
  }

  function disable(kind: AppLockKind, password: string): boolean {
    if (!verifyLockConfig(configRef(kind).value, password)) return false
    configRef(kind).value = null
    storage.setKV(APP_LOCK_KEYS[kind], null)
    const next = new Set(unlocked.value)
    next.delete(kind)
    unlocked.value = next
    return true
  }

  function unlock(kind: AppLockKind, password: string): boolean {
    if (!verifyLockConfig(configRef(kind).value, password)) return false
    unlocked.value = new Set([...unlocked.value, kind])
    return true
  }

  function lock(kind: AppLockKind): void {
    const next = new Set(unlocked.value)
    next.delete(kind)
    unlocked.value = next
  }

  function verify(kind: AppLockKind, password: string): boolean {
    return verifyLockConfig(configRef(kind).value, password)
  }

  function load(): void {
    startupConfig.value = loadConfig('startup')
    shelfConfig.value = loadConfig('shelf')
  }

  return {
    startupConfig,
    shelfConfig,
    locked: computed(() => isLocked('startup')),
    shelfLocked: computed(() => isLocked('shelf')),
    isConfigured,
    isLocked,
    getConfig,
    getHint,
    setup,
    changePassword,
    disable,
    unlock,
    lock,
    verify,
    load,
  }
}
