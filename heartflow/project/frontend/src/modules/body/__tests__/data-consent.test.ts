// ============================================================
// body 域 · 敏感字段授权测试（#117）
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ConsentRequiredError,
  hasConsent,
  normalizeConsent,
  readConsent,
  requireConsent,
  revokeAllConsent,
  setFieldConsent,
  SENSITIVE_FIELDS,
} from '../privacy-consent'
import { clearAll } from '../../../engine/storage/core'
import { PRIVACY_CONSENT_KEY } from '../storage-keys'
import { storage } from '../../../engine/storage'

const NOW = '2026-03-15T02:00:00.000Z'

beforeEach(() => {
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(NOW))
})
afterEach(() => { vi.useRealTimers() })

describe('敏感字段授权', () => {
  it('默认全部关闭，读不到授权时绝不默认放行', () => {
    const consent = readConsent()
    expect(consent.version).toBe(1)
    expect(consent.updatedAt).toBeNull()
    for (const field of SENSITIVE_FIELDS) {
      expect(consent.import[field]).toBe(false)
      expect(consent.export[field]).toBe(false)
    }
    expect(hasConsent('import', ['weight'])).toBe(false)
    expect(() => requireConsent('export', ['cgm'])).toThrow(ConsentRequiredError)
  })

  it('导入与导出授权互相独立，落本地 KV', () => {
    setFieldConsent('import', 'weight', true, NOW)
    expect(hasConsent('import', ['weight'])).toBe(true)
    expect(hasConsent('export', ['weight'])).toBe(false)

    setFieldConsent('export', 'weight', true, NOW)
    expect(hasConsent('export', ['weight'])).toBe(true)
    expect(hasConsent('import', ['weight', 'cgm'])).toBe(false)

    const stored = storage.getKV<unknown>(PRIVACY_CONSENT_KEY, null) as {
      import: Record<string, boolean>
      export: Record<string, boolean>
      updatedAt: string
    }
    expect(stored.import.weight).toBe(true)
    expect(stored.export.weight).toBe(true)
    expect(stored.updatedAt).toBe(NOW)
  })

  it('撤销全部授权后旧授权立即失效', () => {
    setFieldConsent('import', 'weight', true, NOW)
    setFieldConsent('import', 'cgm', true, NOW)
    setFieldConsent('export', 'sleep', true, NOW)

    revokeAllConsent('all', NOW)

    expect(hasConsent('import', ['weight', 'cgm'])).toBe(false)
    expect(hasConsent('export', ['sleep'])).toBe(false)
  })

  it('只撤销一个方向时不影响另一个方向', () => {
    setFieldConsent('import', 'weight', true, NOW)
    setFieldConsent('export', 'weight', true, NOW)

    revokeAllConsent('import', NOW)

    expect(hasConsent('import', ['weight'])).toBe(false)
    expect(hasConsent('export', ['weight'])).toBe(true)
  })

  it('未授权字段写进异常信息，便于用户知道该开哪一个', () => {
    setFieldConsent('import', 'weight', true, NOW)
    try {
      requireConsent('import', ['weight', 'bloodPressure'])
      throw new Error('应当抛 ConsentRequiredError')
    } catch (e) {
      expect(e).toBeInstanceOf(ConsentRequiredError)
      const err = e as ConsentRequiredError
      expect(err.action).toBe('import')
      expect(err.missing).toEqual(['bloodPressure'])
      expect(err.message).toContain('血压')
    }
  })

  it('脏数据归一为未授权，不让缺失字段变成放行', () => {
    const normalized = normalizeConsent({
      version: 1,
      import: { weight: 'yes', cgm: true },
      export: null,
      updatedAt: 42,
    })
    expect(normalized.import.weight).toBe(false)
    expect(normalized.import.cgm).toBe(true)
    expect(normalized.export.weight).toBe(false)
    expect(normalized.updatedAt).toBeNull()
  })
})
