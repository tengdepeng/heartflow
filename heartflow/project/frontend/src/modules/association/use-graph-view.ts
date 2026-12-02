import { computed, ref, type Ref } from 'vue'

export interface ViewBoxState { x: number; y: number; w: number; h: number }

export interface TGraphViewDeps {
  BASE_W: number
  BASE_H: number
  dragPos: Record<string, { x: number; y: number }>
  nodePos: (key: string) => { x: number; y: number }
  selectedKey: Ref<string>
}

/** 关联图视图：缩放 / 平移 / 节点拖拽重定位（零依赖，仅内存） */
export function useGraphView(deps: TGraphViewDeps) {
  const { BASE_W, BASE_H, dragPos, nodePos, selectedKey } = deps
  const view = ref<ViewBoxState>({ x: 0, y: 0, w: BASE_W, h: BASE_H })
  const zoomLevel = computed(() => BASE_W / view.value.w)
  const viewBox = computed(() => `${view.value.x} ${view.value.y} ${view.value.w} ${view.value.h}`)
  const canvasWrap = ref<HTMLElement | null>(null)

  function clampView() {
    const v = view.value
    v.w = Math.max(120, Math.min(BASE_W, v.w))
    v.h = v.w * (BASE_H / BASE_W)
    v.x = Math.max(-BASE_W * 0.5, Math.min(BASE_W * 0.5, v.x))
    v.y = Math.max(-BASE_H * 0.5, Math.min(BASE_H * 0.5, v.y))
  }
  function resetView() { view.value = { x: 0, y: 0, w: BASE_W, h: BASE_H } }
  function onWheel(e: WheelEvent) {
    const factor = e.deltaY > 0 ? 1.1 : 0.9
    const v = view.value
    const cx = v.x + v.w / 2
    const cy = v.y + v.h / 2
    const nw = Math.max(120, Math.min(BASE_W, v.w * factor))
    v.w = nw
    v.h = nw * (BASE_H / BASE_W)
    v.x = cx - v.w / 2
    v.y = cy - v.h / 2
    clampView()
  }
  let dragging = false
  let dragStart = { x: 0, y: 0, vx: 0, vy: 0 }
  let nodeDrag: { key: string; sx: number; sy: number; ox: number; oy: number } | null = null
  let nodeMoved = false
  function onPointerDown(e: PointerEvent) {
    dragging = true
    dragStart = { x: e.clientX, y: e.clientY, vx: view.value.x, vy: view.value.y }
  }
  function onNodePointerDown(e: PointerEvent, key: string) {
    e.stopPropagation()
    const p = nodePos(key)
    nodeDrag = { key, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y }
    nodeMoved = false
  }
  function onNodeClick(key: string) {
    if (nodeMoved) { nodeMoved = false; return }
    selectedKey.value = selectedKey.value === key ? '' : key
  }
  function onPointerMove(e: PointerEvent) {
    if (nodeDrag) {
      const el = canvasWrap.value
      if (!el) return
      const scale = view.value.w / el.clientWidth
      const dx = (e.clientX - nodeDrag.sx) * scale
      const dy = (e.clientY - nodeDrag.sy) * scale
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) nodeMoved = true
      dragPos[nodeDrag.key] = { x: nodeDrag.ox + dx, y: nodeDrag.oy + dy }
      return
    }
    if (!dragging) return
    const el = canvasWrap.value
    if (!el) return
    const scale = view.value.w / el.clientWidth
    const dx = (e.clientX - dragStart.x) * scale
    const dy = (e.clientY - dragStart.y) * scale
    view.value.x = dragStart.vx - dx
    view.value.y = dragStart.vy - dy
    clampView()
  }
  function onPointerUp() { nodeDrag = null; dragging = false }
  function onCanvasClick() { if (dragging || nodeDrag) return; selectedKey.value = '' }

  return {
    view, zoomLevel, viewBox, canvasWrap,
    clampView, resetView, onWheel, onPointerDown, onNodePointerDown,
    onNodeClick, onPointerMove, onPointerUp, onCanvasClick,
  }
}
