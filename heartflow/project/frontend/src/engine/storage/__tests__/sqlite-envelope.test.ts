// ============================================================
// 方案 B：SQLite 单键信封后端 / 显式开关 / fail-soft 迁移
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StorageSchema } from '../core'
import { SQLiteEnvelopeStorageBackend, STORAGE_ENVELOPE_KEY } from '../sqlite-backend'

const h = vi.hoisted(() => {
  const kv = {} as Record<string, string>
  return {
    kv,
    sqliteGetKv: vi.fn(async (key: string) => ({ success: true, data: kv[key] ?? null })),
    sqliteSetKv: vi.fn(async (key: string, value: string) => {
      kv[key] = value
      return { success: true }
    }),
    sqliteGetKvBatch: vi.fn(async () => ({ success: true, data: {} as Record<string, string | null> })),
    sqliteSetKvBatch: vi.fn(async () => ({ success: true })),
    sqliteDeleteKv: vi.fn(async () => ({ success: true })),
    sqliteDeleteKvBatch: vi.fn(async () => ({ success: true })),
    isTauri: vi.fn(() => true),
    invoke: vi.fn(async (cmd: string): Promise<string> => {
      if (cmd === 'cmd_sqlite_migrate_storage') return '{"status":"migrated"}'
      return ''
    }),
  }
})

vi.mock('../../tauri-bridge', () => ({
  sqliteGetKv: h.sqliteGetKv,
  sqliteSetKv: h.sqliteSetKv,
  sqliteGetKvBatch: h.sqliteGetKvBatch,
  sqliteSetKvBatch: h.sqliteSetKvBatch,
  sqliteDeleteKv: h.sqliteDeleteKv,
  sqliteDeleteKvBatch: h.sqliteDeleteKvBatch,
}))

vi.mock('../../../utils/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../utils/platform')>()
  return { ...actual, isTauri: h.isTauri }
})

vi.mock('@tauri-apps/api/core', () => ({ invoke: h.invoke }))

async function freshCore() {
  vi.resetModules()
  return (await import('../core')) as typeof import('../core')
}

function mkEnvelope(tag = 'a'): StorageSchema {
  return { __hf_enc: 1, primary: `cipher-${tag}`, device: `device-${tag}` } as unknown as StorageSchema
}

let flags: Record<string, string>

beforeEach(() => {
  vi.clearAllMocks()
  for (const k of Object.keys(h.kv)) delete h.kv[k]
  flags = {}
  ;(globalThis as any).localStorage = {
    getItem: vi.fn((k: string) => flags[k] ?? null),
    setItem: vi.fn((k: string, v: string) => { flags[k] = String(v) }),
    removeItem: vi.fn((k: string) => { delete flags[k] }),
    clear: vi.fn(() => { flags = {} }),
  }
  h.isTauri.mockReturnValue(true)
  h.invoke.mockReset()
  h.invoke.mockImplementation(async (cmd: string) => {
    if (cmd === 'cmd_sqlite_migrate_storage') return '{"status":"migrated"}'
    return ''
  })
})

describe('SQLiteEnvelopeStorageBackend 单键语义', () => {
  it('① init() 只调 sqliteGetKv(STORAGE_ENVELOPE_KEY)，不读 schema:* / 批量接口', async () => {
    const raw = JSON.stringify(mkEnvelope())
    h.kv[STORAGE_ENVELOPE_KEY] = raw
    h.kv['schema:config'] = '{"theme":"light"}'

    const backend = new SQLiteEnvelopeStorageBackend()
    await backend.init()

    expect(h.sqliteGetKv).toHaveBeenCalledTimes(1)
    expect(h.sqliteGetKv).toHaveBeenCalledWith(STORAGE_ENVELOPE_KEY)
    expect(h.sqliteGetKvBatch).not.toHaveBeenCalled()
    expect(h.sqliteSetKvBatch).not.toHaveBeenCalled()
    expect(h.kv['schema:config']).toBe('{"theme":"light"}')
    expect(backend.load()).toEqual(mkEnvelope())
  })

  it('② save() flush 后只写单键，不写 schema:*', async () => {
    const backend = new SQLiteEnvelopeStorageBackend()
    const env = mkEnvelope('b')
    backend.save(env)
    await backend.flush()

    expect(h.sqliteSetKv).toHaveBeenCalledTimes(1)
    expect(h.sqliteSetKv).toHaveBeenCalledWith(STORAGE_ENVELOPE_KEY, JSON.stringify(env))
    expect(h.sqliteSetKvBatch).not.toHaveBeenCalled()
    expect(h.kv[STORAGE_ENVELOPE_KEY]).toBe(JSON.stringify(env))
    expect(Object.keys(h.kv)).toEqual([STORAGE_ENVELOPE_KEY])
  })

  it('③ peekRaw() 返回 init 读到的原文，并在 save 后立即更新', async () => {
    const raw = JSON.stringify(mkEnvelope('c'))
    h.kv[STORAGE_ENVELOPE_KEY] = raw
    const backend = new SQLiteEnvelopeStorageBackend()
    await backend.init()
    expect(backend.peekRaw()).toBe(raw)

    const next = mkEnvelope('d')
    backend.save(next)
    expect(backend.peekRaw()).toBe(JSON.stringify(next))
  })

  it('④ clear() 写空字符串而不删除任何键，空串按无数据处理', async () => {
    const backend = new SQLiteEnvelopeStorageBackend()
    backend.save(mkEnvelope('e'))
    await backend.flush()

    backend.clear()
    await backend.flush()

    expect(h.sqliteSetKv).toHaveBeenLastCalledWith(STORAGE_ENVELOPE_KEY, '')
    expect(h.sqliteDeleteKv).not.toHaveBeenCalled()
    expect(h.sqliteDeleteKvBatch).not.toHaveBeenCalled()
    expect(backend.load()).toBeNull()
    expect(backend.peekRaw()).toBeNull()

    const reloaded = new SQLiteEnvelopeStorageBackend()
    await reloaded.init()
    expect(reloaded.load()).toBeNull()
    expect(reloaded.peekRaw()).toBeNull()
  })

  it('load() 未 init 时不触发异步加载', () => {
    const backend = new SQLiteEnvelopeStorageBackend()
    expect(backend.load()).toBeNull()
    expect(h.sqliteGetKv).not.toHaveBeenCalled()
  })
})

