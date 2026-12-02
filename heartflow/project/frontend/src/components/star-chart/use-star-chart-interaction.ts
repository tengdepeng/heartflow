// 就地交互：拖拽旋转、键盘微调、复位、视场夹取。不自动旋转、不弹窗。
import { ref, type Ref } from 'vue'
import { clampFov, DEFAULT_CENTER_RA, DEFAULT_LATITUDE } from '../../modules/civilization/starchart'

export interface IStarChartInteractionDeps {
  centerRa: Ref<number>
  fovDeg: Ref<number>
  latitude: Ref<number>
  selected: Ref<string | null>
  size: number
}

export function useStarChartInteraction(deps: IStarChartInteractionDeps) {
  const svgRef = ref<SVGSVGElement | null>(null)
  const dragging = ref(false)
  const lastPointer = ref<{ x: number; y: number } | null>(null)

  function onPointerDown(e: PointerEvent) {
    dragging.value = true
    lastPointer.value = { x: e.clientX, y: e.clientY }
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e: PointerEvent) {
    if (!dragging.value || !lastPointer.value) return
    const dx = e.clientX - lastPointer.value.x
    // 横向拖 1 像素 ≈ 视场的 0.6°（缩放感知的换算）
    const degPerPx = deps.fovDeg.value / deps.size
    deps.centerRa.value =
      (((deps.centerRa.value + (dx * degPerPx) / 15) % 24) + 24) % 24
    lastPointer.value = { x: e.clientX, y: e.clientY }
  }
  function onPointerUp() {
    dragging.value = false
    lastPointer.value = null
  }

  /** 键盘可达（无障碍） */
  function nudge(delta: number) {
    deps.centerRa.value = (((deps.centerRa.value + delta) % 24) + 24) % 24
  }

  function resetView() {
    deps.centerRa.value = DEFAULT_CENTER_RA
    deps.fovDeg.value = 120
    deps.latitude.value = DEFAULT_LATITUDE
    deps.selected.value = null
  }

  /** 外部把 fov 设成非法值时（如滑杆边界）也夹紧，避免坐标退化 */
  function safeFov(v: number): number {
    return clampFov(v)
  }

  return {
    svgRef,
    dragging,
    lastPointer,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    nudge,
    resetView,
    safeFov,
  }
}
