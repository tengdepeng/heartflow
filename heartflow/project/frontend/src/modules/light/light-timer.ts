// ============================================================
// 留光阁 · 冥想定时器引擎（INCR-652）
// Web Audio API 合成引导音效（开始铃 / 节拍铃 / 结束铃）
// 零音频文件下载 · 纯本地合成
// ============================================================

import { ref, computed, reactive, onUnmounted, watch } from 'vue'
import { storage } from '../../engine/storage'
import { MEDITATION_TYPE_META, type MeditationType } from './types'

// ============================================================
// Web Audio 铃音合成（纯函数，可独立测试）
// ============================================================

/** 铃音合成选项 */
export interface BellOptions {
  /** 频率 Hz，默认 880Hz（A5） */
  frequency?: number
  /** 持续秒数，默认 1.2 */
  duration?: number
  /** 音量 0-1，默认 0.35 */
  volume?: number
  /** 波形：sine=柔和 / triangle=明亮 / ring=铃铛混响 */
  type?: 'sine' | 'triangle' | 'ring'
}

/**
 * 纯函数：在给定 AudioContext 上播放一声铃音
 *
 * 用 OscillatorNode + GainNode 包络（ADSR 简化版：attack → decay）
 * 零网络依赖、零音频文件、可测试（传入 mock AudioContext）
 */
export function playBell(
  ctx: AudioContext | OfflineAudioContext,
  opts: BellOptions = {},
): void {
  const {
    frequency = 880,
    duration = 1.2,
    volume = 0.35,
    type = 'sine',
  } = opts

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.frequency.setValueAtTime(frequency, now)

  // ADSR 包络：快速 attack（0.02s）→ 自然 decay（duration-attack）
  const attack = 0.02
  const peak = Math.max(0, Math.min(1, volume))
  const sustain = peak * 0.6
  const releaseStart = Math.max(now + attack, now + duration - 0.4)

  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(peak, now + attack)
  gain.gain.linearRampToValueAtTime(sustain, now + Math.min(duration * 0.3, 0.2))
  gain.gain.exponentialRampToValueAtTime(0.001, releaseStart)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  if (type === 'ring') {
    const osc2 = ctx.createOscillator()
    osc2.frequency.setValueAtTime(frequency * 1.5, now)
    osc2.type = 'triangle'
    const gain2 = ctx.createGain()
    gain2.gain.setValueAtTime(0, now)
    gain2.gain.linearRampToValueAtTime(peak * 0.3, now + 0.015)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.8)
    osc2.connect(gain2).connect(ctx.destination)
    osc2.start(now)
    osc2.stop(now + duration + 0.05)
  }

  osc.connect(gain).connect(ctx.destination)

  switch (type) {
    case 'triangle': osc.type = 'triangle'; break
    case 'ring':
    case 'sine':
    default: osc.type = 'sine'
  }

  osc.start(now)
  osc.stop(now + duration + 0.05)
}

/** 预设铃音（Headspace/Calm 风格温和提示音） */
export const BELL_PRESETS = {
  /** 开始铃：深沉 528Hz（静心开场） */
  start: { frequency: 528, duration: 1.5, volume: 0.3, type: 'ring' as const },
  /** 节拍铃：柔和 880Hz（冥想中每隔 N 分钟轻提示） */
  interval: { frequency: 880, duration: 0.8, volume: 0.2, type: 'sine' as const },
  /** 结束铃：1046Hz（温和收束） */
  end: { frequency: 1046, duration: 2.0, volume: 0.28, type: 'ring' as const },
}

// ============================================================
// 状态机
// ============================================================

export type MeditationTimerState = 'idle' | 'running' | 'paused' | 'completed'

export interface MeditationTimerConfig {
  /** 预设时长（分钟） */
  durationMinutes: number
  /** 当前冥想类型 */
  meditationType: MeditationType | null
  /** 是否启用节拍铃（每 intervalMinutes 分钟轻提示） */
  intervalBellEnabled: boolean
  /** 节拍铃间隔（分钟） */
  intervalMinutes: number
  /** 是否播放开始铃 */
  playStartBell: boolean
  /** 是否播放结束铃 */
  playEndBell: boolean
}

const DEFAULT_CONFIG: MeditationTimerConfig = {
  durationMinutes: 5,
  meditationType: null,
  intervalBellEnabled: false,
  intervalMinutes: 3,
  playStartBell: true,
  playEndBell: true,
}

const TIMER_PREF_KEY = 'hf:light:timer_pref'

function loadPref(): MeditationTimerConfig {
  try {
    const raw = storage.getKV<string>(TIMER_PREF_KEY, '')
    if (!raw) return { ...DEFAULT_CONFIG }
    const parsed = JSON.parse(raw) as Partial<MeditationTimerConfig>
    return { ...DEFAULT_CONFIG, ...parsed }
  } catch { return { ...DEFAULT_CONFIG } }
}

