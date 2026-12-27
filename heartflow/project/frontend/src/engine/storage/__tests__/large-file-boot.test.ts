// 回归：Tauri 明文后端加载 51.7MB fixture
// 关键复现：模块加载期（initStorage 完成前）已有消费方调用 loadSchema()，
// 旧实现会把默认空库缓存进 _schemaCache，initStorage 末尾不再重读 ⇒ 空库覆盖磁盘。
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const raw = readFileSync(resolve(__dirname, '../../../../../../audit/_stress_large_storage.json'), 'utf8')
const h = vi.hoisted(() => ({ saves: [] as number[], loads: 0 }))
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => false,
  invoke: vi.fn(async (cmd: string, args?: any) => {
    if (cmd === 'cmd_load_storage') { h.loads++; return raw }
    if (cmd === 'cmd_save_storage') { h.saves.push(String(args?.data ?? '').length); return undefined }
    return undefined
  }),
}))

describe('大文件启动读库（并发 load 合并 + 预初始化缓存失效）', () => {
  it('initStorage 前先调用 loadSchema() 也不会污染缓存；读取合并为 1 次，6000 notes / 20000 sessions 完整保留', async () => {
    ;(window as any).__TAURI_INTERNALS__ = {}
    ;(globalThis as any).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} }
    const core = await import('../core')
    // 模拟模块加载期其他消费方抢先读库（旧实现会缓存默认空库）
    const pre = core.loadSchema()
    expect(pre.notes.length).toBe(0)
    // 模拟启动期模块用默认空库误触发保存：首读完成前必须忽略，不得写盘覆盖
    core.saveSchema(pre)
    core.saveSchema(pre)
    await core.flushStorage()
    const t0 = performance.now()
    await core.initStorage()
    const t1 = performance.now()
    const s = core.loadSchema()
    console.log('[diag] initMs', Math.round(t1 - t0), 'loads', h.loads, 'saves', h.saves.slice(0, 5), 'sessions', s.sessions?.length, 'notes', s.notes?.length)
    expect(s.notes.length).toBe(6000)
    expect(s.sessions.length).toBe(20000)
    expect(s.anchors.length).toBe(6000)
    expect(s.kvStore['extra:2495']).toBeTruthy()
    // 多次并发读取只允许 1 次 cmd_load_storage + 1 次 JSON.parse（不出现解析风暴）
    expect(h.loads).toBe(1)
    expect(h.saves.length).toBe(0)
  }, 30000)
})