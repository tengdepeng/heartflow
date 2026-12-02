import { computed, onUnmounted, ref, watch } from 'vue'
import {
  useClepsydra, useClepsydraCountdown, useTimeBlock,
  aggregateFocusVsPlan, buildFocusTrend, buildFocusHeatmap, buildFocusHourly,
  buildFocusCategoryBreakdown, computeFocusGoalProgress, computeFocusStreak, buildFocusReview,
  weekDaysOf, todayKey, WORK_CATEGORY_META, countdownRemaining,
  type WorkCategory, type CountdownRepeat, type CountdownTimer, type FocusVsPlanReport,
  type FocusTrend, type TrendPeriod, type FocusHeatmap, type HeatRange,
  type FocusHourly, type HourWindow, type FocusCategoryBreakdown, type FocusGoalWindow,
  type FocusGoalProgress, type FocusStreak, type FocusReview,
} from './index'

/** 工作光仪视图状态机（从 ClepsydraPanel.vue 抽出；仅展示 + 本地计时，不发提醒） */
export function useClepsydraView() {
  const clepsydra = useClepsydra()
  const countdown = useClepsydraCountdown()
  const tb = useTimeBlock()

  const records = computed(() => clepsydra.records.value)
  const running = computed(() => clepsydra.running.value)
  const timers = computed(() => countdown.timers.value)

  const summaryMode = ref<'day' | 'week'>('day')
  const now = ref(new Date())

  const summary = computed(() => clepsydra.summary(summaryMode.value, now.value))
  const state = computed(() => clepsydra.state(now.value))
  const recordsByDate = computed(() => clepsydra.recordsByDate())

  /** 专注块 · 计划 vs 实际专注（INCR-425） */
  const focusReport = computed<FocusVsPlanReport>(() => {
    const recs = clepsydra.records.value
    if (summaryMode.value === 'day') {
      const today = todayKey()
      return aggregateFocusVsPlan(tb.blocks.value, recs, d => d === today)
    }
    const days = new Set(weekDaysOf(now.value))
    return aggregateFocusVsPlan(tb.blocks.value, recs, d => days.has(d))
  })

  /** 专注趋势 · 月/季（INCR-427） */
  const trendPeriod = ref<TrendPeriod>('month')
  const focusTrend = computed<FocusTrend>(() =>
    buildFocusTrend(tb.blocks.value, clepsydra.records.value, trendPeriod.value, now.value),
  )
  function trendPct(min: number): number {
    if (focusTrend.value.chartMax <= 0) return 0
    return Math.min(100, Math.round((min / focusTrend.value.chartMax) * 100))
  }

  /** 专注日历热力图（INCR-428） */
  const heatRange = ref<HeatRange>('quarter')
  const heatWindowDays = computed(() => (heatRange.value === 'year' ? 364 : 91))
  const focusHeatmap = computed<FocusHeatmap>(() =>
    buildFocusHeatmap(tb.blocks.value, clepsydra.records.value, now.value, heatWindowDays.value),
  )

  /** 专注时段分布（INCR-429） */
  const hourWindow = ref<HourWindow>('month')
  const hourWindowDays = computed(() =>
    hourWindow.value === 'week' ? 7 : hourWindow.value === 'month' ? 30 : 91,
  )
  const focusHourly = computed<FocusHourly>(() =>
    buildFocusHourly(clepsydra.records.value, now.value, hourWindowDays.value),
  )
  const hourWindowLabel = computed(() =>
    hourWindow.value === 'week' ? '本周' : hourWindow.value === 'month' ? '近一月' : '近一季',
  )
  const HOUR_CHART_MAX = 64
  function hourBarHeight(min: number): Record<string, string> {
    const max = focusHourly.value.peakMinutes
    const h = max > 0 ? Math.max(2, (min / max) * HOUR_CHART_MAX) : 2
    return { height: `${h}px` }
  }

  /** 专注分类占比（INCR-430） */
  const focusCategory = computed<FocusCategoryBreakdown>(() =>
    buildFocusCategoryBreakdown(clepsydra.records.value, now.value, hourWindowDays.value),
  )

  /** 专注目标达成率（INCR-431） */
  const goalWindow = ref<FocusGoalWindow>('today')
  const goalDraft = ref<number>(tb.focusGoal.value)
  const focusGoalProgress = computed<FocusGoalProgress>(() =>
    computeFocusGoalProgress(clepsydra.records.value, tb.focusGoal.value, goalWindow.value, now.value),
  )
  function saveFocusGoal(): void {
    tb.setFocusGoal(goalDraft.value)
  }

  /** 专注连续天数（INCR-432） */
  const focusStreak = computed<FocusStreak>(() => computeFocusStreak(clepsydra.records.value, now.value))

  /** 周/月复盘报告（INCR-433） */
  const focusReview = computed<FocusReview>(() =>
    buildFocusReview(clepsydra.records.value, now.value, hourWindowDays.value),
  )

  const categoryOptions = (Object.keys(WORK_CATEGORY_META) as WorkCategory[]).map(k => ({
    key: k,
    label: WORK_CATEGORY_META[k].label,
    icon: WORK_CATEGORY_META[k].icon,
    color: WORK_CATEGORY_META[k].color,
  }))

  const summaryModes = [
    { key: 'day' as const, label: '今日' },
    { key: 'week' as const, label: '本周' },
  ]

  const dominantLabel = computed(() => {
    const order: WorkCategory[] = ['project', 'daily', 'study', 'create', 'custom']
    const maxIdx = state.value.balanceIndex.reduce(
      (best, v, i) => (v > best.v ? { v, i } : best),
      { v: -1, i: 0 },
    ).i
    return WORK_CATEGORY_META[order[maxIdx]].label
  })

  const ringStyle = computed(() => ({
    // 透明玻璃质感，对齐幕僚玉珠：冷白月光进度弧（半透明），背景可透出
    background: `conic-gradient(rgba(216, 232, 252, 0.45) ${Math.round(state.value.threadDensity * 360)}deg, rgba(255, 255, 255, 0.05) 0deg)`,
    animation: `clp-spin ${Math.round(20 - state.value.rotationSpeed * 12)}s linear infinite`,
    // 提升为独立合成层：conic-gradient 只在首帧绘制，后续旋转由 GPU 变换纹理，
    // 避免每帧重绘渐变（移动端 WebView 上表现为闪烁）。
    willChange: 'transform',
  }))

  function barWidth(key: WorkCategory): number {
    const total = summary.value.totalSeconds
    if (total <= 0) return 0
    return Math.round((summary.value.byCategory[key] / total) * 100)
  }

  // ---- 工作计时 ----
  const startCategory = ref<WorkCategory>('project')
  const runningStartedAt = ref(new Date())

  function start() {
    clepsydra.startTimer({ category: startCategory.value })
    runningStartedAt.value = new Date()
  }

  function stop() {
    clepsydra.stopTimer()
  }

  function fmtClock(d: Date): string {
    const diff = Math.max(0, Math.floor((now.value.getTime() - d.getTime()) / 1000))
    const h = Math.floor(diff / 3600)
    const m = Math.floor((diff % 3600) / 60)
    const s = diff % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  // ---- 倒计时 ----
  const cdLabel = ref('')
  const cdCategory = ref<WorkCategory>('project')
  const cdSeconds = ref(1500)
  const cdRepeat = ref<CountdownRepeat>('once')

  function addCountdown() {
    countdown.add({
      label: cdLabel.value.trim(),
      category: cdCategory.value,
      totalSeconds: cdSeconds.value,
      repeat: cdRepeat.value,
    })
    cdLabel.value = ''
  }

  function cdStart(id: string) { countdown.start(id, now.value) }
  function cdPause(id: string) { countdown.pause(id, now.value) }
  function cdReset(id: string) { countdown.reset(id) }
  function cdRemove(id: string) { countdown.remove(id) }

  function fmtCountdown(t: CountdownTimer): string {
    const s = countdownRemaining(t, now.value)
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }

  function removeRecord(id: string) {
    clepsydra.removeRecord(id)
  }

  // ---- 每秒推进 ----
  let timer: ReturnType<typeof setInterval> | null = null
  timer = setInterval(() => {
    now.value = new Date()
    countdown.tickAll(now.value)
  }, 1000)

  watch(running, (r) => {
    if (r) runningStartedAt.value = new Date(r.startedAt)
  })

  onUnmounted(() => {
    if (timer) clearInterval(timer)
  })

  return {
    records, running, timers, summaryMode, now, summary, state, recordsByDate,
    focusReport, trendPeriod, focusTrend, trendPct,
    heatRange, focusHeatmap, hourWindow, focusHourly, hourWindowLabel, hourBarHeight,
    focusCategory, goalWindow, goalDraft, focusGoalProgress, saveFocusGoal, focusStreak, focusReview,
    categoryOptions, summaryModes, dominantLabel, ringStyle, barWidth,
    startCategory, runningStartedAt, start, stop, fmtClock,
    cdLabel, cdCategory, cdSeconds, cdRepeat, addCountdown, cdStart, cdPause, cdReset, cdRemove, fmtCountdown,
    removeRecord,
  }
}
