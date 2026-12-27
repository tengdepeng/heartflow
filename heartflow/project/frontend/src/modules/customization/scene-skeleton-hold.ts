// ============================================================
// L3 · 骨架完整展示（scene skeleton hold）· 超级自定义（默认关 · 零行为变化）
// ------------------------------------------------------------
// 3D 房间（家复刻 / 3D 地球）用 useDeferredSceneInit 把 WebGL 初始化延后到
// 骨架首帧之后。着色器缓存命中时 init 可能仅 ~60ms 就完成 ⇒ 骨架一闪而过，
// 用户几乎看不到「正在生成」的加载反馈。
//
// 本开关开启后：骨架至少完整展示一个 spinner 周期（0.7s ÷ 动效速度倍率）
// 才让 3D 场景就绪，加载反馈有始有终；关闭时 holdMs=0，完全沿用原行为。
//
// 纪律：纯本地 KV 开关，无常驻监听、无定时器；只在场景 schedule 时读一次
// holdMs getter。默认关闭 ⇒ 零行为变化、零开销。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

const KEY = 'ui:scene-skeleton-hold'
/** spinner 基准一圈时长（ms），与 states.css 的 .hf-spinner 0.7s 对齐。 */
const SPINNER_BASE_MS = 700

const enabled: Ref<boolean> = ref(storage.getKV<boolean>(KEY, false))

/**
 * 骨架应展示的最短时长（ms）。开启时 = 一个 spinner 周期（随 --hf-animate-speed
 * 缩放，读到无效值回退 700ms）；关闭时恒 0（零行为变化）。
 */
export function sceneSkeletonHoldMs(): number {
  if (!enabled.value) return 0
  let speed = 1
  if (typeof document !== 'undefined') {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue('--hf-animate-speed')
      .trim()
    const parsed = Number(raw)
    if (Number.isFinite(parsed) && parsed > 0) speed = parsed
  }
  return Math.round(SPINNER_BASE_MS / speed)
}

/** 设置开关：写 KV + 更新响应式状态（关闭零残留）。 */
export function setSceneSkeletonHold(on: boolean): void {
  const next = !!on
  enabled.value = next
  storage.setKV(KEY, next)
}

export function useSceneSkeletonHold() {
  return { sceneSkeletonHold: enabled, setSceneSkeletonHold, sceneSkeletonHoldMs }
}
