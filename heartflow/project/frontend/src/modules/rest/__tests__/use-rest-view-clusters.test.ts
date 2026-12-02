// Rest.vue 逻辑簇抽出 — 四季主题+漫步 + H12 定时提醒（功能守恒）
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sched = vi.hoisted(() => ({
  reminders: { value: [] as any[] },
  add: vi.fn(),
  toggle: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('../../../composables/useNotificationScheduler', () => ({
  useNotificationScheduler: () => ({ reminders: sched.reminders, add: sched.add, toggle: sched.toggle, remove: sched.remove }),
}))

import {
  VEGETATION_MAP, getCurrentSeason, useRestSeasonTheme,
} from '../use-rest-season-theme'
import { useRestReminders } from '../use-rest-reminders'

const practice = (id: string) => ({ id, name: id, description: '', tags: [], icon: '🌿', color: '#7ab87a', recovery: 3 })

describe('useRestSeasonTheme 四季主题与漫步', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('按本地月份判定四季', () => {
    vi.setSystemTime(new Date(2026, 0, 15))
    expect(getCurrentSeason()).toBe('winter')
    vi.setSystemTime(new Date(2026, 3, 15))
    expect(getCurrentSeason()).toBe('spring')
    vi.setSystemTime(new Date(2026, 6, 15))
    expect(getCurrentSeason()).toBe('summer')
    vi.setSystemTime(new Date(2026, 9, 15))
    expect(getCurrentSeason()).toBe('autumn')
  })

  it('植被映射 / 季节中文名 / 主题色 RGB 换算', () => {
    vi.setSystemTime(new Date(2026, 3, 15)) // spring: #8aba7a
    expect(VEGETATION_MAP.meditation.plant).toBe('莲花')
    const t = useRestSeasonTheme(() => [])
    expect(t.seasonLabel.value).toBe('春')
    expect(t.seasonAccentColor.value).toBe('#8aba7a')
    expect(t.seasonAccentRgb.value).toBe('138, 186, 122')
    expect(t.seasonGlowColor.value).toContain('rgba')
    expect(t.seasonBackground.value).toContain('linear-gradient')
  })

  it('漫步：空池不动；随机取一条，3 秒后复位', () => {
    vi.setSystemTime(new Date(2026, 3, 15))
    const empty = useRestSeasonTheme(() => [])
    empty.startStroll()
    expect(empty.strolling.value).toBe(false)
    const pool = [practice('a'), practice('b')]
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0)
    const t = useRestSeasonTheme(() => pool)
    t.startStroll()
    expect(t.strolling.value).toBe(true)
    expect(t.strollingActivity.value?.id).toBe('a')
    vi.advanceTimersByTime(3000)
    expect(t.strolling.value).toBe(false)
    expect(t.strollingActivity.value).toBeNull()
    spy.mockRestore()
  })
})

describe('useRestReminders H12 定时提醒', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('添加：trim 标题、分钟钳制 0-59、清空草稿；空白标题不添加', () => {
    const r = useRestReminders()
    r.hfNewTitle.value = '  护眼休息  '
    r.hfNewMinute.value = 99
    r.hfAddReminder()
    expect(sched.add).toHaveBeenCalledWith({
      title: '护眼休息', message: '护眼休息', minute: 59, weekdays: [], enabled: true,
    })
    expect(r.hfNewTitle.value).toBe('')
    expect(r.hfNewMinute.value).toBe(0)
    r.hfNewTitle.value = '   '
    r.hfAddReminder()
    expect(sched.add).toHaveBeenCalledTimes(1)
  })

  it('负分钟钳制到 0，toggle/remove 透传', () => {
    const r = useRestReminders()
    r.hfNewTitle.value = 'x'
    r.hfNewMinute.value = -5
    r.hfAddReminder()
    expect(sched.add).toHaveBeenCalledWith(expect.objectContaining({ minute: 0 }))
    r.hfToggleReminder('id1')
    r.hfRemoveReminder('id1')
    expect(sched.toggle).toHaveBeenCalledWith('id1')
    expect(sched.remove).toHaveBeenCalledWith('id1')
  })
})
