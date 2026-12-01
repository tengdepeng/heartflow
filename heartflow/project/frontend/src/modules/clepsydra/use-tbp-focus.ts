// TimeBlockPanel: block <-> focus session binding and the live focus banner.
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { TimeBlock } from './time-block'

export function useTbpFocus(tb: any, clepsydra: any) {
  const runningBlockId = computed(() => tb.runningBlockId.value)
  const anyRunning = computed(() => runningBlockId.value !== null)

  function isBlockRunning(b: TimeBlock): boolean {
    return runningBlockId.value === b.id
  }
  function toggleFocus(b: TimeBlock): void {
    if (isBlockRunning(b)) tb.stopFocusOnBlock(b.id)
    else tb.startFocusOnBlock(b.id)
  }

  const nowTs = ref(Date.now())
  let focusTick: ReturnType<typeof setInterval> | null = null
  function stopFocusTick(): void {
    if (focusTick !== null) {
      clearInterval(focusTick)
      focusTick = null
    }
  }
  function startFocusTick(): void {
    stopFocusTick()
    nowTs.value = Date.now()
    focusTick = setInterval(() => { nowTs.value = Date.now() }, 1000)
  }
  watch(anyRunning, (v) => { if (v) startFocusTick(); else stopFocusTick() })
  onScopeDispose(stopFocusTick)

  const focusElapsedSec = computed(() => {
    const r = clepsydra.running.value
    if (!r) return 0
    return Math.max(0, Math.round((nowTs.value - new Date(r.startedAt).getTime()) / 1000))
  })
  const focusBlock = computed(() => {
    const id = runningBlockId.value
    if (!id) return null
    return tb.blocks.value.find((b: TimeBlock) => b.id === id) ?? null
  })
  const focusBlockTitle = computed(() => focusBlock.value?.title ?? clepsydra.running.value?.note ?? '')

  function endFocusSession(): void {
    const id = runningBlockId.value
    if (id) tb.stopFocusOnBlock(id)
  }

  return {
    runningBlockId,
    anyRunning,
    isBlockRunning,
    toggleFocus,
    nowTs,
    focusElapsedSec,
    focusBlock,
    focusBlockTitle,
    endFocusSession,
  }
}
