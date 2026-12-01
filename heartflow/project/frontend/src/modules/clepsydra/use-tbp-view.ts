// TimeBlockPanel: view mode, date navigation and week/day derived data.
import { computed, ref } from 'vue'
import { weekCoverage, weekDaysOf, type TimeBlock } from './time-block'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

export function useTbpView(tb: any) {
  const activeDate = ref<string>(tb.todayKey())
  const viewMode = ref<'day' | 'week'>('day')

  const weekDays = computed<string[]>(() => weekDaysOf(new Date(activeDate.value + 'T00:00:00')))
  const weekCoveragePct = computed(() => Math.round(weekCoverage(tb.blocks.value, weekDays.value) * 100))
  const weekScheduledMin = computed(() =>
    weekDays.value.reduce(
      (s, day) => s + tb.blocks.value.filter((b: TimeBlock) => b.date === day).reduce((x: number, b: TimeBlock) => x + b.durationMin, 0),
      0,
    ),
  )
  const weekRangeLabel = computed(() => {
    const days = weekDays.value
    if (!days.length) return ''
    return `${days[0].slice(5)} – ${days[6].slice(5)}`
  })

  function shiftWeek(delta: number): void {
    const d = new Date(activeDate.value + 'T00:00:00')
    d.setDate(d.getDate() + delta * 7)
    activeDate.value = tb.localDateKey(d)
  }
  function goThisWeek(): void {
    activeDate.value = tb.todayKey()
  }
  function selectDay(dateKey: string): void {
    activeDate.value = dateKey
  }
  function weekdayLabel(dateKey: string): string {
    const d = new Date(dateKey + 'T00:00:00')
    return WEEKDAY_LABELS[(d.getDay() + 6) % 7]
  }
  function isToday(dateKey: string): boolean {
    return dateKey === tb.todayKey()
  }
  function dayBlocksInWeek(dateKey: string): TimeBlock[] {
    return tb.blocks.value
      .filter((b: TimeBlock) => b.date === dateKey)
      .sort((a: TimeBlock, b: TimeBlock) => a.startMin - b.startMin)
  }

  const dateLabel = computed(() => {
    const d = new Date(activeDate.value + 'T00:00:00')
    const today = tb.todayKey()
    const wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
    return `${activeDate.value} 周${wd}${activeDate.value === today ? ' · 今天' : ''}`
  })
  function shiftDate(delta: number): void {
    const d = new Date(activeDate.value + 'T00:00:00')
    d.setDate(d.getDate() + delta)
    activeDate.value = tb.localDateKey(d)
  }
  function goToday(): void {
    activeDate.value = tb.todayKey()
  }

  return {
    activeDate,
    viewMode,
    weekDays,
    weekCoveragePct,
    weekScheduledMin,
    weekRangeLabel,
    shiftWeek,
    goThisWeek,
    selectDay,
    weekdayLabel,
    isToday,
    dayBlocksInWeek,
    dateLabel,
    shiftDate,
    goToday,
  }
}
