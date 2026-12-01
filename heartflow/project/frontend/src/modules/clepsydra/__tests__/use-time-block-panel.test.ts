// ============================================================
// TimeBlockPanel 逻辑簇 composable 测试（红灯先行）
// 视图/日期、日统计、拖拽、专注、复盘、回查、排程任务、模板、时间轴渲染
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { effectScope, ref, computed } from 'vue'
import { useTbpView } from '../use-tbp-view'
import { useTbpDay } from '../use-tbp-day'
import { useTbpDrag } from '../use-tbp-drag'
import { useTbpFocus } from '../use-tbp-focus'
import { useTbpReport } from '../use-tbp-report'
import { useTbpReplan } from '../use-tbp-replan'
import { useTbpTasks } from '../use-tbp-tasks'
import { useTbpTemplates } from '../use-tbp-templates'
import { useTbpTimeline } from '../use-tbp-timeline'

const TODAY = '2026-12-01'

function mkTb(over: Record<string, any> = {}): any {
  return {
    todayKey: () => TODAY,
    localDateKey: (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    blocks: ref([] as any[]),
    tasksForDate: () => [],
    blocksForDate: () => [],
    unscheduledTasksForDate: () => [],
    addTask: vi.fn(() => ({ id: 't1' })),
    addBlock: vi.fn(),
    removeTask: vi.fn(),
    removeBlock: vi.fn(),
    updateTask: vi.fn(),
    setBlockPlacement: vi.fn(),
    resizeBlock: vi.fn(),
    toggleBlock: vi.fn(),
    moveBlock: vi.fn(),
    autoScheduleForDate: vi.fn(() => 2),
    resolveConflictsForDate: vi.fn(() => 3),
    saveTemplateFromDate: vi.fn(() => 1),
    applyTemplate: vi.fn(() => ({ tasks: 2, blocks: 3 })),
    planActualForDate: vi.fn(() => ({ plannedMin: 60, actualMin: 45, deltaMin: -15, completionRate: 0.75, byCategory: [] })),
    planActualForWeek: vi.fn(() => ({ plannedMin: 300, actualMin: 200, deltaMin: -100, completionRate: 0.66, byCategory: [] })),
    runningBlockId: ref(null as string | null),
    startFocusOnBlock: vi.fn(),
    stopFocusOnBlock: vi.fn(),
    templates: ref([] as any[]),
    removeTemplate: vi.fn(),
    ...over,
  }
}

function block(id: string, date = TODAY, startMin = 540, durationMin = 60): any {
  return { id, date, startMin, durationMin, category: 'project', title: id, done: false }
}

describe('useTbpView 日/周视图与日期导航', () => {
  it('切周/切日/回本周都只改 activeDate，周标签随日期变化', () => {
    const v = useTbpView(mkTb({ blocks: ref([block('a')]) }))
    expect(v.activeDate.value).toBe(TODAY)
    expect(v.viewMode.value).toBe('day')
    expect(v.weekDays.value).toHaveLength(7)
    expect(v.weekRangeLabel.value).toMatch(/11-\d\d/)
    expect(v.dateLabel.value).toContain('今天')
    v.shiftDate(1)
    expect(v.activeDate.value).toBe('2026-12-02')
    v.goToday()
    v.shiftWeek(1)
    expect(v.activeDate.value).toBe('2026-12-08')
    v.goThisWeek()
    expect(v.activeDate.value).toBe(TODAY)
    v.selectDay('2026-12-03')
    expect(v.isToday('2026-12-03')).toBe(false)
    expect(v.dayBlocksInWeek(TODAY)).toHaveLength(1)
  })
})

describe('useTbpDay 日统计与重叠', () => {
  it('聚合当日任务/块/覆盖率/重叠数', () => {
    const tb = mkTb({
      blocks: ref([block('a'), block('b', TODAY, 570), block('c', '2026-12-02')]),
      tasksForDate: () => [{ id: 't1' }],
      blocksForDate: () => [block('a'), block('b', TODAY, 570)],
      unscheduledTasksForDate: () => [{ id: 't2' }],
    })
    const d = useTbpDay(tb, ref(TODAY), 960)
    expect(d.dayTasks.value).toHaveLength(1)
    expect(d.dayBlocks.value).toHaveLength(2)
    expect(d.unscheduled.value).toHaveLength(1)
    expect(d.scheduledMin.value).toBe(120)
    expect(d.coverage.value).toBeCloseTo(120 / 960)
    expect(d.overlapCount.value).toBe(2)
    expect(d.overlapIds.value.has('a')).toBe(true)
    expect(d.overlapIds.value.has('b')).toBe(true)
  })
})

describe('useTbpDrag 拖拽预览与落库', () => {
  it('移动块时按 Y 换算起点并用 resolveFreeStart 避让，松手写回', () => {
    const tb = mkTb({ blocks: ref([block('a')]) })
    const scope = effectScope()
    const d = scope.run(() => useTbpDrag(tb, {
      viewMode: ref<'day' | 'week'>('day'),
      activeDate: ref(TODAY),
      weekDays: computed(() => ['2026-11-30', TODAY, '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']),
      mbCategory: ref('project' as any),
    }))!
    d.onBlockPointerDown({ button: 0, pointerId: 1, clientY: 100, clientX: 100, preventDefault() {}, stopPropagation() {} } as any, block('a'))
    expect(d.drag.value?.mode).toBe('move')
    d.onPointerMove({ clientY: 135, clientX: 100 } as any)
    expect(d.dragPreview.value?.id).toBe('a')
    d.onPointerUp()
    expect(tb.setBlockPlacement).toHaveBeenCalledTimes(1)
    expect(d.drag.value).toBeNull()
    scope.stop()
  })
  it('框选新建只写新块，不改已有块', () => {
    const tb = mkTb()
    const d = useTbpDrag(tb, {
      viewMode: ref<'day' | 'week'>('day'),
      activeDate: ref(TODAY),
      weekDays: computed(() => []),
      mbCategory: ref('project' as any),
    })
    d.timelineEl.value = { getBoundingClientRect: () => ({ top: 100 }) } as any
    d.onTimelinePointerDown({ button: 0, pointerId: 2, clientY: 142, clientX: 20, preventDefault() {} } as any)
    d.onPointerMove({ clientY: 190, clientX: 20 } as any)
    d.onPointerUp()
    expect(tb.addBlock).toHaveBeenCalledTimes(1)
    expect(tb.setBlockPlacement).not.toHaveBeenCalled()
  })
})

describe('useTbpFocus 专注绑定与屏护', () => {
  it('开始/结束专注走 store，计时只在运行态启动且卸载清理', () => {
    vi.useFakeTimers()
    const tb = mkTb({ blocks: ref([block('a')]) })
    const clepsydra: any = { running: ref(null as any), records: ref([]) }
    const scope = effectScope()
    const f = scope.run(() => useTbpFocus(tb, clepsydra))!
    const b = block('a')
    f.toggleFocus(b)
    expect(tb.startFocusOnBlock).toHaveBeenCalledWith('a')
    expect(f.isBlockRunning(b)).toBe(false)
    tb.runningBlockId.value = 'a'
    clepsydra.running.value = { startedAt: new Date(Date.now() - 5000).toISOString(), note: '备注' }
    expect(f.anyRunning.value).toBe(true)
    expect(f.focusBlockTitle.value).toBe('a')
    scope.stop()
    vi.useRealTimers()
  })
})

describe('useTbpReport 复盘偏差展示', () => {
  it('按视图选日/周报表，偏差色与进度条口径一致', () => {
    const tb = mkTb()
    const rep = useTbpReport(tb, { records: ref([]) } as any, {
      viewMode: ref<'day' | 'week'>('day'),
      weekDays: computed(() => []),
      activeDate: ref(TODAY),
    })
    expect(rep.planActual.value.plannedMin).toBe(60)
    expect(rep.signedDelta.value).toBe('-15′')
    expect(rep.deltaClass()).toBe('tbp-report-val--under')
    expect(rep.signed(20)).toBe('+20′')
    expect(rep.focusDeltaClass({ deltaMin: 5 } as any)).toBe('tbp-block-focus--over')
    expect(rep.focusBarPct({ plannedMin: 50, actualMin: 75 } as any)).toBe(100)
  })
})

describe('useTbpReplan 未完成回查三选一', () => {
  it('顺延/删除/移入待办池分别调用对应原语', () => {
    const tb = mkTb({ updateTask: vi.fn(), removeBlock: vi.fn(), setBlockPlacement: vi.fn() })
    const r = useTbpReplan(tb, ref(TODAY))
    const item: any = { block: block('a'), hasTask: true, taskId: 't1' }
    r.replanTomorrow(item)
    expect(tb.setBlockPlacement).toHaveBeenCalledWith('a', '2026-12-02', 540)
    r.replanToPool(item)
    expect(tb.updateTask).toHaveBeenCalledWith('t1', { date: '2026-12-02' })
    r.replanDrop(item)
    expect(tb.removeBlock).toHaveBeenCalledWith('a')
  })
})

describe('useTbpTasks 待办、自动排程、冲突消解、手动建块', () => {
  it('自然语言解析命中起始时间时额外建块，校验错误不落库', () => {
    const tb = mkTb()
    const activeDate = ref(TODAY)
    const tasks = useTbpTasks(tb, {
      activeDate,
      viewMode: ref<'day' | 'week'>('day'),
      weekDays: computed(() => [TODAY]),
      dayTasks: computed(() => [] as any[]),
      dayBlocks: computed(() => [] as any[]),
    })
    tasks.newTitle.value = '明天下午3点 写周报 60分钟'
    tasks.addTask()
    expect(tb.addTask).toHaveBeenCalledTimes(1)
    expect(tb.addBlock).toHaveBeenCalledTimes(1)
    tasks.mbStart.value = '99:99'
    tasks.mbTitle.value = 'x'
    tasks.addManualBlock()
    expect(tb.addBlock).toHaveBeenCalledTimes(1)
    expect(tasks.mbError.value).toBe('时间格式应为 HH:MM')
    expect(activeDate.value).toBe('2026-12-02') // NLP "明天" switches the view date
    tasks.runAutoSchedule()
    expect(tb.autoScheduleForDate).toHaveBeenCalledWith('2026-12-02')
  })
})

describe('useTbpTemplates 模板另存与套用', () => {
  it('空标题不可另存，成功套用后保留提示', () => {
    const tb = mkTb({ tasksForDate: () => [{}], blocksForDate: () => [{}] })
    const t = useTbpTemplates(tb, ref(TODAY))
    expect(t.canSaveTemplate.value).toBe(false)
    t.tplName.value = '工作日'
    expect(t.canSaveTemplate.value).toBe(true)
    t.saveCurrentAsTemplate()
    expect(tb.saveTemplateFromDate).toHaveBeenCalledWith('工作日', TODAY)
    t.applyTpl('id1')
    expect(t.lastTemplateMsg.value).toContain('2 任务 + 3 块')
  })
})

describe('useTbpTimeline 时间轴渲染', () => {
  it('块样式按窗口换算 top/height，专注态降透明度但排除当前块', () => {
    const t = useTbpTimeline(ref(true), ref('a'))
    expect(t.gridHours.value).toHaveLength(9)
    expect(t.timelineHeight).toBe(672)
    expect(t.blockTimeLabel({ startMin: 540, durationMin: 60 })).toBe('09:00–10:00')
    expect(t.blockStyle({ id: 'a', startMin: 540, durationMin: 60 }).opacity).toBe(1)
    expect(t.blockStyle({ id: 'b', startMin: 540, durationMin: 60 }).opacity).toBe(0.4)
  })
})
