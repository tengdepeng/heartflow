import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { useEmotionCalendar } from '../use-emotion-calendar'

const at = (y: number, m: number, d: number, hour = 12): EmotionRecord => ({
  id: `r-${y}-${m}-${d}-${hour}`,
  type: 'calm',
  note: '',
  createdAt: new Date(y, m - 1, d, hour).toISOString(),
})

describe('useEmotionCalendar（组件逻辑抽取）', () => {
  it('weekDays 固定七日中文', () => {
    const c = useEmotionCalendar(() => [])
    expect(c.weekDays).toEqual(['日', '一', '二', '三', '四', '五', '六'])
  })

  it('初始年月为今天；prevMonth/nextMonth 跨年边界正确', () => {
    const now = new Date()
    const c = useEmotionCalendar(() => [])
    expect(c.currentYear.value).toBe(now.getFullYear())
    expect(c.currentMonth.value).toBe(now.getMonth() + 1)

    // 从 1 月往前 → 上年 12 月
    c.currentYear.value = 2026
    c.currentMonth.value = 1
    c.prevMonth()
    expect(c.currentYear.value).toBe(2025)
    expect(c.currentMonth.value).toBe(12)

    // 从 12 月往后 → 次年 1 月
    c.currentMonth.value = 12
    c.nextMonth()
    expect(c.currentYear.value).toBe(2026)
    expect(c.currentMonth.value).toBe(1)

    // 月内翻动不跨年
    c.currentMonth.value = 5
    c.nextMonth()
    expect(c.currentYear.value).toBe(2026)
    expect(c.currentMonth.value).toBe(6)
    c.prevMonth()
    expect(c.currentMonth.value).toBe(5)
  })

  it('calendarDays：前置空格 + 当月天数，hasRecord 命中当月记录', async () => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const c = useEmotionCalendar(() => [])
    // 锚定到本月（初始即本月）
    const days = c.calendarDays.value
    const firstDayOfWeek = new Date(y, m - 1, 1).getDay()
    const daysInMonth = new Date(y, m, 0).getDate()
    expect(days).toHaveLength(firstDayOfWeek + daysInMonth)
    expect(days.slice(0, firstDayOfWeek).every(d => d.empty && d.day === 0)).toBe(true)
    expect(days[firstDayOfWeek].day).toBe(1)
    expect(days[days.length - 1].day).toBe(daysInMonth)

    // 注入本月 1 号记录 → 对应格 hasRecord（响应式）
    const records = ref<EmotionRecord[]>([at(y, m, 1)])
    const c2 = useEmotionCalendar(() => records.value)
    expect(c2.calendarDays.value[firstDayOfWeek].hasRecord).toBe(true)
    expect(c2.calendarDays.value[firstDayOfWeek + 1].hasRecord).toBe(false)
    records.value = []
    await nextTick()
    expect(c2.calendarDays.value[firstDayOfWeek].hasRecord).toBe(false)
  })

  it('calendarDays：isToday 只在今天格为真', () => {
    const now = new Date()
    const c = useEmotionCalendar(() => [])
    const days = c.calendarDays.value
    const todayCells = days.filter(d => d.isToday)
    expect(todayCells).toHaveLength(1)
    expect(todayCells[0].day).toBe(now.getDate())
  })

  it('切到无记录的月份：hasRecord 全 false，isToday 全 false', () => {
    const c = useEmotionCalendar(() => [at(2020, 1, 1)])
    c.currentYear.value = 2020
    c.currentMonth.value = 2
    const days = c.calendarDays.value
    expect(days.some(d => d.hasRecord)).toBe(false)
    expect(days.some(d => d.isToday)).toBe(false)
  })
})
