// 幕僚小人动作状态机（低 CPU · 帧切换 + CSS transform）
// ------------------------------------------------------------
// 真源资源：public/companion/sprite_*.png（同角色 384x576 透明底姿态帧）。
// 设计要点：
// - 不新增 rAF / 高频轮询：只用低频 setTimeout 调度「偶发」小动作（眨眼/招手/
//   伸懒腰/来回踱步/按气质定格），每轮动作结束回到 stand，再等 1.5~6.5s 下一轮；
//   页面隐藏（document.hidden）与 prefers-reduced-motion 下完全静默；
// - 只改 img.src 与 CSS transform/opacity 动画，不触发布局重排；
// - 自定义皮肤（用户导入的载体图）或几何球形态不走内置帧，原样保留；
// - 帧图模块级预加载一次，避免切帧闪白；卸载/失活时清理全部定时器与监听。
// 被 MirrorSelf.vue（应用内全局小人）与 CompanionSprite.vue（桌面窗/养成面板）共用。

import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { CompanionMood } from './companion-moods'

export type FigurePose =
  | 'stand'
  | 'blink'
  | 'walk_l'
  | 'walk_r'
  | 'wave'
  | 'stretch_mid'
  | 'stretch_high'
  | 'cool'
  | 'snarky'
  | 'sleepy'

export type FigurePoseKind =
  | 'idle'
  | 'blink'
  | 'wave'
  | 'hop'
  | 'stretch-mid'
  | 'stretch-high'
  | 'walk-left'
  | 'walk-right'
  | 'hold'

export const DEFAULT_FIGURE_SKIN = '/companion/linxiaoman.png'

/** 姿态 → 帧图 URL（字段名即姿态名，便于状态机直接消费） */
export const FIGURE_FRAMES: Record<FigurePose, string> = {
  stand: '/companion/sprite_stand.png',
  blink: '/companion/sprite_blink.png',
  walk_l: '/companion/sprite_walk_l.png',
  walk_r: '/companion/sprite_walk_r.png',
  wave: '/companion/sprite_wave.png',
  stretch_mid: '/companion/sprite_stretch_mid.png',
  stretch_high: '/companion/sprite_stretch_high.png',
  cool: '/companion/sprite_cool.png',
  snarky: '/companion/sprite_snarky.png',
  sleepy: '/companion/sprite_sleepy.png',
}

let framesPreloaded = false
function preloadFigureFrames(): void {
  if (framesPreloaded) return
  if (typeof Image === 'undefined') return
  framesPreloaded = true
  for (const src of Object.values(FIGURE_FRAMES)) {
    try {
      const img = new Image()
      img.src = src
    } catch {
      /* 预加载失败不影响按需加载 */
    }
  }
}

function normalizeMood(raw: CompanionMood | undefined): CompanionMood {
  switch (raw) {
    case 'clingy':
    case 'lively':
    case 'cool':
    case 'snarky':
    case 'sleepy':
    case 'gentle':
      return raw
    default:
      return 'gentle'
  }
}

/** 各气质待机间隔（ms）：活泼更常动，困倦更安静 */
const IDLE_RANGE: Record<CompanionMood, [number, number]> = {
  lively: [1500, 2800],
  clingy: [1900, 3200],
  gentle: [2400, 4000],
  snarky: [2200, 3800],
  cool: [3200, 5200],
  sleepy: [3600, 6500],
}

type ActionId = 'blink' | 'wave' | 'stretch' | 'walk' | 'hop' | 'hold'

/** 各气质动作权重表（[动作, 权重]） */
const ACTION_TABLE: Record<CompanionMood, [ActionId, number][]> = {
  gentle: [['blink', 34], ['wave', 26], ['stretch', 16], ['walk', 14], ['hold', 10]],
  clingy: [['blink', 22], ['wave', 34], ['walk', 20], ['stretch', 10], ['hop', 14]],
  lively: [['blink', 16], ['wave', 24], ['walk', 28], ['stretch', 12], ['hop', 20]],
  cool: [['blink', 46], ['hold', 28], ['walk', 10], ['wave', 8], ['stretch', 8]],
  snarky: [['blink', 34], ['hold', 26], ['wave', 18], ['walk', 12], ['hop', 10]],
  sleepy: [['blink', 48], ['hold', 40], ['stretch', 6], ['wave', 6]],
}

