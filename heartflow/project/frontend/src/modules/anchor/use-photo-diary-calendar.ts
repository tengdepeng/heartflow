import { computed, ref } from 'vue'
import { todayKey, type usePhotoDiary } from './photo-diary'
import {
  computePhotoStreak,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  findPhotosOnThisDay,
  type PhotoDayCell,
} from './photo-diary-analytics'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface ICalendarDeps {
  diary: TDiaryApi
  /** 打开查看器：由视图注入（后置声明），零行为变化 */
  openViewer: (date: string, index: number) => void
}

/**
 * 照片日记面板「日历视图」逻辑：连续记录 / 月历 / 近一年热力 / 那年今日。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryCalendar(deps: ICalendarDeps) {
  const { diary, openViewer } = deps

  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
  const calYear = ref(Number(todayKey().slice(0, 4)))
  const calMonth = ref(Number(todayKey().slice(5, 7)) - 1)

  const streak = computed(() => computePhotoStreak(diary.entries.value, todayKey()))
  const monthGrid = computed(() =>
    buildPhotoMonthGrid(diary.entries.value, calYear.value, calMonth.value, todayKey()),
  )
  const heatmapWeeks = computed(() => buildPhotoHeatmap(diary.entries.value, todayKey()))
  const heatmapLabels = computed(() => heatmapMonthLabels(heatmapWeeks.value))
  const onThisDay = computed(() => findPhotosOnThisDay(diary.entries.value, todayKey()))

  function shiftMonth(delta: number) {
    const d = new Date(calYear.value, calMonth.value + delta, 1)
    calYear.value = d.getFullYear()
    calMonth.value = d.getMonth()
  }
  function gotoThisMonth() {
    const t = todayKey()
    calYear.value = Number(t.slice(0, 4))
    calMonth.value = Number(t.slice(5, 7)) - 1
  }
  function onDayClick(cell: PhotoDayCell) {
    if (cell.count > 0) openViewer(cell.date, 0)
  }

  return {
    WEEKDAYS,
    calYear,
    calMonth,
    streak,
    monthGrid,
    heatmapWeeks,
    heatmapLabels,
    onThisDay,
    shiftMonth,
    gotoThisMonth,
    onDayClick,
  }
}
