// TimeBlockPanel: pointer drag (move / resize / create) with free-gap avoidance.
import { ref, type Ref } from 'vue'
import { maxDurationInGap, resolveFreeStart, type TimeBlock } from './time-block'
import type { WorkCategory } from './clepsydra'
import { DAY_END, DAY_START, PX_PER_MIN } from './tbp-window'

const SNAP_MIN = 5

interface DragState {
  id: string
  mode: 'move' | 'resize' | 'create'
  pointerId: number
  startY: number
  startX: number
  origStartMin: number
  origDuration: number
  origDate: string
  gridRect?: DOMRect
  colWidth?: number
}

function snap(v: number): number {
  return Math.max(0, Math.round(v / SNAP_MIN) * SNAP_MIN)
}

export function useTbpDrag(
  tb: any,
  deps: {
    viewMode: Ref<'day' | 'week'>
    activeDate: Ref<string>
    weekDays: Ref<string[]>
    mbCategory: Ref<WorkCategory>
  },
) {
  const drag = ref<DragState | null>(null)
  const dragPreview = ref<{ id: string; startMin: number; durationMin: number; date: string } | null>(null)
  const weekGridEl = ref<HTMLElement | null>(null)
  const timelineEl = ref<HTMLElement | null>(null)

  function onBlockPointerDown(e: PointerEvent, b: TimeBlock): void {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const rect = deps.viewMode.value === 'week' && weekGridEl.value ? weekGridEl.value.getBoundingClientRect() : undefined
    drag.value = {
      id: b.id,
      mode: 'move',
      pointerId: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      origStartMin: b.startMin,
      origDuration: b.durationMin,
      origDate: b.date,
      gridRect: rect,
      colWidth: rect ? rect.width / 7 : undefined,
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }
  function onResizePointerDown(e: PointerEvent, b: TimeBlock): void {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    drag.value = {
      id: b.id,
      mode: 'resize',
      pointerId: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      origStartMin: b.startMin,
      origDuration: b.durationMin,
      origDate: b.date,
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }
  function onPointerMove(e: PointerEvent): void {
    const d = drag.value
    if (!d) return
    const dy = e.clientY - d.startY
    if (d.mode === 'create') {
      const curMin = d.origStartMin + dy / PX_PER_MIN
      const s = snap(Math.min(d.origStartMin, curMin))
      const dur = snap(Math.max(SNAP_MIN, Math.abs(curMin - d.origStartMin)))
      const resolved = resolveFreeStart(tb.blocks.value, d.origDate, s, dur, {
        windowStartMin: DAY_START,
        windowEndMin: DAY_END,
      })
      dragPreview.value = { id: 'new', startMin: resolved, durationMin: dur, date: d.origDate }
      return
    }
    if (d.mode === 'move') {
      const newStart = snap(d.origStartMin + dy / PX_PER_MIN)
      let newDate = d.origDate
      if (d.gridRect && d.colWidth) {
        const idx = Math.max(0, Math.min(6, Math.floor((e.clientX - d.gridRect.left) / d.colWidth)))
        newDate = deps.weekDays.value[idx] ?? d.origDate
      }
      const resolved = resolveFreeStart(tb.blocks.value, newDate, newStart, d.origDuration, {
        excludeId: d.id,
        windowStartMin: DAY_START,
        windowEndMin: DAY_END,
      })
      dragPreview.value = { id: d.id, startMin: resolved, durationMin: d.origDuration, date: newDate }
    } else {
      const newDur = snap(d.origDuration + dy / PX_PER_MIN)
      const maxDur = maxDurationInGap(tb.blocks.value, d.origDate, d.id, d.origStartMin, {
        windowStartMin: DAY_START,
        windowEndMin: DAY_END,
      })
      const clamped = Math.max(SNAP_MIN, Math.min(newDur, maxDur))
      dragPreview.value = { id: d.id, startMin: d.origStartMin, durationMin: clamped, date: d.origDate }
    }
  }
  function onPointerUp(): void {
    const d = drag.value
    const p = dragPreview.value
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    if (d && p) {
      if (d.mode === 'create') {
        if (p.durationMin >= SNAP_MIN) {
          tb.addBlock({
            date: p.date,
            startMin: p.startMin,
            durationMin: p.durationMin,
            category: deps.mbCategory.value,
            title: '新块',
          })
        }
      } else if (d.mode === 'move') {
        tb.setBlockPlacement(d.id, p.date, p.startMin)
      } else {
        tb.resizeBlock(d.id, p.durationMin)
      }
    }
    drag.value = null
    dragPreview.value = null
  }

  function onTimelinePointerDown(e: PointerEvent): void {
    if (deps.viewMode.value !== 'day') return
    if (e.button !== 0) return
    e.preventDefault()
    const el = timelineEl.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    const startMin = snap((e.clientY - rect.top) / PX_PER_MIN + DAY_START)
    drag.value = {
      id: 'new',
      mode: 'create',
      pointerId: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      origStartMin: startMin,
      origDuration: 0,
      origDate: deps.activeDate.value,
      gridRect: rect,
      colWidth: undefined,
    }
    dragPreview.value = { id: 'new', startMin, durationMin: 0, date: deps.activeDate.value }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  function onWeekGridPointerDown(e: PointerEvent): void {
    if (deps.viewMode.value !== 'week') return
    if (e.button !== 0) return
    e.preventDefault()
    const el = weekGridEl.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    const colWidth = rect.width / 7
    const idx = Math.max(0, Math.min(6, Math.floor((e.clientX - rect.left) / colWidth)))
    const date = deps.weekDays.value[idx] ?? deps.activeDate.value
    const startMin = snap((e.clientY - rect.top) / PX_PER_MIN + DAY_START)
    drag.value = {
      id: 'new',
      mode: 'create',
      pointerId: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      origStartMin: startMin,
      origDuration: 0,
      origDate: date,
      gridRect: undefined,
      colWidth: undefined,
    }
    dragPreview.value = { id: 'new', startMin, durationMin: 0, date }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  return {
    drag,
    dragPreview,
    weekGridEl,
    timelineEl,
    onBlockPointerDown,
    onResizePointerDown,
    onPointerMove,
    onPointerUp,
    onTimelinePointerDown,
    onWeekGridPointerDown,
  }
}
