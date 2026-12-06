// 用机洞察→行动单测：默认关契约 + 建议档位纯函数 + 一次性意图时效
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'

beforeEach(() => {
  vi.resetModules()
  ;(globalThis as any).localStorage = createMockStorage()
  invalidateCache()
})

async function fresh() {
  const mod = await import('../usage-focus-intent')
  const { storage } = await import('../../../engine/storage')
  return { mod, storage }
}

const sampleIntent = (createdAt: string) => ({
  pkg: 'com.example.app',
  label: '示例应用',
  minutes: 95,
  suggestedMinutes: 25,
  createdAt,
})

describe('suggestFocusMinutes · 建议档位（只呈现不评判）', () => {
  it('按时长给档，越久档位越大', async () => {
    const { mod } = await fresh()
    expect(mod.suggestFocusMinutes(150)).toBe(45)
    expect(mod.suggestFocusMinutes(90)).toBe(25)
    expect(mod.suggestFocusMinutes(40)).toBe(15)
    expect(mod.suggestFocusMinutes(10)).toBe(10)
  })

  it('非法/<=0 输入回落 25 分钟安全默认', async () => {
    const { mod } = await fresh()
    expect(mod.suggestFocusMinutes(-5)).toBe(25)
    expect(mod.suggestFocusMinutes(Number.NaN)).toBe(25)
    expect(mod.suggestFocusMinutes(0)).toBe(25)
  })
})

describe('useUsageFocusNudge · 默认关与一次性意图', () => {
  it('默认关：读取为 false，saveFocusIntent 不落盘', async () => {
    const { mod, storage } = await fresh()
    const c = mod.useUsageFocusNudge()
    expect(c.enabled.value).toBe(false)
    mod.saveFocusIntent(sampleIntent(new Date().toISOString()))
    expect(storage.getKV<unknown>(mod.USAGE_FOCUS_INTENT_KEY, null)).toBeNull()
    expect(mod.takeFocusIntent()).toBeNull()
  })

  it('开启后写入意图，takeFocusIntent 读到并读后即删（一次性）', async () => {
    const { mod } = await fresh()
    const c = mod.useUsageFocusNudge()
    c.setEnabled(true)
    const now = Date.parse('2026-12-06T10:00:00Z')
    mod.saveFocusIntent(sampleIntent(new Date(now).toISOString()))
    const first = mod.takeFocusIntent(now)
    expect(first?.label).toBe('示例应用')
    expect(first?.suggestedMinutes).toBe(25)
    expect(mod.takeFocusIntent(now)).toBeNull()
  })

  it('超过 5 分钟的陈旧意图被丢弃且不复活', async () => {
    const { mod } = await fresh()
    const c = mod.useUsageFocusNudge()
    c.setEnabled(true)
    const now = Date.parse('2026-12-06T10:00:00Z')
    mod.saveFocusIntent(sampleIntent(new Date(now - 6 * 60 * 1000).toISOString()))
    expect(mod.takeFocusIntent(now)).toBeNull()
  })

  it('关闭开关后新意图不再写入，旧意图仍可读（关闭不误删）', async () => {
    const { mod } = await fresh()
    const c = mod.useUsageFocusNudge()
    c.setEnabled(true)
    const now = Date.parse('2026-12-06T10:00:00Z')
    mod.saveFocusIntent(sampleIntent(new Date(now).toISOString()))
    c.setEnabled(false)
    mod.saveFocusIntent({
      pkg: 'com.other', label: '其他', minutes: 20, suggestedMinutes: 10,
      createdAt: new Date(now).toISOString(),
    })
    const got = mod.takeFocusIntent(now)
    expect(got?.label).toBe('示例应用')
  })

  it('非法结构意图（缺字段/负分钟/坏时间）被 normalize 丢弃', async () => {
    const { mod, storage } = await fresh()
    const c = mod.useUsageFocusNudge()
    c.setEnabled(true)
    storage.setKV(mod.USAGE_FOCUS_INTENT_KEY, { pkg: 'x', label: 'y', minutes: -1, suggestedMinutes: 25, createdAt: new Date().toISOString() })
    expect(mod.takeFocusIntent()).toBeNull()
    storage.setKV(mod.USAGE_FOCUS_INTENT_KEY, { pkg: 'x', label: 'y', minutes: 10, suggestedMinutes: 25, createdAt: 'bad' })
    expect(mod.takeFocusIntent()).toBeNull()
  })
})
