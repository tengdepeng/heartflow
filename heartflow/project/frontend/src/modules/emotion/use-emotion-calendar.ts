// ============================================================
// 情绪花房 · 情绪日历（从 EmotionGarden.vue 抽出的内聚逻辑）
// 月历翻页 + 当日记录标记，只读聚合 records，中性呈现。
// records getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { ref, computed, type Ref, type ComputedRef } from 'vue'
import type { EmotionRecord } from './types'

/** 月历中的一格（原视图内联类型）：empty 为前置空格，hasRecord 标记当日有记录 */
export interface ICalendarDay {
  day: number
  empty: boolean
  hasRecord: boolean
  isToday: boolean
}

export interface IEmotionCalendar {
  weekDays: string[]
  currentYear: Ref<number>
  currentMonth: Ref<number>
  prevMonth: () => void
  nextMonth: () => void
  calendarDays: ComputedRef<ICalendarDay[]>
}

/**
 * 情绪日历状态与派生格子。传入 records getter（通常 `() => garden.records.value`）
 * 保留响应式；初始年月、翻月边界、格子生成逻辑逐字迁移自原视图。
 */
export function useEmotionCalendar(recordsOf: () => EmotionRecord[]): IEmotionCalendar {
  const weekDays = ['日', '一', '二', '三', '四', '五', '六']
  const currentYear = ref(new Date().getFullYear())
  const currentMonth = ref(new Date().getMonth() + 1)

  function prevMonth() {
    if (currentMonth.value === 1) {
      currentMonth.value = 12
      currentYear.value--
    } else {
      currentMonth.value--
    }
  }

  function nextMonth() {
    if (currentMonth.value === 12) {
      currentMonth.value = 1
      currentYear.value++
    } else {
      currentMonth.value++
    }
  }

  const calendarDays = computed<ICalendarDay[]>(() => {
    const year = currentYear.value
    const month = currentMonth.value
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
    const daysInMonth = new Date(year, month, 0).getDate()
    const today = new Date()
    const todayY = today.getFullYear()
    const todayM = today.getMonth() + 1
    const todayD = today.getDate()

    const days: ICalendarDay[] = []

    for (let i = 0; i < firstDayOfWeek; i++) {
      days.push({ day: 0, empty: true, hasRecord: false, isToday: false })
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const hasRecord = recordsOf().some(r => {
        const rd = new Date(r.createdAt)
        return rd.getFullYear() === year && rd.getMonth() + 1 === month && rd.getDate() === d
      })
      const isToday = year === todayY && month === todayM && d === todayD
      days.push({ day: d, empty: false, hasRecord, isToday })
    }
    return days
  })

  return {
    weekDays,
    currentYear,
    currentMonth,
    prevMonth,
    nextMonth,
    calendarDays,
  }
}
