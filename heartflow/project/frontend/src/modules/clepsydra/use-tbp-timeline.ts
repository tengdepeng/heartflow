// TimeBlockPanel: timeline geometry, grid labels and block inline styles.
import { computed, type Ref } from 'vue'
import { minutesToLabel } from './time-block'
import { DAY_END, DAY_START, PX_PER_MIN, WINDOW_MIN } from './tbp-window'

export function useTbpTimeline(anyRunning: Ref<boolean>, runningBlockId: Ref<string | null>) {
  const timelineHeight = Math.round(WINDOW_MIN * PX_PER_MIN)
  const gridHours = computed(() => {
    const arr: { min: number; label: string }[] = []
    for (let m = DAY_START; m <= DAY_END; m += 120) {
      arr.push({ min: m, label: minutesToLabel(m) })
    }
    return arr
  })

  function blockStyle(b: { id?: string; startMin: number; durationMin: number; done?: boolean }) {
    const top = Math.max(0, (b.startMin - DAY_START) * PX_PER_MIN)
    const height = Math.max(22, b.durationMin * PX_PER_MIN)
    let opacity = b.done ? 0.55 : 1
    if (anyRunning.value && b.id !== runningBlockId.value && b.id !== 'new') opacity = 0.4
    return { top: `${top}px`, height: `${height}px`, opacity }
  }
  function blockTimeLabel(b: { startMin: number; durationMin: number }): string {
    return `${minutesToLabel(b.startMin)}–${minutesToLabel(b.startMin + b.durationMin)}`
  }

  return { timelineHeight, gridHours, blockStyle, blockTimeLabel }
}
