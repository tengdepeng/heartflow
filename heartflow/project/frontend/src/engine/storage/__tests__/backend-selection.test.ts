// ============================================================
// 方案 A（INCR-596 止血）：主存储后端选择回归
// ------------------------------------------------------------
// 即使运行在 Tauri 桌面端、且 Rust SQLite 命令全部就绪
// （sqliteGetAllKv 返回 success），getBackend() 的 inner 也必须是
// PlaintextFileStorageBackend（'tauri-plaintext'），不得是 SQLiteStorageBackend。
// 同时验证 initStorage() 不再发起 SQLite 可用性探测 IPC。
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

// vi.hoisted 让 mock 函数跨 vi.resetModules() 保持稳定引用
const h = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  sqliteGetAllKv: vi.fn(async () => ({ success: true, data: '' })),
}))

vi.mock('../../../utils/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../utils/platform')>()
  return { ...actual, isTauri: h.isTauri }
})

vi.mock('../../../tauri-bridge', () => ({
  sqliteGetAllKv: h.sqliteGetAllKv,
}))

async function freshCore() {
  vi.resetModules()
  return (await import('../core')) as typeof import('../core')
}

describe('方案 A：SQLite 不自动接入主存储路径', () => {
  beforeEach(() => {
    h.isTauri.mockClear()
    h.sqliteGetAllKv.mockClear()
    ;(globalThis as any).localStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    }
  })

  it('Tauri + SQLite 可用时，inner 仍是 PlaintextFileStorageBackend 而非 SQLite', async () => {
    const core = await freshCore()
    // getStorageBackend() 返回 getInner().name，即 getBackend() 的 inner 名
    expect(core.getStorageBackend()).toBe('tauri-plaintext')
    expect(core.getStorageBackend()).not.toBe('sqlite')
    // 确认 Tauri 分支真实命中，而非 mock 未生效
    expect(h.isTauri).toHaveBeenCalled()
  })

  it('initStorage 不再探测 SQLite（零启动 IPC），且仍保持明文后端', async () => {
    const core = await freshCore()
    await expect(core.initStorage()).resolves.toBeUndefined()
    expect(h.sqliteGetAllKv).not.toHaveBeenCalled()
    expect(core.getStorageBackend()).toBe('tauri-plaintext')
  })
})
