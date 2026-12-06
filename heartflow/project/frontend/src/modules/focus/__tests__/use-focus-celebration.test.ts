import { describe, it, expect, vi } from 'vitest'

// 复用项目已有的 storage mock 范式：模块级单例需 resetModules
const kv = new Map<string, unknown>()

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => { kv.set(k, v) },
  },
}))

async function fresh() {
  vi.resetModules()
  kv.clear()
  return await import('../use-focus-celebration')
}

describe('use-focus-celebration', () => {
  it('默认关闭、强度 normal，零行为变化', async () => {
    const m = await fresh()
    const s = m.useFocusCelebrationSettings()
    expect(s.enabled.value).toBe(false)
    expect(s.intensity.value).toBe('normal')
  })

  it('开关与强度持久化到 KV，并可从 KV 恢复', async () => {
    const m = await fresh()
    const s = m.useFocusCelebrationSettings()
    s.setEnabled(true)
    s.setIntensity('vivid')
    expect(kv.get(m.FOCUS_CELEBRATION_KEY)).toBe(true)
    expect(kv.get(m.FOCUS_CELEBRATION_INTENSITY_KEY)).toBe('vivid')

    // 用 reload 从 KV 恢复（同一模块实例；resetModules 会清掉单例，故不在这里 reset）
    m.useFocusCelebrationSettings().enabled.value = false
    m.useFocusCelebrationSettings().intensity.value = 'calm'
    m.reloadFocusCelebration()
    expect(s.enabled.value).toBe(true)
    expect(s.intensity.value).toBe('vivid')
  })

  it('脏 KV fail-soft：非法强度回落 normal', async () => {
    const m = await fresh()
    kv.set(m.FOCUS_CELEBRATION_INTENSITY_KEY, 'ultra')
    const s = m.useFocusCelebrationSettings()
    expect(s.intensity.value).toBe('normal')
  })

  it('关闭后不再渲染：enabled 可关', async () => {
    const m = await fresh()
    m.setFocusCelebration(true)
    m.setFocusCelebration(false)
    expect(m.useFocusCelebrationSettings().enabled.value).toBe(false)
  })
})
