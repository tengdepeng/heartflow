// ============================================================
// 安全岛 · 五击触发侦测器
// 监测 2 秒内 5 次快速点击/触摸，触发安全岛进入动画
// ============================================================

import { ref, onMounted, onUnmounted } from 'vue'
import { useRuntimeState } from '../../../resonance/bridges/runtime'

/** 五击触发配置 */
export interface SanctuaryTriggerConfig {
  /** 窗口时间（毫秒），默认 2000ms */
  windowMs?: number
  /** 所需点击次数，默认 5 */
  tapCount?: number
  /** 是否在触发后自动退出（调试用），默认 false */
  autoExit?: boolean
}

/** 一次指针按压的运动轨迹（用于区分「轻点」与「上下滑动」） */
export interface TapMotion {
  startX: number
  startY: number
  startTime: number
  maxMovePx: number
}

/** 轻点判定：位移小、时长短，才算一次五击计数。
 *  滑动手势虽然也会产生 pointerdown，但 maxMovePx 会远大于阈值，绝不能误入安全岛。 */
export function isTapGesture(motion: TapMotion, endTime: number, maxMovePx = 12, maxDurationMs = 350): boolean {
  const duration = endTime - motion.startTime
  return duration >= 0 && duration <= maxDurationMs && motion.maxMovePx <= maxMovePx
}

/** 五击黑名单：交互控件与壳层一律不计入，且会清空已有计数。
 *  真机证据：连续点底栏 5 次会被旧实现判成五击 → sanctuary-overlay 覆盖全屏，
 *  表现为「底栏闪一下 / 点不到」。安全岛是内容区的隐藏手势，不该抢导航交互。 */
const SANCTUARY_EXCLUDED_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[contenteditable="true"]',
  '.floating-nav',
  '.bar-cluster',
  '.nav-bar',
  '.sidebar-overlay',
  '.sanctuary-overlay',
  '[role="dialog"]',
  '[aria-modal="true"]',
  '[data-no-sanctuary-trigger]',
].join(',')

export function isSanctuaryExcludedTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false
  return !!target.closest(SANCTUARY_EXCLUDED_SELECTOR)
}

export function useSanctuaryTrigger(config: SanctuaryTriggerConfig = {}) {
  const {
    windowMs = 2000,
    tapCount = 5,
    autoExit = false,
  } = config

  const { isSanctuaryActive, enterSanctuary, exitSanctuary } = useRuntimeState()

  /** 点击时间戳队列 */
  const tapTimestamps = ref<number[]>([])
  /** 当前进度（0-1），用于视觉反馈 */
  const triggerProgress = ref(0)
  /** 是否在触发冷却中 */
  const isCooldown = ref(false)

  let clearTimer: ReturnType<typeof setTimeout> | null = null

  /** 重置点击队列 */
  function resetTaps() {
    tapTimestamps.value = []
    triggerProgress.value = 0
    if (clearTimer) {
      clearTimeout(clearTimer)
      clearTimer = null
    }
  }

  /** 处理点击事件 */
  function handleTap() {
    if (isCooldown.value || isSanctuaryActive.value) return

    const now = Date.now()
    tapTimestamps.value.push(now)

    // 清除旧窗口外的点击
    tapTimestamps.value = tapTimestamps.value.filter(
      (ts) => now - ts < windowMs
    )

    // 更新进度
    triggerProgress.value = tapTimestamps.value.length / tapCount

    // 检查是否达到触发条件
    if (tapTimestamps.value.length >= tapCount) {
      // 触发安全岛
      isCooldown.value = true
      enterSanctuary()

      // 可选：自动退出（调试用）
      if (autoExit) {
        setTimeout(() => {
          exitSanctuary()
          isCooldown.value = false
        }, 3000)
      } else {
        // 触发后延迟重置，允许用户在安全岛内操作
        setTimeout(() => {
          isCooldown.value = false
        }, 1000)
      }

      resetTaps()
      return
    }

    // 设置窗口超时重置
    if (clearTimer) clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      resetTaps()
    }, windowMs)
  }

  /** 手动重置进度 */
  function reset() {
    resetTaps()
    isCooldown.value = false
  }

  // ⚠️ 五击必须区分「轻点」与「上下滑动」：旧实现在 pointerdown 直接计数，
  // 手机上连续 5 次滚动手势会被误判成 5 击，直接弹出安全岛遮罩，表现为「上下滑动卡死」。
  // 现在按下只记录候选，抬手时按位移/时长判定：只有真正的轻点才进入队列。
  const pending = new Map<number, TapMotion>()

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // 底栏/侧栏/按钮等交互控件不参与五击；并清空此前在内容区攒下的计数。
    if (isSanctuaryExcludedTarget(e.target)) {
      pending.delete(e.pointerId)
      resetTaps()
      return
    }
    // 多指手势直接作废，避免 pinch / 双指滚动误计
    if (pending.size > 0) {
      pending.clear()
      return
    }
    pending.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      maxMovePx: 0,
    })
  }

  function onPointerMove(e: PointerEvent) {
    const motion = pending.get(e.pointerId)
    if (!motion) return
    motion.maxMovePx = Math.max(
      motion.maxMovePx,
      Math.hypot(e.clientX - motion.startX, e.clientY - motion.startY),
    )
  }

  function onPointerUp(e: PointerEvent) {
    const motion = pending.get(e.pointerId)
    pending.delete(e.pointerId)
    // 抬手落在交互控件上同样不计入（例如从内容区拖到按钮上松手）
    if (isSanctuaryExcludedTarget(e.target)) {
      resetTaps()
      return
    }
    if (!motion) return
    motion.maxMovePx = Math.max(
      motion.maxMovePx,
      Math.hypot(e.clientX - motion.startX, e.clientY - motion.startY),
    )
    if (isTapGesture(motion, Date.now())) handleTap()
  }

  function onPointerCancel(e: PointerEvent) {
    pending.delete(e.pointerId)
  }

  onMounted(() => {
    document.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerup', onPointerUp, { passive: true })
    document.addEventListener('pointercancel', onPointerCancel, { passive: true })
  })

  onUnmounted(() => {
    document.removeEventListener('pointerdown', onPointerDown)
    document.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerup', onPointerUp)
    document.removeEventListener('pointercancel', onPointerCancel)
    pending.clear()
    if (clearTimer) clearTimeout(clearTimer)
  })

  return {
    triggerProgress,
    isCooldown,
    reset,
  }
}