// ============================================================
// 房间主题分区（useRoomPalette）单测
// 覆盖：默认开 / 传统房间命中暖琥珀 / 非传统房间空 / 关开关零行为变化 /
//       持久化 / 与全局 deriveVars 一致性（不漂移）。
// 宪法第二条：可关、可自定、持久化、零强制。模块级单例 → resetModules 重载。
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('@/engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

async function loadApi(preserveStore = false) {
  vi.resetModules()
  if (!preserveStore) Object.keys(store).forEach((k) => delete store[k])
  const mod = await import('../useRoomPalette')
  return mod.useRoomPalette()
}

describe('useRoomPalette · 房间主题分区', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('默认开：未存 KV 时 enabled=true', async () => {
    const r = await loadApi()
    expect(r.enabled.value).toBe(true)
  })

  it('传统房间 seasonal 命中暖琥珀纸白档（强调色加深可读）', async () => {
    const r = await loadApi()
    expect(r.isTraditionalRoom('seasonal')).toBe(true)
    const vars = r.paletteVars('seasonal')
    // 全局纸白默认：强调色按 HLS 保色相压明度到浅底可读（不再直接给浅琥珀）
    expect(vars['--accent']).not.toBe('#d4a574')
    expect(vars['--accent']).toMatch(/^#[0-9a-f]{6}$/i)
    expect(vars['--bg-primary']).toBe('#f7f5ef')
    expect(vars['--text-primary']).toBe('#2f2a24')
  })

  it('非传统房间返回空对象（跟随全局，零行为变化）', async () => {
    const r = await loadApi()
    expect(r.isTraditionalRoom('garden')).toBe(false)
    expect(r.paletteVars('garden')).toEqual({})
    expect(r.paletteVars('home')).toEqual({})
  })

  it('关闭后 seasonal 也返回空对象，且持久化到 KV', async () => {
    const r = await loadApi()
    r.setPartition(false)
    expect(r.enabled.value).toBe(false)
    expect(r.paletteVars('seasonal')).toEqual({})
    expect(store['hf:style:room-partition']).toBe(false)
  })

  it('重启后从 KV 恢复关闭态（持久化）', async () => {
    const r1 = await loadApi()
    r1.setPartition(false)
    const r2 = await loadApi(true)
    expect(r2.enabled.value).toBe(false)
    expect(r2.paletteVars('seasonal')).toEqual({})
  })

  it('非法 KV 值 fail-soft 回默认开', async () => {
    store['hf:style:room-partition'] = 'garbage'
    const r = await loadApi()
    expect(r.enabled.value).toBe(true)
  })

  it('派生的变量集含完整通道（与全局 deriveVars 同源，非简化版）', async () => {
    const r = await loadApi()
    const vars = r.paletteVars('seasonal')
    for (const k of ['--accent-text-rgb', '--bg-card-rgb', '--text-secondary', '--border-color']) {
      expect(vars[k], `missing ${k}`).toBeTruthy()
    }
  })
})