describe('显式开关与 fail-soft 迁移', () => {
  it('⑤ 默认 Tauri 仍是 tauri-plaintext；开关打开后是 sqlite-envelope', async () => {
    const before = await freshCore()
    expect(before.getStorageBackend()).toBe('tauri-plaintext')
    expect(before.isSqliteEnvelopeMode()).toBe(false)

    flags['hf:storage:sqlite-envelope'] = '1'
    const after = await freshCore()
    expect(after.isSqliteEnvelopeMode()).toBe(true)
    expect(after.getStorageBackend()).toBe('sqlite-envelope')
  })

  it('⑤b 非 Tauri 下即使有 flag 也仍用 localStorage', async () => {
    h.isTauri.mockReturnValue(false)
    flags['hf:storage:sqlite-envelope'] = '1'
    const core = await freshCore()
    expect(core.getStorageBackend()).toBe('localStorage')
  })

  it('⑥ invoke 抛错时 migrateToSqliteEnvelope() fail-soft 且不打开开关', async () => {
    h.invoke.mockImplementationOnce(async () => { throw new Error('IPC boom') })
    const core = await freshCore()

    await expect(core.migrateToSqliteEnvelope()).resolves.toEqual({
      ok: false,
      error: 'IPC boom',
    })
    expect(core.isSqliteEnvelopeMode()).toBe(false)
    expect(flags['hf:storage:sqlite-envelope']).toBeUndefined()
  })

  it('⑥b 非法 JSON 与非 Tauri 同样返回 ok:false', async () => {
    h.invoke.mockImplementationOnce(async () => 'not-json')
    const core = await freshCore()
    const bad = await core.migrateToSqliteEnvelope()
    expect(bad.ok).toBe(false)
    expect(bad.error).toContain('非法 JSON')

    h.isTauri.mockReturnValue(false)
    const web = await core.migrateToSqliteEnvelope()
    expect(web.ok).toBe(false)
    expect(h.invoke).toHaveBeenCalledTimes(1)
  })

  it('⑥c 成功迁移只返回 status，不改开关', async () => {
    h.invoke.mockImplementationOnce(async () => '{"status":"migrated"}')
    const core = await freshCore()
    await expect(core.migrateToSqliteEnvelope()).resolves.toEqual({ ok: true, status: 'migrated' })
    expect(core.isSqliteEnvelopeMode()).toBe(false)
  })
})

