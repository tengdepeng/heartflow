// 今日历面全局偏好单测（超级自定义 · 跨房联动总开关）
//
// 覆盖宪法第 2 条的五项要求：默认开（零行为变化）· 可关 · 持久化 · 即时生效 · 零强制。
import { describe, it, expect, beforeEach, vi } from 'vitest'

async function loadPrefs() {
  vi.resetModules()
  return await import('../use-almanac-prefs')
}

describe('今日历面全局偏好（use-almanac-prefs）', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('默认开启：保持现状，零行为变化', async () => {
    const m = await loadPrefs()
    expect(m.useAlmanacDayCardEnabled().value).toBe(true)
  })

  it('可关闭：调用 setter 后状态立即变为 false', async () => {
    const m = await loadPrefs()
    m.setAlmanacDayCardEnabled(false)
    expect(m.useAlmanacDayCardEnabled().value).toBe(false)
  })

  it('持久化：关闭后写入 KV（hf:almanac:day-card）', async () => {
    const m = await loadPrefs()
    m.setAlmanacDayCardEnabled(false)
    const kv = await import('../../../engine/storage/kv')
    expect(kv.getKV<boolean>(m.ALMANAC_DAY_CARD_KEY, true)).toBe(false)
  })

  it('重载后从 KV 恢复：刷新页面仍保持关闭', async () => {
    const kv = await import('../../../engine/storage/kv')
    const core = await import('../../../engine/storage/core')
    kv.setKV('hf:almanac:day-card', false)
    // saveSchema 防抖落盘；vi.resetModules() 会清空 core 的 _schemaCache，
    // 不先 flush 则重载后读到 localStorage 旧值（默认开启）。
    await core.flushStorage()
    const m = await loadPrefs()
    expect(m.useAlmanacDayCardEnabled().value).toBe(false)
  })

  it('单一真源：多个消费者共享同一状态，改一处全局生效', async () => {
    const m = await loadPrefs()
    const a = m.useAlmanacDayCardEnabled()
    const b = m.useAlmanacDayCardEnabled()
    m.setAlmanacDayCardEnabled(false)
    expect(a.value).toBe(false)
    expect(b.value).toBe(false)
    // 同一引用 —— 非各自独立拷贝
    expect(a).toBe(b)
  })

  it('fail-soft：存储值被写脏时回退为开启，不抛错', async () => {
    const kv = await import('../../../engine/storage/kv')
    kv.setKV('hf:almanac:day-card', 'not-a-boolean')
    const m = await loadPrefs()
    expect(m.useAlmanacDayCardEnabled().value).toBe(true)
  })
})
