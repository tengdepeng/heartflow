import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { usePhotoDiaryCalendar } from '../use-photo-diary-calendar'
import { todayKey } from '../photo-diary'
import type { usePhotoDiary, PhotoEntry } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function entry(date: string): PhotoEntry {
  return {
    id: `e-${date}`, date, images: ['img'], thumbs: ['thumb'], captions: [''],
    tags: [[]], edits: [null], favorites: [false], caption: '', audio: '', createdAt: date,
  } as unknown as PhotoEntry
}

function setup() {
  const entries = ref<PhotoEntry[]>([entry('2026-12-01'), entry('2026-12-02')])
  const diary = { entries } as unknown as TDiaryApi
  const openViewer = vi.fn()
  const api = usePhotoDiaryCalendar({ diary, openViewer })
  return { api, diary, entries, openViewer }
}

describe('usePhotoDiaryCalendar', () => {
  beforeEach(() => vi.clearAllMocks())

  it('初始年月取自 todayKey，星期表固定七列', () => {
    const { api } = setup()
    const t = todayKey()
    expect(api.WEEKDAYS).toEqual(['日', '一', '二', '三', '四', '五', '六'])
    expect(api.calYear.value).toBe(Number(t.slice(0, 4)))
    expect(api.calMonth.value).toBe(Number(t.slice(5, 7)) - 1)
  })

  it('shiftMonth 跨月进位/退位，gotoThisMonth 复位', () => {
    const { api } = setup()
    const t = todayKey()
    const y = Number(t.slice(0, 4))
    const m = Number(t.slice(5, 7)) - 1
    const next = new Date(y, m + 1, 1)
    api.shiftMonth(1)
    expect(api.calYear.value).toBe(next.getFullYear())
    expect(api.calMonth.value).toBe(next.getMonth())
    api.shiftMonth(-1)
    expect(api.calYear.value).toBe(y)
    expect(api.calMonth.value).toBe(m)
    api.gotoThisMonth()
    expect(api.calYear.value).toBe(y)
    expect(api.calMonth.value).toBe(m)
  })

  it('monthGrid / streak / heatmap / onThisDay 均由 diary.entries 派生', () => {
    const { api, entries } = setup()
    expect(api.streak.value.current).toBeGreaterThanOrEqual(0)
    expect(api.monthGrid.value.cells.length).toBeGreaterThan(0)
    expect(api.heatmapWeeks.value.length).toBeGreaterThan(0)
    expect(api.heatmapLabels.value.length).toBeGreaterThan(0)
    expect(Array.isArray(api.onThisDay.value)).toBe(true)
    entries.value = [...entries.value, entry('2025-12-01')]
    expect(api.monthGrid.value.cells.length).toBeGreaterThan(0)
  })

  it('onDayClick 仅对有照片的日期打开查看器', () => {
    const { api, openViewer } = setup()
    api.onDayClick({ date: '2026-12-01', count: 2 } as never)
    expect(openViewer).toHaveBeenCalledWith('2026-12-01', 0)
    api.onDayClick({ date: '2026-12-03', count: 0 } as never)
    expect(openViewer).toHaveBeenCalledTimes(1)
  })
})
