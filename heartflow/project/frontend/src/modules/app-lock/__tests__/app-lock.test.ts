// 应用锁测试：默认关 / setup 指纹（不存明文）/ 校验 / 改密 / 关闭 / 会话态
import { describe, it, expect, beforeEach, vi } from 'vitest'

const hoisted = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return { store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (hoisted.store.has(k) ? hoisted.store.get(k) : d),
    setKV: (k: string, v: unknown) => void hoisted.store.set(k, v),
    removeKV: (k: string) => void hoisted.store.delete(k),
  },
}))

import {
  useAppLock,
  resetAppLockStore,
  verifyLockConfig,
  isLockConfigured,
  fingerprintLockPassword,
  APP_LOCK_KEYS,
  type AppLockConfig,
} from '../index'

describe('应用锁（启动锁 + 书架锁，默认关）', () => {
  beforeEach(() => {
    hoisted.store.clear()
    resetAppLockStore()
  })

  it('默认关：两把锁均未配置，isLocked=false', () => {
    const lock = useAppLock()
    expect(lock.isConfigured('startup')).toBe(false)
    expect(lock.isConfigured('shelf')).toBe(false)
    expect(lock.isLocked('startup')).toBe(false)
    expect(lock.isLocked('shelf')).toBe(false)
  })

  it('setup 后只存指纹不存明文，且同会话已解锁', () => {
    const lock = useAppLock()
    expect(lock.setup('startup', 'secret123', '提示')).toBe(true)
    expect(lock.isConfigured('startup')).toBe(true)
    expect(lock.isLocked('startup')).toBe(false) // setup 视为已解锁
    const raw = hoisted.store.get(APP_LOCK_KEYS.startup) as AppLockConfig
    expect(raw.passwordHash).toBe(fingerprintLockPassword('secret123', raw.salt))
    expect(JSON.stringify(raw)).not.toContain('secret123')
    expect(raw.hint).toBe('提示')
  })

  it('校验正确/错误密码；错误不解锁', () => {
    const lock = useAppLock()
    lock.setup('shelf', 'mypwd')
    lock.lock('shelf') // 模拟刷新后重新上锁
    expect(lock.isLocked('shelf')).toBe(true)
    expect(lock.unlock('shelf', 'wrong')).toBe(false)
    expect(lock.isLocked('shelf')).toBe(true)
    expect(lock.unlock('shelf', 'mypwd')).toBe(true)
    expect(lock.isLocked('shelf')).toBe(false)
  })

  it('两把锁相互独立', () => {
    const lock = useAppLock()
    lock.setup('startup', 'a')
    expect(lock.isConfigured('shelf')).toBe(false)
    lock.setup('shelf', 'b')
    lock.lock('startup')
    expect(lock.isLocked('startup')).toBe(true)
    expect(lock.isLocked('shelf')).toBe(false)
    expect(lock.verify('startup', 'a')).toBe(true)
    expect(lock.verify('shelf', 'b')).toBe(true)
  })

  it('改密码需旧密码正确；旧密码错则不改', () => {
    const lock = useAppLock()
    lock.setup('startup', 'old')
    expect(lock.changePassword('startup', 'bad', 'new')).toBe(false)
    expect(lock.verify('startup', 'old')).toBe(true)
    expect(lock.changePassword('startup', 'old', 'new', 'h2')).toBe(true)
    expect(lock.verify('startup', 'new')).toBe(true)
    expect(lock.verify('startup', 'old')).toBe(false)
  })

  it('关闭需密码正确；关闭后回到未配置（默认关）态', () => {
    const lock = useAppLock()
    lock.setup('shelf', 'pw')
    expect(lock.disable('shelf', 'wrong')).toBe(false)
    expect(lock.isConfigured('shelf')).toBe(true)
    expect(lock.disable('shelf', 'pw')).toBe(true)
    expect(lock.isConfigured('shelf')).toBe(false)
    expect(lock.isLocked('shelf')).toBe(false)
  })

  it('纯函数 verifyLockConfig 对空配置/未启用返回 false', () => {
    expect(verifyLockConfig(null, 'x')).toBe(false)
    expect(verifyLockConfig({ enabled: false, passwordHash: 'h', salt: 's' }, 'x')).toBe(false)
    expect(isLockConfigured({ enabled: true, passwordHash: '', salt: 's' })).toBe(false)
  })
})
