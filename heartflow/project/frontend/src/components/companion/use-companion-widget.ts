// 幕僚珠：位置/隐藏的本地持久化、指针拖拽与响应式定位样式
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { storage } from '../../engine/storage'
import { ZERO_SAFE, floatPosToPx, pxToFloatPos, type FloatAnchor, type FloatPos } from '../../utils/float-pos'

export interface ICompanionWidgetState {
  rx: number
  ry: number
  anchor: FloatAnchor
  hidden: boolean
}

export interface ICompanionWidgetDeps {
  embedded: () => boolean
  homeCentered?: () => boolean
  centered?: () => boolean
  hallAnchor?: () => { x: number; y: number } | null
  clearPanels: () => void
  onDragEnd: () => void
}

const WIDGET_KEY = 'companion-widget'

// 兼容旧绝对坐标数据：运行时迁移一次（旧 {x,y} -> 相对 FloatPos）
function loadWidget(): ICompanionWidgetState {
  const raw = storage.getKV<{ x?: number; y?: number; rx?: number; ry?: number; anchor?: FloatAnchor; hidden?: boolean }>(WIDGET_KEY, {})
  if (typeof raw?.x === 'number' && typeof raw?.y === 'number') {
    const vw = window.innerWidth || 1280
    const vh = window.innerHeight || 800
    const p = pxToFloatPos(raw.x, raw.y, 'br', vw, vh)
    return { rx: p.rx, ry: p.ry, anchor: p.anchor, hidden: !!raw.hidden }
  }
  return { rx: raw?.rx ?? 0, ry: raw?.ry ?? 0, anchor: raw?.anchor ?? 'br', hidden: !!raw?.hidden }
}

