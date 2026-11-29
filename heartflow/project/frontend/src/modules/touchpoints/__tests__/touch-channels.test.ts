import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  TOUCH_CHANNEL_META,
  DEFAULT_SILENT_HOURS,
  DEFAULT_SILENT_EXEMPTION,
  CN_HOLIDAYS_2026,
  isNowSilent,
  checkTouchGuard,
  loadAllChannelCaps,
} from '../touch-channels'
import type { TouchChannel, SilentHours, SilentExemption } from '../touch-channels'

// Pin the system clock to a fixed weekday: checkTouchGuard reads the real
// system date for the constitutional digital Sabbath, so running on a Sunday
// blocks every guard regardless of the explicit `now` passed by each case.
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 20, 12, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

// ============ INCR-670 · 静默时段 ============

describe('INCR-670 静默时段', () => {
  it('默认 23:00-08:00 启用', () => {
    expect(DEFAULT_SILENT_HOURS.enabled).toBe(true)
    expect(DEFAULT_SILENT_HOURS.startHour).toBe(23)
    expect(DEFAULT_SILENT_HOURS.endHour).toBe(8)
  })

  it('23:30 → 静默（跨午夜起点后）', () => {
    const now = new Date(2026, 9, 19, 23, 30) // 2026-10-19 23:30
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(true)
  })

  it('03:00 → 静默（跨午夜中间）', () => {
    const now = new Date(2026, 9, 20, 3, 0)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(true)
  })

  it('07:59 → 静默（endHour 之前）', () => {
    const now = new Date(2026, 9, 20, 7, 59)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(true)
  })

  it('08:00 → 非静默（endHour 为排他上界）', () => {
    const now = new Date(2026, 9, 20, 8, 0)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(false)
  })

  it('08:01 → 非静默（endHour 之后）', () => {
    const now = new Date(2026, 9, 20, 8, 1)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(false)
  })

  it('12:00 → 非静默', () => {
    const now = new Date(2026, 9, 19, 12, 0)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(false)
  })

  it('22:59 → 非静默（startHour 前）', () => {
    const now = new Date(2026, 9, 19, 22, 59)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(false)
  })

  it('自定义 09:00-20:00 → 非跨午夜', () => {
    const s: SilentHours = { enabled: true, startHour: 9, endHour: 20 }
    expect(isNowSilent(s, DEFAULT_SILENT_EXEMPTION, new Date(2026, 9, 19, 15, 0))).toBe(true)
    expect(isNowSilent(s, DEFAULT_SILENT_EXEMPTION, new Date(2026, 9, 19, 8, 59))).toBe(false)
    // endHour 是排他上界：20:00 不再静默
    expect(isNowSilent(s, DEFAULT_SILENT_EXEMPTION, new Date(2026, 9, 19, 20, 0))).toBe(false)
    expect(isNowSilent(s, DEFAULT_SILENT_EXEMPTION, new Date(2026, 9, 19, 19, 59))).toBe(true)
  })

  it('静默关闭时永不静默', () => {
    const s: SilentHours = { ...DEFAULT_SILENT_HOURS, enabled: false }
    expect(isNowSilent(s, DEFAULT_SILENT_EXEMPTION, new Date(2026, 9, 19, 3, 0))).toBe(false)
  })

  it('周末豁免启用 + 周六 23:30 → 非静默', () => {
    const ex: SilentExemption = { ...DEFAULT_SILENT_EXEMPTION, weekendExempt: true }
    // 2026-10-17 是周六
    const now = new Date(2026, 9, 17, 23, 30)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, ex, now)).toBe(false)
  })

  it('法定节假日豁免启用 + 2026-05-01 劳动节 03:00 → 非静默', () => {
    const ex: SilentExemption = { ...DEFAULT_SILENT_EXEMPTION, holidayExempt: true }
    const now = new Date(2026, 4, 1, 3, 0) // 2026-05-01
    expect(isNowSilent(DEFAULT_SILENT_HOURS, ex, now)).toBe(false)
    expect(CN_HOLIDAYS_2026.has('2026-05-01')).toBe(true)
  })

  it('自定义豁免日期 2026-12-31 → 非静默', () => {
    // 2026-12-31 是周四，单独加入 customDays
    const ex: SilentExemption = { ...DEFAULT_SILENT_EXEMPTION, customDays: ['2026-12-31'] }
    const now = new Date(2026, 11, 31, 23, 30)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, ex, now)).toBe(false)
  })

  it('豁免不生效时 2026-05-01 03:00 仍静默', () => {
    const now = new Date(2026, 4, 1, 3, 0)
    expect(isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION, now)).toBe(true)
  })
})

// ============ INCR-671 · 渠道能力位默认关 ============

