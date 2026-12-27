// 阅读番茄钟（借鉴「番茄浏览阅读器」）：纯本地计时 + 当日完成统计，不联网。
import { computed, ref } from 'vue'

export const POMODORO_PRESETS = [15, 25, 45] as const
export type PomodoroPresetMin = (typeof POMODORO_PRESETS)[number]
export type PomodoroPhase = 'idle' | 'running' | 'paused'

export interface PomodoroPersisted {
  presetMin: PomodoroPresetMin
  strict: boolean
  day: string
  completedToday: number
  minutesToday: number
}

export const POMODORO_STORAGE_KEY = 'hf:reader:pomodoro:v1'

function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isPreset(n: unknown): n is PomodoroPresetMin {
  return n === 15 || n === 25 || n === 45
}

export function formatPomodoroClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export function loadPomodoroState(storage: Storage | null | undefined, today: string): PomodoroPersisted {
  const fallback: PomodoroPersisted = {
    presetMin: 25,
    strict: false,
    day: today,
    completedToday: 0,
    minutesToday: 0,
  }
  if (!storage) return fallback
  try {
    const raw = storage.getItem(POMODORO_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PomodoroPersisted> | null
    if (!parsed || typeof parsed !== 'object') return fallback
    const presetMin = isPreset(parsed.presetMin) ? parsed.presetMin : 25
    const strict = parsed.strict === true
    if (parsed.day !== today) return { presetMin, strict, day: today, completedToday: 0, minutesToday: 0 }
    return {
      presetMin,
      strict,
      day: today,
      completedToday: Math.max(0, Math.floor(Number(parsed.completedToday) || 0)),
      minutesToday: Math.max(0, Math.floor(Number(parsed.minutesToday) || 0)),
    }
  } catch {
    return fallback
  }
}

export function savePomodoroState(storage: Storage | null | undefined, state: PomodoroPersisted): void {
  if (!storage) return
  try {
    storage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 本地存储不可用/写满时静默降级：计时仍可继续，仅不跨会话记忆
  }
}

export interface UseReaderPomodoroOptions {
  storage?: Storage | null
  now?: () => Date
  /** 完成一个完整番茄时回调（参数：本次分钟数） */
  onComplete?: (minutes: number) => void
}

export function useReaderPomodoro(options: UseReaderPomodoroOptions = {}) {
  const storage = options.storage !== undefined
    ? options.storage
    : (typeof localStorage !== 'undefined' ? localStorage : null)
  const now = options.now ?? (() => new Date())

  const day = ref(localDay(now()))
  const initial = loadPomodoroState(storage, day.value)
  const presetMin = ref<PomodoroPresetMin>(initial.presetMin)
  const strict = ref(initial.strict)
  const phase = ref<PomodoroPhase>('idle')
  const remainingSec = ref(initial.presetMin * 60)
  const elapsedSec = ref(0)
  const completedToday = ref(initial.completedToday)
  const minutesToday = ref(initial.minutesToday)
  const lastCompletedMinutes = ref(0)
  const lastCompletedAt = ref(0)
  let timer: ReturnType<typeof setInterval> | null = null

  const running = computed(() => phase.value === 'running')
  const paused = computed(() => phase.value === 'paused')
  const active = computed(() => phase.value !== 'idle')
  const totalSec = computed(() => presetMin.value * 60)
  const progress = computed(() =>
    totalSec.value > 0 ? Math.max(0, Math.min(1, 1 - remainingSec.value / totalSec.value)) : 0,
  )

  function persist(): void {
    savePomodoroState(storage, {
      presetMin: presetMin.value,
      strict: strict.value,
      day: day.value,
      completedToday: completedToday.value,
      minutesToday: minutesToday.value,
    })
  }

  function refreshDay(): void {
    const d = localDay(now())
    if (d === day.value) return
    day.value = d
    completedToday.value = 0
    minutesToday.value = 0
    persist()
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  function finish(): void {
    clearTimer()
    const minutes = presetMin.value
    phase.value = 'idle'
    elapsedSec.value = minutes * 60
    remainingSec.value = 0
    refreshDay()
    completedToday.value += 1
    minutesToday.value += minutes
    lastCompletedMinutes.value = minutes
    lastCompletedAt.value = Date.now()
    persist()
    options.onComplete?.(minutes)
  }

  function tick(): void {
    if (phase.value !== 'running') return
    refreshDay()
    if (remainingSec.value <= 1) {
      remainingSec.value = 0
      finish()
      return
    }
    remainingSec.value -= 1
    elapsedSec.value += 1
  }

  function ensureTimer(): void {
    if (timer !== null) return
    timer = setInterval(tick, 1000)
  }

  /** 开始/继续；严格模式下暂停后不能继续（暂停即作废） */
  function start(): void {
    if (phase.value === 'running') return
    refreshDay()
    if (phase.value === 'idle') {
      remainingSec.value = presetMin.value * 60
      elapsedSec.value = 0
    }
    phase.value = 'running'
    ensureTimer()
  }

  /** 暂停；严格模式返回 false 且不改状态（由调用方提示/作废） */
  function pause(): boolean {
    if (phase.value !== 'running') return false
    if (strict.value) return false
    phase.value = 'paused'
    clearTimer()
    return true
  }

  /** 结束本次（不记入完成统计）：清空计时，保留已选择的时长与严格模式 */
  function stop(): void {
    clearTimer()
    phase.value = 'idle'
    remainingSec.value = presetMin.value * 60
    elapsedSec.value = 0
  }

  function setPreset(min: PomodoroPresetMin): void {
    if (phase.value !== 'idle') return
    presetMin.value = min
    remainingSec.value = min * 60
    elapsedSec.value = 0
    persist()
  }

  function toggleStrict(): void {
    if (phase.value !== 'idle') return
    strict.value = !strict.value
    persist()
  }

  function dispose(): void {
    clearTimer()
  }

  return {
    presetMin,
    strict,
    phase,
    remainingSec,
    elapsedSec,
    completedToday,
    minutesToday,
    lastCompletedMinutes,
    lastCompletedAt,
    running,
    paused,
    active,
    totalSec,
    progress,
    start,
    pause,
    stop,
    setPreset,
    toggleStrict,
    tick,
    dispose,
  }
}