// ============================================================
// 更漏 · 工作记录空间模块导出
// ============================================================

export {
  WORK_CATEGORY_META,
  intensityLabel,
  windowStart,
  inWindow,
  recordSeconds,
  computeSummary,
  computeState,
  formatSeconds,
  genId,
  useClepsydra,
  resetClepsydra,
  STORAGE_KEY,
} from './clepsydra'
export type {
  WorkCategory,
  WorkRecord,
  CategoryMeta,
  ClepsydraState,
  ClepsydraSummary,
} from './clepsydra'

// ---- 呈现式工作节律（INCR-567：#13 任务熵 / #19 任务切换损耗）----
export { taskEntropy, taskSwitchCost, workRhythmPerception } from './work-rhythm'
export type { CategorySlice, TaskEntropyResult, TaskSwitchResult, WorkRhythmResult } from './work-rhythm'

// ---- 时间哨塔（倒计时）----
export {
  createCountdown,
  countdownRemaining,
  tickCountdown,
  startCountdown,
  pauseCountdown,
  resumeCountdown,
  resetCountdown,
  countdownStatusLabel,
  countdownToRecord,
  countdownRepeatLabel,
  COUNTDOWN_REPEAT_META,
  useClepsydraCountdown,
  COUNTDOWN_STORAGE_KEY,
} from './countdown'
export type { CountdownStatus, CountdownTimer, CountdownRepeat } from './countdown'

// ---- 自然语言任务解析 ----
export { parseTaskText, TASK_CATEGORY_KEYWORDS } from './task-parse'
export type { ParsedTask } from './task-parse'

// ---- 未完成回查 Replan（INCR-530）----
export {
  collectUnfinishedBlocks,
  replanSummary,
  nextDateKey,
  END_OF_DAY_MIN,
} from './replan'
export type { ReplanItem, ReplanSummary } from './replan'

// ---- 时间块日规划 ----
export {
  TASK_STORAGE_KEY,
  BLOCK_STORAGE_KEY,
  minutesToLabel,
  labelToMinutes,
  blockEndMin,
  mergeIntervals,
  freeGaps,
  sortTasksForSchedule,
  autoSchedule,
  scheduledMinutes,
  dayCoverage,
  weekCoverage,
  weekDaysOf,
  blocksForWeek,
  WEEK_START_DOW,
  detectOverlapIds,
  resolveFreeStart,
  maxDurationInGap,
  compactDayLayout,
  buildTemplate,
  instantiateTemplate,
  TEMPLATE_STORAGE_KEY,
  localDateKey,
  todayKey,
  blockToRecordInput,
  computePlanActual,
  aggregateFocusVsPlan,
  buildFocusTrend,
  buildFocusHeatmap,
  buildFocusHourly,
  buildFocusCategoryBreakdown,
  computeFocusGoalProgress,
  computeFocusStreak,
  buildFocusReview,
  GOAL_STORAGE_KEY,
  useTimeBlock,
  parseTaskInput,
} from './time-block'
export type {
  PlannedTask,
  TaskPriority,
  ParsedTaskInput,
  TimeBlock,
  Interval,
  AutoScheduleOptions,
  BlockTemplate,
  PlanActualReport,
  PlanActualCategoryRow,
  FocusVsPlanRow,
  FocusVsPlanReport,
  TrendPeriod,
  TrendBucket,
  FocusTrend,
  HeatRange,
  HeatDay,
  FocusHeatmap,
  HourWindow,
  HourFocus,
  FocusHourly,
  FocusCategorySlice,
  FocusCategoryBreakdown,
  FocusGoalWindow,
  FocusGoalProgress,
  FocusStreak,
  FocusReview,
} from './time-block'