describe('enableSqliteEnvelopeMode 端到端搬运', () => {
  it('⑦ 迁移 empty + JSON 后端有数据 + SQLite 空键 ⇒ 写入当前 schema 后才打开开关', async () => {
    const plain = {
      version: 10,
      config: {},
      sessions: [{ id: 's-json' }],
      kvStore: { marker: 'from-json' },
    }
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'cmd_load_storage') return JSON.stringify(plain)
      if (cmd === 'cmd_sqlite_migrate_storage') return '{"status":"empty"}'
      return ''
    })

    const core = await freshCore()
    await core.initStorage()
    expect(core.getStorageBackend()).toBe('tauri-plaintext')
    expect(core.isSqliteEnvelopeMode()).toBe(false)
    expect(h.kv[STORAGE_ENVELOPE_KEY]).toBeUndefined()

    await expect(core.enableSqliteEnvelopeMode()).resolves.toEqual({ ok: true, status: 'empty' })

    expect(h.sqliteGetKv).toHaveBeenCalledWith(STORAGE_ENVELOPE_KEY)
    expect(h.sqliteSetKv).toHaveBeenCalledTimes(1)
    expect(JSON.parse(h.kv[STORAGE_ENVELOPE_KEY]).kvStore.marker).toBe('from-json')
    expect(core.isSqliteEnvelopeMode()).toBe(true)
    expect(flags['hf:storage:sqlite-envelope']).toBe('1')
  })

  it('⑧ 加密态已解锁：搬运的是 __hf_enc 信封原文，不是解密后的明文 schema', async () => {
    const cipher = { v: 1, salt: 'c2FsdA==', iv: 'aXY=', data: 'ZGF0YQ==' }
    const envelope = { __hf_enc: 1, primary: cipher, device: cipher }
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'cmd_load_storage') return JSON.stringify(envelope)
      return '{"status":"empty"}'
    })

    const core = await freshCore()
    await core.initStorage()
    expect(core.isUnlockRequired()).toBe(true)
    const { setUnlockedState } = await import('../unlock-state')
    setUnlockedState({ passphrase: 'pw', deviceKey: null, encryptionActive: true })
    expect(core.isUnlockRequired()).toBe(false)

    await expect(core.enableSqliteEnvelopeMode()).resolves.toEqual({ ok: true, status: 'empty' })

    const written = JSON.parse(h.kv[STORAGE_ENVELOPE_KEY])
    expect(written.__hf_enc).toBe(1)
    expect(written.primary).toEqual(cipher)
    expect(written.device).toEqual(cipher)
    expect(written.sessions).toBeUndefined()
    expect(written.kvStore).toBeUndefined()
    expect(core.isSqliteEnvelopeMode()).toBe(true)
  })

  it('⑨ 迁移已写入非空信封时不覆盖（避免旧内存态冲掉新数据）', async () => {
    const fresh = { version: 10, config: {}, kvStore: { marker: 'migrated' } }
    h.kv[STORAGE_ENVELOPE_KEY] = JSON.stringify(fresh)
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'cmd_load_storage') {
        return JSON.stringify({ version: 10, config: {}, kvStore: { marker: 'stale-memory' } })
      }
      return '{"status":"migrated"}'
    })

    const core = await freshCore()
    await core.initStorage()
    await expect(core.enableSqliteEnvelopeMode()).resolves.toEqual({ ok: true, status: 'migrated' })

    expect(JSON.parse(h.kv[STORAGE_ENVELOPE_KEY]).kvStore.marker).toBe('migrated')
    expect(h.sqliteSetKv).not.toHaveBeenCalled()
    expect(core.isSqliteEnvelopeMode()).toBe(true)
  })

  it('⑩ 迁移失败 / 加密锁定态均不写 SQLite、不打开开关', async () => {
    h.invoke.mockImplementationOnce(async () => { throw new Error('IPC boom') })
    const coreA = await freshCore()
    const failed = await coreA.enableSqliteEnvelopeMode()
    expect(failed.ok).toBe(false)
    expect(h.sqliteSetKv).not.toHaveBeenCalled()
    expect(coreA.isSqliteEnvelopeMode()).toBe(false)

    const cipher = { v: 1, salt: 'c2FsdA==', iv: 'aXY=', data: 'ZGF0YQ==' }
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'cmd_load_storage') {
        return JSON.stringify({ __hf_enc: 1, primary: cipher, device: cipher })
      }
      return '{"status":"empty"}'
    })
    const coreB = await freshCore()
    await coreB.initStorage()
    const locked = await coreB.enableSqliteEnvelopeMode()
    expect(locked.ok).toBe(false)
    expect(locked.error).toContain('锁定')
    expect(h.sqliteSetKv).not.toHaveBeenCalled()
    expect(coreB.isSqliteEnvelopeMode()).toBe(false)
  })

  it('⑪ 切换前先 flush：cmd_save_storage 必在 migrate 之前调用（防抖脏写不丢）', async () => {
    // 明文后端有未落盘脏写：saveSchema 只更新内存+排防抖定时器，磁盘尚未写
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'cmd_load_storage') return JSON.stringify({ version: 10, config: {}, sessions: [], kvStore: {} })
      if (cmd === 'cmd_sqlite_migrate_storage') return '{"status":"empty"}'
      return ''
    })
    const core = await freshCore()
    await core.initStorage()
    const order: string[] = []
    h.invoke.mockImplementation(async (cmd: string) => {
      order.push(cmd)
      if (cmd === 'cmd_load_storage') return JSON.stringify({ version: 10, config: {}, sessions: [], kvStore: {} })
      if (cmd === 'cmd_sqlite_migrate_storage') return '{"status":"empty"}'
      return ''
    })
    core.saveSchema({ version: 10, config: {}, sessions: [{ id: 'dirty' }], kvStore: {} } as any)

    const result = await core.enableSqliteEnvelopeMode()
    expect(result.ok).toBe(true)
    const saveIdx = order.indexOf('cmd_save_storage')
    const migrateIdx = order.indexOf('cmd_sqlite_migrate_storage')
    expect(saveIdx).toBeGreaterThanOrEqual(0)
    expect(migrateIdx).toBeGreaterThanOrEqual(0)
    // 落盘必须先于迁移，否则防抖窗口内的脏写会被旧磁盘态覆盖
    expect(saveIdx).toBeLessThan(migrateIdx)
  })
})
