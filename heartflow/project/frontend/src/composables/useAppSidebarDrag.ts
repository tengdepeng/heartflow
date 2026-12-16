import { ref, computed, type Ref } from 'vue'
import { navReorder } from '../modules/nav/navReorderState'

interface IPoint {
  x: number
  y: number
}

interface IDragDeps {
  isCollapsed: () => boolean
  isCompact: () => boolean
  appearance: () => 'expanded' | 'rail' | 'hidden'
  floatEdge: () => string
  floatPos: () => IPoint | null
  setFloatEdge: (edge: string) => void
  setFloatPos: (pos: IPoint | null) => void
  pokeSidebar: () => void
}

/**
 * 悬浮侧栏拖动 + 松手吸附 + 定位样式。从 App.vue 逐字迁移，零行为变化。
 * 依赖通过 getter 注入：isCompact/appearance 在视图中声明于本调用点之后，
 * getter 保持惰性求值，避免 TDZ。
 */
export function useAppSidebarDrag(navBarEl: Ref<HTMLElement | null>, deps: IDragDeps) {
  const sidebarDragging = ref(false)
  const dragPos = ref<IPoint | null>(null)
  let dragStart: { sx: number; sy: number; ox: number; oy: number } | null = null

  const navBarFloatStyle = computed((): Record<string, string> => {
    if (sidebarDragging.value && dragPos.value) {
      return {
        left: `${dragPos.value.x}px`,
        top: `${dragPos.value.y}px`,
        right: 'auto',
        bottom: 'auto',
        transition: 'none',
      }
    }
    // 平板/移动端：侧栏由 CSS 媒体查询实现为覆盖抽屉；内联 transform 必须留空，
    // 否则桌面浮动居中/隐藏位移会覆盖掉抽屉的 translateX(0/-110%)。
    if (deps.isCompact()) {
      const hidden = deps.isCollapsed() || deps.appearance() === 'hidden'
      return {
        opacity: hidden ? '0' : '1',
        pointerEvents: hidden ? 'none' : 'auto',
        transition: 'transform calc(var(--hf-motion-xl) + calc(var(--hf-motion-xs) - 50ms)) ease, opacity calc(var(--hf-motion-xl) + calc(var(--hf-motion-xs) - 50ms)) ease',
      }
    }
    // 常态定位（先算好，隐藏时在其上叠加滑出，不重设 left/top 以免破坏吸附居中）
    let normal: Record<string, string>
    const pos = deps.floatPos()
    if (pos) {
      normal = {
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        right: 'auto',
        bottom: 'auto',
        transform: 'none',
      }
    } else {
      normal = {}
    }
    const edge = deps.floatEdge() || 'left'
    const slideOut: Record<string, string> = {
      left: 'translate(-110%, -50%)',
      right: 'translate(110%, -50%)',
      top: 'translate(-50%, -110%)',
      bottom: 'translate(-50%, 110%)',
      tl: 'translate(-110%, -110%)',
      tr: 'translate(110%, -110%)',
      bl: 'translate(-110%, 110%)',
      br: 'translate(110%, 110%)',
      free: 'translateX(-110%)',
    }
    const showAt: Record<string, string> = {
      left: 'translateY(-50%)',
      right: 'translateY(-50%)',
      top: 'translateX(-50%)',
      bottom: 'translateX(-50%)',
      tl: 'none',
      tr: 'none',
      bl: 'none',
      br: 'none',
      free: 'none',
    }
    if (deps.isCollapsed() || deps.appearance() === 'hidden') {
      return {
        ...normal,
        transform: slideOut[edge] ?? 'translateX(-110%)',
        opacity: '0',
        pointerEvents: 'none',
        transition: 'transform var(--hf-motion-2xl) ease, opacity var(--hf-motion-2xl) ease',
      }
    }
    return {
      ...normal,
      transform: pos ? (normal.transform ?? 'none') : (showAt[edge] ?? 'none'),
      opacity: '1',
      pointerEvents: 'auto',
      transition: 'transform var(--hf-motion-2xl) ease, opacity var(--hf-motion-2xl) ease',
    }
  })

  let pendingDragTimer: number | null = null
  let pendingDragStart: IPoint | null = null

  function onNavBarPointerDown(e: PointerEvent): void {
    if (deps.isCollapsed()) return
    const t = e.target as HTMLElement
    // 可交互元素一律不起拖：除原生 a/button/input/textarea 外，
    // 侧栏里还有非原生可点控件（.nav-tasks 是 div[role=button]、「传统房间配色」是 label>input）。
    // 漏掉它们会让 beginSidebarDrag 的 setPointerCapture + preventDefault 把点击吞成侧栏拖拽。
    if (t.closest('a, button, input, textarea, label, [role="button"], .nav-drawer-close, .brand-text, .nav-group-head')) return
    if (e.pointerType === 'touch') {
      pendingDragStart = { x: e.clientX, y: e.clientY }
      const onEarlyMove = (me: PointerEvent) => {
        if (pendingDragStart && Math.hypot(me.clientX - pendingDragStart.x, me.clientY - pendingDragStart.y) > 10) {
          cleanupPendingDrag()
        }
      }
      const onEarlyUp = () => cleanupPendingDrag()
      pendingDragTimer = window.setTimeout(() => {
        window.removeEventListener('pointermove', onEarlyMove)
        window.removeEventListener('pointerup', onEarlyUp)
        pendingDragTimer = null
        pendingDragStart = null
        beginSidebarDrag(e)
      }, 350)
      window.addEventListener('pointermove', onEarlyMove)
      window.addEventListener('pointerup', onEarlyUp, { once: true })
      return
    }
    beginSidebarDrag(e)
  }

  function sidebarEdgeActive(edge: string): boolean {
    return deps.floatEdge() === edge
  }

  function setSidebarEdge(edge: string): void {
    deps.setFloatEdge(edge)
    deps.setFloatPos(null)
  }

  function setSidebarFree(): void {
    const el = navBarEl.value
    if (el) {
      const r = el.getBoundingClientRect()
      deps.setFloatPos({ x: Math.round(r.left), y: Math.round(r.top) })
    }
    deps.setFloatEdge('free')
  }

  function resetSidebarPos(): void {
    deps.setFloatEdge('left')
    deps.setFloatPos(null)
  }

  function cleanupPendingDrag(): void {
    if (pendingDragTimer !== null) {
      clearTimeout(pendingDragTimer)
      pendingDragTimer = null
    }
    pendingDragStart = null
  }

  function beginSidebarDrag(e: PointerEvent): void {
    deps.pokeSidebar()
    const el = navBarEl.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    dragStart = { sx: e.clientX, sy: e.clientY, ox: rect.left, oy: rect.top }
    dragPos.value = { x: rect.left, y: rect.top }
    sidebarDragging.value = true
    try { el.setPointerCapture(e.pointerId) } catch { /* noop */ }
    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragEnd)
    e.preventDefault()
  }

  function onDragMove(e: PointerEvent): void {
    if (navReorder.active) {
      cancelSidebarDrag()
      return
    }
    if (!dragStart || !navBarEl.value) return
    const rect = navBarEl.value.getBoundingClientRect()
    let nx = dragStart.ox + (e.clientX - dragStart.sx)
    let ny = dragStart.oy + (e.clientY - dragStart.sy)
    const keep = 48
    nx = Math.max(-(rect.width - keep), Math.min(nx, window.innerWidth - keep))
    ny = Math.max(-(rect.height - keep), Math.min(ny, window.innerHeight - keep))
    dragPos.value = { x: nx, y: ny }
  }

  function cancelSidebarDrag(): void {
    window.removeEventListener('pointermove', onDragMove)
    window.removeEventListener('pointerup', onDragEnd)
    sidebarDragging.value = false
    dragStart = null
    dragPos.value = null
  }

  function onDragEnd(): void {
    window.removeEventListener('pointermove', onDragMove)
    window.removeEventListener('pointerup', onDragEnd)
    const el = navBarEl.value
    const pos = dragPos.value
    sidebarDragging.value = false
    dragStart = null
    dragPos.value = null
    if (!el || !pos) return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = pos.x
    const top = pos.y
    const right = left + rect.width
    const bottom = top + rect.height
    const distLeft = left
    const distRight = vw - right
    const distTop = top
    const distBottom = vh - bottom
    if (deps.isCompact()) {
      deps.setFloatEdge(distLeft <= distRight ? 'left' : 'right')
      deps.setFloatPos(null)
      return
    }
    const SNAP = 24
    const vTooShort = rect.height >= vh - SNAP * 2
    const hTooShort = rect.width >= vw - SNAP * 2
    const snapL = !hTooShort && distLeft <= SNAP
    const snapR = !hTooShort && distRight <= SNAP
    const snapT = !vTooShort && distTop <= SNAP
    const snapB = !vTooShort && distBottom <= SNAP
    const hEdge = snapL ? 'left' : snapR ? 'right' : ''
    const vEdge = snapT ? 'top' : snapB ? 'bottom' : ''
    const edge =
      hEdge && vEdge ? `${vEdge.charAt(0)}${hEdge.charAt(0)}` :
      hEdge ? hEdge :
      vEdge ? vEdge :
      'free'
    deps.setFloatEdge(edge)
    if (hEdge && vEdge) {
      deps.setFloatPos(null)
    } else if (hEdge) {
      const x = hEdge === 'left' ? 0 : vw - rect.width
      deps.setFloatPos({ x: Math.round(x), y: Math.round(top) })
    } else if (vEdge) {
      const y = vEdge === 'top' ? 0 : vh - rect.height
      deps.setFloatPos({ x: Math.round(left), y: Math.round(y) })
    } else {
      deps.setFloatPos({ x: Math.round(left), y: Math.round(top) })
    }
  }

  return {
    sidebarDragging,
    navBarFloatStyle,
    onNavBarPointerDown,
    sidebarEdgeActive,
    setSidebarEdge,
    setSidebarFree,
    resetSidebarPos,
  }
}
