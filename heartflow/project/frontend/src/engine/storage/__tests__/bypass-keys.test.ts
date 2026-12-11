// 旁路 localStorage 键 · 备份链登记测试（数据模型普查 P1）
import { describe, it, expect, vi, afterEach } from 'vitest'

function createMockStorage() {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
  }
}

let mockLocalStorage: ReturnType<typeof createMockStorage>

async function freshStorage() {
  mockLocalStorage = createMockStorage()
  ;(globalThis as any).localStorage = mockLocalStorage
  vi.resetModules()
  const core = await import('../core')
  core.invalidateCache()
  const kv = await import('../kv')
  const bypass = await import('../bypass-keys')
  return { core, kv, bypass }
}

afterEach(() => {
  delete (globalThis as any).localStorage
})

describe('bypass-keys · 备份链登记', () => {
  it('四键登记完整（含后端开关）', async () => {
    const { bypass } = await freshStorage()
    expect([...bypass.BYPASS_KEY_NAMES]).toEqual([
      'hf:storage:sqlite-envelope',
      'hf:scheduled_reminders',
      'hf:wallpaper_rotator',
      'hf:webauthn_credential',
    ])
  })

  it('exportAllData 快照含 __bypass 四键真实值', async () => {
    const { kv } = await freshStorage()
    localStorage.setItem('hf:scheduled_reminders', '{"enabled":true}')
    const snap = kv.exportAllData()
    expect(snap.__bypass).toBeDefined()
    expect(snap.__bypass!['hf:scheduled_reminders']).toBe('{"enabled":true}')
    expect(snap.__bypass!['hf:wallpaper_rotator']).toBeNull()
  })

  it('importAllData 恢复旁路键，且 __bypass 不污染主 Schema', async () => {
    const { kv, core } = await freshStorage()
    localStorage.setItem('hf:webauthn_credential', 'cred-abc')
    const snap = kv.exportAllData()
    localStorage.removeItem('hf:webauthn_credential')
    expect(localStorage.getItem('hf:webauthn_credential')).toBeNull()

    kv.importAllData(snap)
    expect(localStorage.getItem('hf:webauthn_credential')).toBe('cred-abc')
    expect(core.loadSchema().kvStore).not.toHaveProperty('__bypass')
  })

  it('clearAll 清除全部旁路键', async () => {
    const { core, bypass } = await freshStorage()
    for (const key of bypass.BYPASS_KEY_NAMES) localStorage.setItem(key, '1')
    core.clearAll()
    for (const key of bypass.BYPASS_KEY_NAMES) {
      expect(localStorage.getItem(key)).toBeNull()
    }
  })

  it('旧快照缺 __bypass 时不误清现有旁路键', async () => {
    const { kv } = await freshStorage()
    localStorage.setItem('hf:wallpaper_rotator', '{"keep":true}')
    const snap = kv.exportAllData() as unknown as Record<string, unknown>
    delete snap.__bypass
    kv.importAllData(snap)
    expect(localStorage.getItem('hf:wallpaper_rotator')).toBe('{"keep":true}')
  })
})
