// TimeBlockPanel: task input (NLP), auto schedule, conflict resolve, manual block and place-in-gap.
import { ref, type Ref } from 'vue'
import {
  freeGaps,
  labelToMinutes,
  parseTaskInput,
  resolveFreeStart,
} from './time-block'
import type { WorkCategory } from './clepsydra'
import { DAY_END, DAY_START } from './tbp-window'

export function useTbpTasks(
  tb: any,
  deps: {
    activeDate: Ref<string>
    viewMode: Ref<'day' | 'week'>
    weekDays: Ref<string[]>
    dayTasks: Ref<any[]>
    dayBlocks: Ref<any[]>
  },
) {
  const newTitle = ref('')
  const newCategory = ref<WorkCategory>('project')
  const newEst = ref(30)

  function addTask(): void {
    const raw = newTitle.value.trim()
    if (!raw) return
    const [y, m, d] = deps.activeDate.value.split('-').map(Number)
    const parsed = parseTaskInput(raw, { baseDate: new Date(y, m - 1, d), defaultMinutes: newEst.value })
    const t = tb.addTask({
      title: parsed.title,
      category: newCategory.value,
      estimatedMinutes: parsed.estimatedMinutes,
      date: parsed.date,
      priority: parsed.priority,
    })
    if (parsed.startTime != null) {
      const start = resolveFreeStart(tb.blocks.value, parsed.date, parsed.startTime, parsed.estimatedMinutes)
      tb.addBlock({
        date: parsed.date,
        startMin: start,
        durationMin: parsed.estimatedMinutes,
        category: newCategory.value,
        title: parsed.title,
        taskId: t.id,
      })
    }
    if (parsed.date !== deps.activeDate.value) deps.activeDate.value = parsed.date
    newTitle.value = ''
  }

  const lastScheduled = ref<number | null>(null)
  function runAutoSchedule(): void {
    lastScheduled.value = tb.autoScheduleForDate(deps.activeDate.value)
  }

  const lastResolvedMsg = ref('')
  function runResolveConflicts(): void {
    const opts = { dayStartMin: DAY_START, dayEndMin: DAY_END }
    let total = 0
    if (deps.viewMode.value === 'day') {
      total = tb.resolveConflictsForDate(deps.activeDate.value, opts)
    } else {
      for (const day of deps.weekDays.value) {
        total += tb.resolveConflictsForDate(day, opts)
      }
    }
    lastResolvedMsg.value = total > 0 ? `已紧凑重排 ${total} 个时间块，冲突已消解` : '当前没有可消解的时间块冲突'
  }

  const mbError = ref('')
  const mbStart = ref('09:00')
  const mbDur = ref(60)
  const mbCategory = ref<WorkCategory>('project')
  const mbTitle = ref('')

  function placeTask(taskId: string): void {
    const task = deps.dayTasks.value.find(t => t.id === taskId)
    if (!task) return
    const occupied = deps.dayBlocks.value.map(b => ({ startMin: b.startMin, endMin: b.startMin + b.durationMin }))
    occupied.push({ startMin: 12 * 60, endMin: 13 * 60 })
    const gaps = freeGaps(occupied, DAY_START, DAY_END)
    const need = task.estimatedMinutes
    const slot = gaps.find(g => g.endMin - g.startMin >= need)
    if (!slot) {
      mbError.value = '当日已无足够空隙放下该任务'
      return
    }
    mbError.value = ''
    tb.addBlock({
      date: deps.activeDate.value,
      startMin: slot.startMin,
      durationMin: need,
      category: task.category,
      title: task.title,
      taskId: task.id,
    })
  }

  function addManualBlock(): void {
    const s = labelToMinutes(mbStart.value)
    if (s === null) {
      mbError.value = '时间格式应为 HH:MM'
      return
    }
    if (mbDur.value < 5) {
      mbError.value = '时长至少 5 分钟'
      return
    }
    if (!mbTitle.value.trim()) {
      mbError.value = '请填写标题'
      return
    }
    mbError.value = ''
    tb.addBlock({
      date: deps.activeDate.value,
      startMin: s,
      durationMin: mbDur.value,
      category: mbCategory.value,
      title: mbTitle.value.trim(),
    })
    mbTitle.value = ''
  }


  return {
    newTitle,
    newCategory,
    newEst,
    addTask,
    lastScheduled,
    runAutoSchedule,
    lastResolvedMsg,
    runResolveConflicts,
    mbError,
    mbStart,
    mbDur,
    mbCategory,
    mbTitle,
    placeTask,
    addManualBlock,
  }
}
