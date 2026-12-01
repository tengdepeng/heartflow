import { computed, reactive, ref, watch } from 'vue'

export interface IViewerGestureDeps {
  /** 查看器开关（后置声明，以 getter 注入避免 TDZ） */
  getViewerOpen: () => boolean
  /** Esc / 点背景关闭查看器：由视图提供，关闭时会复位缩放 */
  closeViewer: () => void
  /** 1x 横拖切图：由视图提供（依赖 viewerEntry 等视图状态） */
  step: (delta: number) => void
}

/**
 * 照片日记全屏查看器的缩放 + 手势逻辑。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * 规格：双击 1x↔2.5x（原点=双击点）；滚轮缩放（原点=光标，1–4x 钳制）；
 * 双指 pinch 缩放（原点=两指中点）；1x 时单指/鼠标横拖切图（跟手平移 + 阈值 80px）；
 * scale>1 时拖拽 = pan 看图且禁切图；Esc/切图/关闭 ⇒ 复位。
 */
export function usePhotoDiaryViewerGesture(deps: IViewerGestureDeps) {
  const stageEl = ref<HTMLElement | null>(null)
  /** 全屏查看器容器（role="dialog"）：打开时接收焦点，Esc 才能关闭 */
  const viewerEl = ref<HTMLElement | null>(null)

  const viewerZoom = reactive({ scale: 1, tx: 0, ty: 0 })
  const ZOOM_MIN = 1
  const ZOOM_MAX = 4
  const ZOOM_DBL = 2.5
  const SWIPE_THRESHOLD = 80
  const viewerImgStyle = computed(() => ({
    transform: `translate(${viewerZoom.tx}px, ${viewerZoom.ty}px) scale(${viewerZoom.scale})`,
  }))
  function resetViewerZoom() {
    viewerZoom.scale = 1
    viewerZoom.tx = 0
    viewerZoom.ty = 0
  }
  function clampZoom(s: number): number {
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, s))
  }
  /** 以 (ox, oy)（相对 stage 的坐标）为原点缩放到 next，保持该点下的图像内容不动 */
  function zoomAt(ox: number, oy: number, next: number) {
    const stage = stageEl.value
    const w = stage?.clientWidth ?? 1
    const h = stage?.clientHeight ?? 1
    const prev = viewerZoom.scale
    const k = next / prev
    // 原点相对 stage 中心的偏移量随缩放等比放大
    viewerZoom.tx = (viewerZoom.tx + (ox - w / 2)) * k - (ox - w / 2)
    viewerZoom.ty = (viewerZoom.ty + (oy - h / 2)) * k - (oy - h / 2)
    viewerZoom.scale = next
  }

  let viewerOpener: HTMLElement | null = null
  /**
   * 打开全屏查看器 ⇒ 焦点移入对话框；关闭 ⇒ 焦点还给触发元素。
   * 修复键盘陷阱：此前查看器只有「点图 / 点背景」能关闭，键盘用户进入后无法退出
   * （工具栏虽有上一张/下一张，但无关闭路径）。flush:'post' 保证 DOM 已更新，
   * 此时 document.activeElement 仍是触发元素，正好记作还焦点目标。
   */
  watch(
    () => deps.getViewerOpen(),
    (open) => {
      if (open) {
        viewerOpener = (document.activeElement as HTMLElement) || null
        viewerEl.value?.focus()
      } else if (viewerOpener) {
        viewerOpener.focus()
        viewerOpener = null
      }
    },
    { flush: 'post' }
  )

  /**
   * Esc 行为（对齐 T06-1 规格「Esc/切图/关闭 ⇒ 复位」）：
   * 有缩放时 Esc 先复位缩放；未缩放时关闭全屏查看器。
   * 此前规格注释写了「Esc 复位」，但组件并无任何 Esc 处理 ⇒ 规格与实现不一致。
   */
  function onViewerEsc() {
    if (viewerZoom.scale > 1.01) {
      resetViewerZoom()
      return
    }
    deps.closeViewer()
  }
  function onViewerWheel(e: WheelEvent) {
    const stage = stageEl.value
    if (!stage) return
    const r = stage.getBoundingClientRect()
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
    zoomAt(e.clientX - r.left, e.clientY - r.top, clampZoom(viewerZoom.scale * factor))
  }
  function onViewerDblClick(e: MouseEvent) {
    const stage = stageEl.value
    if (!stage) return
    const r = stage.getBoundingClientRect()
    if (viewerZoom.scale > 1.01) resetViewerZoom()
    else zoomAt(e.clientX - r.left, e.clientY - r.top, ZOOM_DBL)
  }

  // pointer 统一鼠标 / 触摸 / 笔：单点横拖=切图或 pan，双指=pinch
  const pointers = new Map<number, { x: number; y: number }>()
  let pinchDist = 0
  let dragMoved = false
  let swipeDraftX = 0
  function onViewerPointerDown(e: PointerEvent) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    dragMoved = false
    swipeDraftX = 0
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }
  function onViewerPointerMove(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return
    const prev = pointers.get(e.pointerId)!
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true
    if (pointers.size >= 2) {
      // 双指 pinch：距离比 ⇒ 缩放；中点固定为原点
      const [a, b] = [...pointers.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const stage = stageEl.value
      if (stage && pinchDist > 0 && dist > 0) {
        const r = stage.getBoundingClientRect()
        zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, clampZoom(viewerZoom.scale * (dist / pinchDist)))
      }
      pinchDist = dist
      swipeDraftX = 0
      return
    }
    if (viewerZoom.scale > 1.01) {
      // 缩放态：拖拽 = pan
      viewerZoom.tx += dx
      viewerZoom.ty += dy
    } else {
      // 1x 态：横向跟手（松手达阈值才切图；纵向不管，避免与系统手势打架）
      swipeDraftX += dx
    }
  }
  function onViewerPointerUp(e: PointerEvent) {
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinchDist = 0
    if (pointers.size === 0 && viewerZoom.scale <= 1.01 && Math.abs(swipeDraftX) >= SWIPE_THRESHOLD) {
      deps.step(swipeDraftX < 0 ? 1 : -1)
    }
    swipeDraftX = 0
  }
  /** stage 单击：吞掉拖拽后的合成 click（防误关闭），其余交给关闭；stop 防冒泡到 .pd-viewer 的关闭 */
  function onStageClick(e: MouseEvent) {
    e.stopPropagation()
    if (dragMoved) {
      dragMoved = false
      return
    }
    deps.closeViewer()
  }

  return {
    stageEl,
    viewerEl,
    viewerZoom,
    viewerImgStyle,
    resetViewerZoom,
    clampZoom,
    zoomAt,
    onViewerEsc,
    onViewerWheel,
    onViewerDblClick,
    onViewerPointerDown,
    onViewerPointerMove,
    onViewerPointerUp,
    onStageClick,
  }
}