/** 点击反应：不同气质给不同定格帧（外层的 ms-tap-* 弹跳/晃动仍由共享层驱动） */
function reactPose(mood: CompanionMood): { pose: FigurePose; kind: FigurePoseKind; ms: number } {
  switch (mood) {
    case 'lively':
      return { pose: 'wave', kind: 'hop', ms: 760 }
    case 'clingy':
      return { pose: 'wave', kind: 'wave', ms: 900 }
    case 'cool':
      return { pose: 'cool', kind: 'hold', ms: 900 }
    case 'snarky':
      return { pose: 'snarky', kind: 'hold', ms: 900 }
    case 'sleepy':
      return { pose: 'sleepy', kind: 'hold', ms: 1000 }
    case 'gentle':
    default:
      return { pose: 'wave', kind: 'wave', ms: 860 }
  }
}

function pickWeighted(weights: [ActionId, number][]): ActionId {
  const total = weights.reduce((sum, [, w]) => sum + w, 0)
  let roll = Math.random() * total
  for (const [id, w] of weights) {
    roll -= w
    if (roll <= 0) return id
  }
  return weights[0]?.[0] ?? 'blink'
}

export interface UseCompanionFigureOptions {
  /** 当前气质（影响动作频率与定格姿态） */
  mood?: MaybeRefOrGetter<CompanionMood | undefined>
  /** 是否启用内置帧动作；false 时原样显示 baseImage（自定义皮肤） */
  enabled?: MaybeRefOrGetter<boolean>
  /** 初始/静态图（自定义皮肤或 reduced-motion 回落） */
  baseImage?: MaybeRefOrGetter<string | undefined>
  /** 首个动作前的静置延迟（ms），默认 220ms 切到 stand 帧 */
  settleDelay?: number
}

