// 回归：首页卡片在 10 万条 / 52MB 数据下不得触发全量搜索分词（曾导致 WebView 卡死）
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const raw = readFileSync(resolve(__dirname, '../../../../../../audit/_stress_large_storage.json'), 'utf8')
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => false,
  invoke: vi.fn(async (cmd: string) => (cmd === 'cmd_load_storage' ? raw : undefined)),
}))

describe('大数据首页聚合', () => {
  it('getTodayCard 不触发全量搜索索引分词，且统计与数据一致', async () => {
    ;(window as any).__TAURI_INTERNALS__ = {}
    ;(globalThis as any).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} }
    const core = await import('../core')
    await core.initStorage()
    const dash = await import('../../dashboard')
    const t0 = performance.now()
    const card = dash.getTodayCard()
    const t1 = performance.now()
    console.log('[diag] getTodayCard ms=', Math.round(t1 - t0), 'entries=', card.stats.totalEntries)
    expect(card.stats.totalEntries).toBe(77030)
    expect(t1 - t0).toBeLessThan(5000)
    // 再次调用应为缓存快速路径
    const t2 = performance.now()
    dash.getTodayCard()
    const t3 = performance.now()
    console.log('[diag] second call ms=', Math.round(t3 - t2))
    // 只有真正搜索才分词（不在本回归内触发 10 万条全量分词，避免测试自身超时）
    expect(t3 - t2).toBeLessThan(1000)
  }, 60000)
})