describe('INCR-671 渠道能力位', () => {
  it('loadAllChannelCaps 全部默认 false（默认关）', () => {
    const caps = loadAllChannelCaps()
    const keys = Object.keys(caps) as TouchChannel[]
    expect(keys.length).toBeGreaterThanOrEqual(7)
    for (const ch of keys) {
    expect(caps[ch]).toBe(false)
    }
  })

  it('TOUCH_CHANNEL_META 7 种渠道齐备', () => {
    const keys = Object.keys(TOUCH_CHANNEL_META) as TouchChannel[]
    expect(keys).toEqual(expect.arrayContaining([
      'os-browser', 'os-desktop', 'in-app-floating', 'in-app-banner',
      'widget', 'glow', 'greeting',
    ]))
    for (const ch of keys) {
      const m = TOUCH_CHANNEL_META[ch]
      expect(typeof m.label).toBe('string')
      expect(typeof m.requiresPermission).toBe('boolean')
      expect(typeof m.isProactive).toBe('boolean')
    }
  })

  it('os-browser/os-desktop 标记 isProactive=true（宪法第5条禁止类）', () => {
    expect(TOUCH_CHANNEL_META['os-browser'].isProactive).toBe(true)
    expect(TOUCH_CHANNEL_META['os-desktop'].isProactive).toBe(true)
    expect(TOUCH_CHANNEL_META['os-browser'].requiresPermission).toBe(true)
  })

  it('in-app-*/widget/glow/greeting 标记 isProactive=false', () => {
    const passive: TouchChannel[] = ['in-app-floating', 'in-app-banner', 'widget', 'glow', 'greeting']
    for (const ch of passive) {
      expect(TOUCH_CHANNEL_META[ch].isProactive).toBe(false)
    }
  })
})

// ============ INCR-679 · 统一守卫 ============

describe('INCR-679 统一守卫 checkTouchGuard', () => {
  const channelList: TouchChannel[] = ['os-browser', 'os-desktop', 'in-app-floating', 'widget', 'glow']

  it('静默时段 + 能力位全关 → 静默时段优先返回 silent_hours（iOS Focus 语义）', () => {
    // 静默时段优先于能力位："现在是晚上 11 点多，不管渠道开没开都别打扰"
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': false, 'os-desktop': false,
      'in-app-floating': false, 'in-app-banner': false,
      widget: false, glow: false, greeting: false,
    }
    const now = new Date(2026, 9, 19, 23, 30) // 静默
    for (const ch of channelList) {
      const r = checkTouchGuard({
        channel: ch, capsSnapshot: caps,
        silentHours: DEFAULT_SILENT_HOURS,
        silentExemption: DEFAULT_SILENT_EXEMPTION,
        now,
      })
      expect(r.ok).toBe(false)
      expect(r.reason).toBe('silent_hours')
    }
  })

  it('非静默时段 + 能力位全关 → channel_disabled', () => {
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': false, 'os-desktop': false,
      'in-app-floating': false, 'in-app-banner': false,
      widget: false, glow: false, greeting: false,
    }
    const now = new Date(2026, 9, 19, 15, 0) // 非静默
    for (const ch of channelList) {
      const r = checkTouchGuard({
        channel: ch, capsSnapshot: caps,
        silentHours: DEFAULT_SILENT_HOURS,
        silentExemption: DEFAULT_SILENT_EXEMPTION,
        now,
      })
      expect(r.ok).toBe(false)
      expect(r.reason).toBe('channel_disabled')
    }
  })

  it('能力位全开 + 非静默 → in-app-floating/widget/glow 可浮现', () => {
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': true, 'os-desktop': true,
      'in-app-floating': true, 'in-app-banner': true,
      widget: true, glow: true, greeting: true,
    }
    const now = new Date(2026, 9, 19, 15, 0) // 非静默
    for (const ch of ['in-app-floating', 'widget', 'glow'] as TouchChannel[]) {
      const r = checkTouchGuard({
        channel: ch, capsSnapshot: caps,
        silentHours: DEFAULT_SILENT_HOURS,
        silentExemption: DEFAULT_SILENT_EXEMPTION,
        now,
      })
      expect(r.ok).toBe(true)
    }
  })

  it('能力位全开 + 静默时段 → in-app-floating 阻断（非跨午夜 23:30）', () => {
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': true, 'os-desktop': true,
      'in-app-floating': true, 'in-app-banner': true,
      widget: true, glow: true, greeting: true,
    }
    const now = new Date(2026, 9, 19, 23, 30)
    const r = checkTouchGuard({
      channel: 'in-app-floating', capsSnapshot: caps,
      silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
      now,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('silent_hours')
  })

  it('静默关闭 + 能力位开 → 可浮现', () => {
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': true, 'os-desktop': true,
      'in-app-floating': true, 'in-app-banner': true,
      widget: true, glow: true, greeting: true,
    }
    const s: SilentHours = { ...DEFAULT_SILENT_HOURS, enabled: false }
    const now = new Date(2026, 9, 19, 23, 30)
    const r = checkTouchGuard({
      channel: 'in-app-floating', capsSnapshot: caps,
      silentHours: s,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
      now,
    })
    expect(r.ok).toBe(true)
  })

  it('能力位部分开：os-desktop 开但 widget 关 → os-desktop 可（非静默），widget 否', () => {
    const caps: Record<TouchChannel, boolean> = {
      'os-browser': false, 'os-desktop': true,
      'in-app-floating': true, 'in-app-banner': false,
      widget: false, glow: true, greeting: false,
    }
    const now = new Date(2026, 9, 19, 15, 0)
    expect(checkTouchGuard({
      channel: 'widget', capsSnapshot: caps,
      silentHours: DEFAULT_SILENT_HOURS, silentExemption: DEFAULT_SILENT_EXEMPTION, now,
    }).ok).toBe(false)
    expect(checkTouchGuard({
      channel: 'glow', capsSnapshot: caps,
      silentHours: DEFAULT_SILENT_HOURS, silentExemption: DEFAULT_SILENT_EXEMPTION, now,
    }).ok).toBe(true)
  })
})