export function useCompanionFigure(opts: UseCompanionFigureOptions = {}) {
  const baseImage = computed(
    () => toValue(opts.baseImage) || DEFAULT_FIGURE_SKIN,
  )
  const enabled = computed(() =>
    opts.enabled === undefined ? true : !!toValue(opts.enabled),
  )

  const frameSrc = ref(baseImage.value)
  const pose = ref<FigurePose>('stand')
  const poseKind = ref<FigurePoseKind>('idle')
  const active = ref(false)

  let timer: ReturnType<typeof setTimeout> | undefined
  let stepTimer: ReturnType<typeof setTimeout> | undefined
  let started = false
  let reduced = false
  let pageHidden = false
  let mediaQuery: MediaQueryList | null = null

  function clearTimer(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  function clearStepTimer(): void {
    if (stepTimer !== undefined) clearTimeout(stepTimer)
    stepTimer = undefined
  }
  function clearAll(): void {
    clearTimer()
    clearStepTimer()
  }

  function currentMood(): CompanionMood {
    return normalizeMood(toValue(opts.mood))
  }

  function randomIdleDelay(): number {
    const [lo, hi] = IDLE_RANGE[currentMood()]
    return Math.round(lo + Math.random() * (hi - lo))
  }

  function setPose(nextPose: FigurePose, nextKind: FigurePoseKind): void {
    pose.value = nextPose
    poseKind.value = nextKind
    if (enabled.value && frameSrc.value === FIGURE_FRAMES[nextPose]) return
    frameSrc.value = FIGURE_FRAMES[nextPose]
  }

  function settleToStand(): void {
    pose.value = 'stand'
    poseKind.value = 'idle'
    if (enabled.value) frameSrc.value = FIGURE_FRAMES.stand
  }

  function scheduleNext(delay = randomIdleDelay()): void {
    clearTimer()
    if (!started || !enabled.value || reduced || pageHidden) return
    timer = setTimeout(runAction, delay)
  }

  function runAction(): void {
    if (!started || !enabled.value || reduced || pageHidden) return
    const mood = currentMood()
    const action = pickWeighted(ACTION_TABLE[mood])
    active.value = true

    switch (action) {
      case 'blink': {
        setPose('blink', 'blink')
        timer = setTimeout(() => {
          settleToStand()
          active.value = false
          scheduleNext()
        }, 170)
        break
      }
      case 'wave': {
        setPose('wave', 'wave')
        timer = setTimeout(() => {
          settleToStand()
          active.value = false
          scheduleNext()
        }, 1250)
        break
      }
      case 'stretch': {
        setPose('stretch_mid', 'stretch-mid')
        timer = setTimeout(() => {
          setPose('stretch_high', 'stretch-high')
          timer = setTimeout(() => {
            settleToStand()
            active.value = false
            scheduleNext()
          }, 900)
        }, 420)
        break
      }
      case 'walk': {
        const dir: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right'
        let step = 0
        const totalSteps = 6 + (Math.random() < 0.5 ? 0 : 2)
        const walkFrame = (i: number): FigurePose =>
          i % 2 === 0
            ? dir === 'left' ? 'walk_l' : 'walk_r'
            : dir === 'left' ? 'walk_r' : 'walk_l'
        const stepKind: FigurePoseKind = dir === 'left' ? 'walk-left' : 'walk-right'
        const advance = (): void => {
          if (!started || !enabled.value || reduced || pageHidden) return
          if (step >= totalSteps) {
            clearStepTimer()
            settleToStand()
            active.value = false
            scheduleNext()
            return
          }
          const f = walkFrame(step)
          pose.value = f
          poseKind.value = stepKind
          frameSrc.value = FIGURE_FRAMES[f]
          step += 1
          stepTimer = setTimeout(advance, 280)
        }
        advance()
        break
      }
      case 'hop': {
        setPose('wave', 'hop')
        timer = setTimeout(() => {
          settleToStand()
          active.value = false
          scheduleNext()
        }, 620)
        break
      }
      case 'hold':
      default: {
        const frame: FigurePose =
          mood === 'cool' ? 'cool' : mood === 'snarky' ? 'snarky' : mood === 'sleepy' ? 'sleepy' : 'stand'
        setPose(frame, 'hold')
        timer = setTimeout(() => {
          settleToStand()
          active.value = false
          scheduleNext()
        }, mood === 'sleepy' ? 2200 : 1350)
        break
      }
    }
  }

  function start(): void {
    clearAll()
    if (!enabled.value) {
      frameSrc.value = baseImage.value
      pose.value = 'stand'
      poseKind.value = 'idle'
      return
    }
    preloadFigureFrames()
    if (reduced || pageHidden) {
      frameSrc.value = baseImage.value
      return
    }
    started = true
    const settle = opts.settleDelay ?? 220
    timer = setTimeout(() => {
      if (!started || !enabled.value || reduced || pageHidden) return
      frameSrc.value = FIGURE_FRAMES.stand
      scheduleNext()
    }, settle)
  }

  function stop(): void {
    started = false
    clearAll()
    active.value = false
  }

  /** 点击轻点：立即做一个气质化反应（帧 + CSS 姿态），随后回到待机 */
  function react(): void {
    if (!enabled.value || reduced) return
    preloadFigureFrames()
    clearAll()
    started = true
    const r = reactPose(currentMood())
    active.value = true
    setPose(r.pose, r.kind)
    timer = setTimeout(() => {
      settleToStand()
      active.value = false
      scheduleNext()
    }, r.ms)
  }

  function onVisibilityChange(): void {
    pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
    if (pageHidden) {
      clearAll()
      active.value = false
      if (enabled.value && !reduced) settleToStand()
    } else if (started) {
      scheduleNext(600)
    }
  }

  function onReducedChange(e: MediaQueryListEvent): void {
    reduced = e.matches
    if (reduced) {
      clearAll()
      active.value = false
      pose.value = 'stand'
      poseKind.value = 'idle'
      frameSrc.value = baseImage.value
    } else if (started) {
      scheduleNext(800)
    }
  }

  watch(
    [enabled, baseImage],
    ([on, base]) => {
      stop()
      frameSrc.value = base
      pose.value = 'stand'
      poseKind.value = 'idle'
      if (on) start()
    },
  )

  onMounted(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      reduced = mediaQuery.matches
      mediaQuery.addEventListener?.('change', onReducedChange)
    }
    if (typeof document !== 'undefined') {
      pageHidden = document.visibilityState === 'hidden'
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    if (enabled.value) start()
  })

  onBeforeUnmount(() => {
    stop()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
    mediaQuery?.removeEventListener?.('change', onReducedChange)
    mediaQuery = null
  })

  const poseClass = computed(() => {
    switch (poseKind.value) {
      case 'blink':
        return 'cf-pose--blink'
      case 'wave':
        return 'cf-pose--wave'
      case 'hop':
        return 'cf-pose--hop'
      case 'stretch-mid':
        return 'cf-pose--stretch-mid'
      case 'stretch-high':
        return 'cf-pose--stretch-high'
      case 'walk-left':
        return 'cf-pose--walk-left'
      case 'walk-right':
        return 'cf-pose--walk-right'
      case 'hold':
        return 'cf-pose--hold'
      default:
        return ''
    }
  })

  return {
    frameSrc,
    pose,
    poseKind,
    poseClass,
    active,
    react,
    start,
    stop,
    /** 供内部测试/调试观察调度是否在跑 */
    isRunning: () => started,
  }
}