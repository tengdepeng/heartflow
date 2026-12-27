// ============================================================
// 回归：Tauri release 平台判定 + 旧 localStorage 数据迁移
// ------------------------------------------------------------
// 背景：@tauri-apps/api 2.12 的 isTauri() 仅读 globalThis.isTauri，
// 未开 withGlobalTauri 的 release WebView 恒为 false → 平台被误判为 web，
// 主存储落到 localStorage（约 5MB 配额），文件后端与 52MB 数据完全未加载。
// 本测试锁定：① __TAURI_INTERNALS__ 存在即判定 tauri；
// ② 切回文件后端且文件为空时，旧 localStorage 数据自动迁入文件不丢失。
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  saved: [] as string[],
  invoke: vi.fn(async (cmd: string, args?: Record<string, unknown>): Promise<string | undefined> => {
    if (cmd === 'cmd_load_storage') return ''
    if (cmd === 'cmd_save_storage') {
      h.saved.push(String(args?.data ?? ''))
      return undefined
    }
    return undefined
  }),
}))

vi.mock('@tauri-apps/api/core', () => ({ invoke: h.invoke, isTauri: () => false }))

let legacyRaw = ''
let store: Record<string, string> = {}

beforeEach(() => {
  vi.resetModules()
  h.saved.length = 0
  h.invoke.mockClear()
  legacyRaw = JSON.stringify({
    version: 10,
    sessions: [{ id: 'legacy-sess', status: 'completed', elapsed: 60000 }],
    notes: [{ id: 'legacy-note', title: '老数据', content: '不能丢' }],
  })
  store = { 'heartflow:storage': legacyRaw }
  ;(window as any).__TAURI_INTERNALS__ = { invoke: h.invoke }
  ;(globalThis as any).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = String(v) },
    removeItem: (k: string) => { delete store[k] },
    clear: () => { store = {} },
  }
})

afterEach(() => {
  delete (window as any).__TAURI_INTERNALS__
})

describe('Tauri release 平台判定与旧数据迁移', () => {
  it('存在 __TAURI_INTERNALS__ 时 initPlatform 判定为 tauri（不依赖 globalThis.isTauri）', async () => {
    const platform = await import('../../../utils/platform')
    const info = await platform.initPlatform()
    expect(info.type).toBe('tauri')
    expect(platform.isTauriRuntime()).toBe(true)
    expect(platform.isTauri()).toBe(true)
  })

  it('文件为空时把旧 localStorage 整库迁入明文文件，并读回完整数据', async () => {
    const core = await import('../core')
    expect(core.getStorageBackend()).toBe('tauri-plaintext')
    await core.initStorage()
    // 读空文件 → 落盘旧数据到明文文件 → 载入内存
    expect(h.saved.length).toBeGreaterThanOrEqual(1)
    const written = JSON.parse(h.saved[h.saved.length - 1])
    expect(written.notes[0].id).toBe('legacy-note')
    expect(written.notes[0].content).toBe('不能丢')
    const schema = core.loadSchema()
    expect(schema.sessions.length).toBe(1)
    expect(schema.notes.length).toBe(1)
    expect(schema.notes[0].title).toBe('老数据')
    // localStorage 副本不删（可回退）
    expect(store['heartflow:storage']).toBe(legacyRaw)
  })

  it('文件已有数据时不执行迁移（不覆盖磁盘现有库）', async () => {
    const raw = JSON.stringify({ version: 10, sessions: [], notes: [{ id: 'disk-note', title: '磁盘数据', content: 'ok' }] })
    h.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'cmd_load_storage') return raw
      if (cmd === 'cmd_save_storage') h.saved.push(String(args?.data ?? ''))
      return undefined
    })
    const core = await import('../core')
    await core.initStorage()
    expect(h.saved.length).toBe(0)
    expect(core.loadSchema().notes[0].id).toBe('disk-note')
    expect(core.loadSchema().sessions.length).toBe(0)
  })
})