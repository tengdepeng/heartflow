// TimeBlockPanel: current-day tasks, blocks, coverage and overlap detection.
import { computed, type Ref } from 'vue'
import { detectOverlapIds, type PlannedTask, type TimeBlock } from './time-block'

export function useTbpDay(tb: any, activeDate: Ref<string>, windowMin: number) {
  const dayTasks = computed<PlannedTask[]>(() => tb.tasksForDate(activeDate.value))
  const dayBlocks = computed<TimeBlock[]>(() => tb.blocksForDate(activeDate.value))
  const unscheduled = computed<PlannedTask[]>(() => tb.unscheduledTasksForDate(activeDate.value))
  const scheduledMin = computed(() => dayBlocks.value.reduce((s: number, b: any) => s + b.durationMin, 0))
  const coverage = computed(() => Math.min(1, scheduledMin.value / windowMin))
  const overlapIds = computed(() => detectOverlapIds(tb.blocks.value))
  const overlapCount = computed(() => overlapIds.value.size)

  return { dayTasks, dayBlocks, unscheduled, scheduledMin, coverage, overlapIds, overlapCount }
}
