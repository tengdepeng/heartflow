// 笔记编辑器 · G8 写作目标（默认关，本地持久化 hf:note:write-goal）
// 从 NoteEditor.vue 抽出；wordCount / visible 注入，计时器本簇自管并卸载清理。
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { storage } from '../../engine/storage'

const WRITE_GOAL_KEY = 'hf:note:write-goal'
const WRITE_GOAL_WORDS_KEY = 'hf:note:write-goal:words'
const WRITE_GOAL_MINS_KEY = 'hf:note:write-goal:mins'

export interface INoteGoalCtx {
  getWordCount: () => number
  isVisible: () => boolean
}

export function useNoteGoal(ctx: INoteGoalCtx) {
  const { getWordCount, isVisible } = ctx
  const writeGoal = ref<boolean>(storage.getKV(WRITE_GOAL_KEY, false))
  const targetWords = ref<number>(storage.getKV<number>(WRITE_GOAL_WORDS_KEY, 0))
  const targetMins = ref<number>(storage.getKV<number>(WRITE_GOAL_MINS_KEY, 0))
  watch(writeGoal, (v) => storage.setKV(WRITE_GOAL_KEY, v))
  watch(targetWords, (v) => storage.setKV(WRITE_GOAL_WORDS_KEY, Number.isFinite(v) && v >= 0 ? v : 0))
  watch(targetMins, (v) => storage.setKV(WRITE_GOAL_MINS_KEY, Number.isFinite(v) && v >= 0 ? v : 0))

  const elapsedSec = ref(0)
  let goalTimer: ReturnType<typeof setInterval> | null = null
  const elapsedMin = computed(() => Math.floor(elapsedSec.value / 60))

  function startGoalTimer(): void {
    stopGoalTimer()
    if (writeGoal.value && isVisible()) {
      goalTimer = setInterval(() => { elapsedSec.value++ }, 1000)
    }
  }
  function stopGoalTimer(): void {
    if (goalTimer !== null) {
      clearInterval(goalTimer)
      goalTimer = null
    }
  }
  function resetElapsed(): void { elapsedSec.value = 0 }

  const wordsMet = computed(() => targetWords.value > 0 && getWordCount() >= targetWords.value)
  const minsMet = computed(() => targetMins.value > 0 && elapsedMin.value >= targetMins.value)
  const goalMet = computed(
    () => (targetWords.value > 0 || targetMins.value > 0) &&
      (!targetWords.value || wordsMet.value) &&
      (!targetMins.value || minsMet.value),
  )
  const goalProgress = computed(() => {
    if (!targetWords.value || targetWords.value <= 0) return 0
    return Math.min(1, getWordCount() / targetWords.value)
  })
  const goalRingSvg = computed(() => {
    const p = goalProgress.value
    const r = 9
    const circ = 2 * Math.PI * r
    const off = circ * (1 - p)
    return (
      `<svg width="22" height="22" viewBox="0 0 22 22" class="goal-ring-svg" aria-hidden="true">` +
      `<circle cx="11" cy="11" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3"/>` +
      `<circle cx="11" cy="11" r="${r}" fill="none" stroke-width="3" stroke-linecap="round" ` +
      `stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 11 11)" style="stroke: var(--accent, #d4a574)"/>` +
      `</svg>`
    )
  })

  watch([writeGoal, () => isVisible()], () => {
    if (writeGoal.value && isVisible()) startGoalTimer()
    else stopGoalTimer()
  })
  onBeforeUnmount(stopGoalTimer)

  return {
    writeGoal, targetWords, targetMins, elapsedSec, elapsedMin,
    wordsMet, minsMet, goalMet, goalProgress, goalRingSvg,
    startGoalTimer, stopGoalTimer, resetElapsed,
  }
}