export function useCompanionWidget(deps: ICompanionWidgetDeps) {
  const widget = ref<ICompanionWidgetState>(loadWidget())
  const dragPos = ref<FloatPos | null>(null)

  // 响应式视口尺寸：窗口缩放时驱动 wrapperStyle 重算，否则拖动过的珠子在缩窗后僵死不跟随
  const viewport = ref({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  })
  function onViewportResize() {
    viewport.value = { w: window.innerWidth, h: window.innerHeight }
  }
  onMounted(() => window.addEventListener('resize', onViewportResize))
  onUnmounted(() => window.removeEventListener('resize', onViewportResize))

  // 旧绝对坐标数据：还原 dragPos（拖拽接管后才写回相对坐标）
  {
    const raw = storage.getKV<{ x?: number; y?: number }>(WIDGET_KEY, {})
    if (typeof raw?.x === 'number' && typeof raw?.y === 'number') {
      const vw = window.innerWidth || 1280
      const vh = window.innerHeight || 800
      dragPos.value = pxToFloatPos(raw.x, raw.y, 'br', vw, vh)
    }
  }

  const hidden = ref<boolean>(!!widget.value.hidden)
  function persistWidget() {
    storage.setKV(WIDGET_KEY, {
      rx: dragPos.value?.rx ?? 0,
      ry: dragPos.value?.ry ?? 0,
      anchor: dragPos.value?.anchor ?? ('br' as FloatAnchor),
      hidden: hidden.value,
    })
  }
  function hideBead() { hidden.value = true; persistWidget() }
  function restoreBead() { hidden.value = false; persistWidget() }

  // 手势：按住并移动 = 重定位；未移动松手 = 单击（唤对话）
  // ★ 移动阈值：市面桌宠通行做法（Loomy/DesktopPet 规划）专设阈值区分「轻点抖动」与
  //   真拖动，避免拖动结束误触/吞掉点击。真机手指轻点常伴随位移，8px 太紧⇒误判拖拽、
  //   click 被 suppressClick 吞掉，表现为「点了没反应」（滕 12-09 真机反馈）。
  const DRAG_THRESHOLD = 12
  let pressing = false
  let moved = false
  let startX = 0
  let startY = 0
  let endX = 0
  let endY = 0
  let pressId = -1
  /** 按下前的珠体位置快照：轻点抖动被误判为拖动时用于撤销，避免珠体跳位 */
  let dragPosBeforePress: ReturnType<typeof pxToFloatPos> | null = null
  const isDragging = ref(false)
  let suppressClick = false

  function canDrag() {
    // 仅「内嵌卡片」由宿主控制位置；其余页面（含宅院居中 / 门厅锚定）均可自由拖动
    return !deps.embedded()
  }

  function onPointerDown(e: PointerEvent) {
    deps.clearPanels()
    if (!canDrag()) return
    pressing = true
    moved = false
    startX = e.clientX ?? 0
    startY = e.clientY ?? 0
    endX = startX
    endY = startY
    dragPosBeforePress = dragPos.value
    pressId = e.pointerId
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* noop */ }
  }
  function onPointerMove(e: PointerEvent) {
    if (!pressing || !canDrag()) return
    endX = e.clientX ?? 0
    endY = e.clientY ?? 0
    const dx = endX - startX
    const dy = endY - startY
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    moved = true
    isDragging.value = true
    const w = 54
    const h = 54
    const vw = window.innerWidth
    const vh = window.innerHeight
    const x = Math.max(w / 2 + 4, Math.min(vw - w / 2 - 4, e.clientX ?? startX))
    const y = Math.max(h / 2 + 4, Math.min(vh - h / 2 - 4, e.clientY ?? startY))
    dragPos.value = pxToFloatPos(x, y, 'br', vw, vh)
  }
  function onPointerUp(e: PointerEvent) {
    if (!pressing) return
    pressing = false
    try { if (pressId >= 0) (e.currentTarget as HTMLElement).releasePointerCapture?.(pressId) } catch { /* noop */ }
    pressId = -1
    // 二次判定：中途抖动超阈值、但松手时已回到阈值内 ⇒ 视为轻点，不是拖动。
    // 撤销珠体位置、不吞 click，保证真机轻点必定触发对话/菜单。
    const finalDist = Math.hypot((e.clientX ?? 0) - startX, (e.clientY ?? 0) - startY)
    if (isDragging.value && finalDist < DRAG_THRESHOLD) {
      isDragging.value = false
      dragPos.value = dragPosBeforePress
      dragPosBeforePress = null
      moved = false
      return
    }
    dragPosBeforePress = null
    if (isDragging.value) {
      isDragging.value = false
      if (moved) {
        persistWidget()
        suppressClick = true
        setTimeout(() => { suppressClick = false }, 0)
        deps.onDragEnd()   // 拖动珠体即收起径向菜单
      }
      moved = false
      return
    }
    moved = false
  }
  function onPointerCancel() {
    pressing = false
    isDragging.value = false
    pressId = -1
    dragPosBeforePress = null
    moved = false
  }
  function onBeadClick(): boolean {
    if (suppressClick) { suppressClick = false; return false }
    return true
  }

  // 门厅态定位：玉珠光球锚定到屏风计时器旁；居中模式由宿主按页显式开启
  const wrapperStyle = computed<Record<string, string>>(() => {
    if (deps.embedded()) return {}
    const base: Record<string, string> = {
      position: 'fixed',
      left: 'auto',
      top: 'auto',
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
      zIndex: 'var(--z-jade, 20)',
    }
    // 拖动过：自由浮动接管（置于 homeCentered/centered 之上）
    if (dragPos.value) {
      const px = floatPosToPx(dragPos.value, { w: 54, h: 54 }, ZERO_SAFE, viewport.value.w, viewport.value.h)
      base.left = `${px.x}px`
      base.top = `${px.y}px`
      base.right = 'auto'
      base.bottom = 'auto'
      base.transform = 'translate(-50%, -50%)'
      return base
    }
    if (deps.homeCentered?.()) {
      base.left = '50%'
      base.top = '50%'
      base.right = 'auto'
      base.bottom = 'auto'
      base.transform = 'translate(-50%, calc(-50% - var(--column-offset, 220px)))'
      return base
    }
    if (deps.centered?.()) {
      base.left = '50%'
      base.top = '50%'
      base.right = 'auto'
      base.bottom = 'auto'
      base.transform = 'translate(-50%, -50%)'
      return base
    }
    const anchor = deps.hallAnchor?.()
    if (anchor) {
      base.left = `${anchor.x}px`
      base.top = `${anchor.y}px`
      base.right = 'auto'
      base.bottom = 'auto'
      base.transform = 'translate(-50%, -50%)'
      return base
    }
    // 手机端默认回落左下贴底：inline right/bottom 会覆盖 MirrorSelf.vue 的移动端媒体查询，
    // 导致 108×162 立绘停在右下压住设置页按钮。bottom 压到浮岛同高带（≈20px），
    // 使 73px 高的立绘完全落在滚动容器（100dvh - 120px）之下，不再抢分类筛选/按钮的触摸。
    if (viewport.value.w > 0 && viewport.value.w <= 639) {
      base.left = 'calc(6px + env(safe-area-inset-left, 0px))'
      base.bottom = 'calc(20px + env(safe-area-inset-bottom, 0px))'
      return base
    }
    base.right = '32px'
    base.bottom = '80px'
    return base
  })

  return {
    widget, dragPos, hidden, isDragging, wrapperStyle,
    hideBead, restoreBead, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onBeadClick,
  }
}
