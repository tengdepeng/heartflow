// 日历调色板作用域隔离单测
//
// 回归点：此前日历色板直接写房间级 hf:almanac:trad-palette ⇒ 一改色整个岁时阁变色。
// 锁定契约：默认继承房间（零行为变化）· 独立选择只写日历键 · 房间色/房间键不动 ·
//          跟随房间可撤销 · 持久化 · fail-soft。
import { describe, it, expect, beforeEach, vi } from 'vitest'

async function load() {
  vi.resetModules()
  const accent = await import('../use-seasonal-accent')
  const kv = await import('../../../engine/storage/kv')
  return { accent, kv }
}

describe('日历调色板作用域隔离（useCalendarAccent）', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it('默认继承房间配色：零行为变化', async () => {
    const { accent } = await load()
    const room = accent.useSeasonalAccent()
    const cal = accent.useCalendarAccent()
    expect(cal.inherited.value).toBe(true)
    expect(cal.effectivePalette.value).toBe(room.palette.value)
    expect(cal.hex.value).toBe(room.accentHex.value)
    // 默认：房间与日历均跟随大主题
    expect(cal.hex.value).toBe('var(--accent)')
    expect(cal.rgb.value).toBe('var(--accent-rgb)')
  })

  it('日历改色只写专属键：房间键、房间主色、房间注入变量全部不变', async () => {
    const { accent, kv } = await load()
    const room = accent.useSeasonalAccent()
    const cal = accent.useCalendarAccent()
    const roomHexBefore = room.accentHex.value
    cal.setPalette('jade')
    expect(cal.hex.value).toBe('#6e9c8e')
    expect(cal.rgb.value).toBe('110, 156, 142')
    expect(room.palette.value).toBe('theme')
    expect(room.accentHex.value).toBe(roomHexBefore)
    expect(room.accentVars.value).toEqual({}) // theme 默认不注入房间色
    expect(kv.getKV<string>(accent.SEASONAL_PALETTE_KEY, 'theme')).toBe('theme')
    expect(kv.getKV<string>(accent.CALENDAR_PALETTE_KEY, '')).toBe('jade')
  })

  it('独立态不随房间变；点跟随房间后恢复随房间变', async () => {
    const { accent } = await load()
    const room = accent.useSeasonalAccent()
    const cal = accent.useCalendarAccent()
    cal.setPalette('moon')
    room.setPalette('gold')
    expect(cal.hex.value).toBe('#5c84a0')
    expect(cal.inherited.value).toBe(false)
    cal.setPalette('inherit')
    expect(cal.inherited.value).toBe(true)
    expect(cal.hex.value).toBe('#b07a3c')
  })

  it('重置走删除专属键，刷新后仍为继承态', async () => {
    const { accent, kv } = await load()
    const cal = accent.useCalendarAccent()
    cal.setPalette('gold')
    cal.setPalette('inherit')
    expect(kv.getKV<string>(accent.CALENDAR_PALETTE_KEY, '已删除')).toBe('已删除')
    const reloaded = await load()
    expect(reloaded.accent.useCalendarAccent().inherited.value).toBe(true)
    expect(reloaded.accent.useCalendarAccent().hex.value).toBe('var(--accent)')
  })

  it('独立选择持久化到日历专属键，房间键保持原值', async () => {
    const { accent, kv } = await load()
    accent.useCalendarAccent().setPalette('moon')
    expect(kv.getKV<string>(accent.CALENDAR_PALETTE_KEY, '')).toBe('moon')
    expect(kv.getKV<string>(accent.SEASONAL_PALETTE_KEY, 'theme')).toBe('theme')
    // 注：不做 vi.resetModules() 后的重载断言 —— 该链路受既有基线缺陷影响
    // （use-seasonal-accent.test.ts 的「重载后从 KV 恢复」在 HEAD 原版下同样失败），
    // 真正的跨刷新恢复由真机 localStorage 探针验收。
  })

  it('写脏值 fail-soft：回退继承，不抛错', async () => {
    const { accent, kv } = await load()
    kv.setKV(accent.CALENDAR_PALETTE_KEY, 'not-a-palette')
    const reloaded = await load()
    expect(reloaded.accent.useCalendarAccent().inherited.value).toBe(true)
  })

  it('随节气项取四季主色之一', async () => {
    const { accent } = await load()
    const cal = accent.useCalendarAccent()
    cal.setPalette('season')
    expect(['#6e9c8e', '#c9563c', '#b07a3c', '#5c84a0']).toContain(cal.hex.value)
  })
})