function savePref(cfg: MeditationTimerConfig): void {
  try { storage.setKV(TIMER_PREF_KEY, JSON.stringify(cfg)) } catch { /* noop */ }
}

// ============================================================
// useMeditationTimer composable
// ============================================================

export function useMeditationTimer() {
  // config 用 reactive：template 和 script 都直接 config.xxx，vue-tsc 类型推断正确
  const config = reactive<MeditationTimerConfig>(loadPref())
  // state 用 reactive 包装成对象：template 直接 state.value（string union），script 也同
  const state = reactive<{ value: MeditationTimerState }>({ value: 'idle' })
  const remainingSeconds = ref(0)
  let tickTimer: ReturnType<typeof setInterval> | null = null
  let bellTimer: ReturnType<typeof setInterval> | null = null
  let audioCtx: AudioContext | null = null

  // 偏好变更持久化（watch 也能监听 reactive）
  watch(config, (v) => savePref({ ...v }), { deep: true })

  const totalSeconds = computed(() => Math.max(1, config.durationMinutes * 60))

  const displayRemaining = computed(() =>
    state.value === 'idle' ? totalSeconds.value : remainingSeconds.value
  )

  const elapsedSeconds = computed(() => totalSeconds.value - remainingSeconds.value)
  const progress = computed(() => {
    if (totalSeconds.value === 0) return 0
    return Math.max(0, Math.min(1, 1 - remainingSeconds.value / totalSeconds.value))
  })

  function formatMMSS(sec: number): string {
    const s = Math.max(0, Math.floor(sec))
    const m = Math.floor(s / 60)
    const ss = s % 60
    return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  }

  const displayTime = computed(() => formatMMSS(displayRemaining.value))

  // ---- AudioContext 懒初始化 ----

  function ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (audioCtx) return audioCtx
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioCtx = new Ctor()
      return audioCtx
    } catch { return null }
  }

  function playPresetBell(preset: keyof typeof BELL_PRESETS) {
    const ctx = ensureAudio()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    playBell(ctx, BELL_PRESETS[preset])
  }

  // ---- 定时器控制 ----

  function clearTimers() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null }
    if (bellTimer) { clearInterval(bellTimer); bellTimer = null }
  }

  function start() {
    if (state.value === 'running') return
    if (state.value === 'idle' || remainingSeconds.value === 0) {
      remainingSeconds.value = totalSeconds.value
    }
    state.value = 'running'

    if (config.playStartBell) playPresetBell('start')

    tickTimer = setInterval(() => {
      remainingSeconds.value--
      if (remainingSeconds.value <= 0) complete()
    }, 1000)

    if (config.intervalBellEnabled && config.intervalMinutes > 0) {
      const intervalMs = config.intervalMinutes * 60 * 1000
      bellTimer = setInterval(() => {
        playPresetBell('interval')
      }, intervalMs)
    }
  }

  function pause() {
    if (state.value !== 'running') return
    clearTimers()
    state.value = 'paused'
  }

  function resume() {
    if (state.value !== 'paused') return
    state.value = 'running'
    tickTimer = setInterval(() => {
      remainingSeconds.value--
      if (remainingSeconds.value <= 0) complete()
    }, 1000)
  }

  function stop() {
    clearTimers()
    state.value = 'idle'
    remainingSeconds.value = 0
  }

  function complete() {
    clearTimers()
    state.value = 'completed'
    remainingSeconds.value = 0
    if (config.playEndBell) playPresetBell('end')
  }

  function skipToEnd() {
    if (state.value === 'idle') return
    complete()
  }

  // ---- 配置便捷方法 ----

  function setMeditationType(t: MeditationType) {
    config.meditationType = t
    config.durationMinutes = MEDITATION_TYPE_META[t]?.durationSuggestion ?? 5
  }

  function setDurationMinutes(min: number) {
    config.durationMinutes = Math.max(1, Math.min(90, Math.round(min)))
    config.meditationType = null
  }

  onUnmounted(() => {
    clearTimers()
    if (audioCtx) {
      try { void audioCtx.close() } catch { /* ignore */ }
      audioCtx = null
    }
  })

  return {
    // reactive：template 和 script 都直接 .xxx，vue-tsc 类型推断正确
    config,
    state,
    // ref
    remainingSeconds,
    // computed
    totalSeconds,
    elapsedSeconds,
    progress,
    displayTime,
    // 控制
    start, pause, resume, stop, skipToEnd,
    // 配置
    setMeditationType, setDurationMinutes,
    // 内部导出（测试用）
    _playBell: playBell,
    _ensureAudio: ensureAudio,
  }
}
