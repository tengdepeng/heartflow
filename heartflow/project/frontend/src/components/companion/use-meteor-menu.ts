// 流星径向菜单：展开/跟踪/点击执行，保持原有 RAF 与文档监听时序
import { computed, ref, type Ref } from 'vue'
import { useRoomAtmosphere } from '../../composables/useRoomAtmosphere'
import { commandToRoute, type CompanionCommandKey } from '../../modules/companion/cross-window'
import { meteorItemsOf, meteorStyleOf, type IMeteorItem } from './companion-meteor-geometry'

export interface IMeteorMenuDeps {
  orbBtn: Ref<HTMLElement | null>
  showInfoSheet: Ref<boolean>
  showDialogue: Ref<boolean>
  toggleDialogue: () => void
  toggleInfoSheet: () => void
  hideBead: () => void
  router: { push: (to: string | { path: string; query: Record<string, string> }) => unknown }
}

export function useMeteorMenu(deps: IMeteorMenuDeps) {
  const meteorOpen = ref(false)
  const orbFlash = ref(false)
  const firedKey = ref<string | null>(null)
  const meteorCenter = ref({ x: 0, y: 0 })
  let meteorDocHandler: ((e: MouseEvent) => void) | null = null
  let meteorRAF: number | null = null
  let trackTimer: ReturnType<typeof setTimeout> | null = null
  let resizeHandler: (() => void) | null = null

  // 渲染功耗优化：展开后仅在定位过渡窗口（CSS 0.3s + 余量）内逐帧跟随珠体，
  // 之后停 RAF，改由 resize 事件兜底。旧实现无限 requestAnimationFrame 每帧调用
  // getBoundingClientRect()（强制同步布局），即使珠体静止也永不停止 = 常驻功耗。
  // 拖拽期间流星菜单已由 onDragEnd 关闭，无需跟踪；窗口尺寸变化才需重算中心。
  const TRACK_WINDOW_MS = 380
  function readCenter() {
    const r = deps.orbBtn.value?.getBoundingClientRect()
    if (!r) return
    const nx = r.left + r.width / 2
    const ny = r.top + r.height / 2
    const cur = meteorCenter.value
    // 珠体静止时不改写 ref → 不触发重渲染 → 流星空闲浮动动画不受影响
    if (Math.abs(nx - cur.x) > 0.5 || Math.abs(ny - cur.y) > 0.5) {
      meteorCenter.value = { x: nx, y: ny }
    }
  }
  function trackMeteorCenter() {
    if (!meteorOpen.value) { meteorRAF = null; return }
    readCenter()
    meteorRAF = requestAnimationFrame(trackMeteorCenter)
  }
  function stopTracking() {
    if (meteorRAF !== null) { cancelAnimationFrame(meteorRAF); meteorRAF = null }
    if (trackTimer !== null) { clearTimeout(trackTimer); trackTimer = null }
    if (resizeHandler) { window.removeEventListener('resize', resizeHandler); resizeHandler = null }
  }

  const meteorItems = computed<IMeteorItem[]>(() => meteorItemsOf())

  function computeMeteorCenter() {
    const r = deps.orbBtn.value?.getBoundingClientRect()
    if (r) meteorCenter.value = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  function closeMeteors() {
    meteorOpen.value = false
    firedKey.value = null
    stopTracking()
    if (meteorDocHandler) {
      document.removeEventListener('click', meteorDocHandler, false)
      meteorDocHandler = null
    }
  }
  function toggleMeteors() {
    if (meteorOpen.value) closeMeteors()
    else burstMeteors()
  }
  function burstMeteors() {
    if (meteorOpen.value) return
    computeMeteorCenter()
    deps.showInfoSheet.value = false
    deps.showDialogue.value = false
    meteorOpen.value = true
    // 有限窗口跟踪：覆盖 0.3s 定位过渡后停 RAF；resize 时再算一次中心。
    if (meteorRAF === null) meteorRAF = requestAnimationFrame(trackMeteorCenter)
    trackTimer = setTimeout(() => {
      if (meteorRAF !== null) { cancelAnimationFrame(meteorRAF); meteorRAF = null }
    }, TRACK_WINDOW_MS)
    resizeHandler = () => { if (meteorOpen.value) readCenter() }
    window.addEventListener('resize', resizeHandler, { passive: true })
    setTimeout(() => {
      meteorDocHandler = (e: MouseEvent) => {
        const t = e.target as HTMLElement | null
        if (!t || !t.closest) return
        if (t.closest('.mirror-self-wrapper')) return
        if (t.closest('.ms-meteor-layer')) return
        closeMeteors()
      }
      // 冒泡阶段注册：保证在 onBeadClick 之后执行，避免捕获阶段「先关又被 toggle 重开」的竞态
      document.addEventListener('click', meteorDocHandler, false)
    }, 0)
  }
  function onMeteorClick(m: IMeteorItem) {
    if (firedKey.value) return
    firedKey.value = m.key
    orbFlash.value = true
    setTimeout(() => { orbFlash.value = false }, 600)
    // 状态/对话是就地面板，无需等流星飞行动画，立即执行以消除"点击后卡顿"
    const instant = m.key === 'status' || m.key === 'dialogue'
    setTimeout(() => runMeteorAction(m), instant ? 0 : 440)
  }
  /** 跳转类统一走 commandToRoute 单一真源：应用内球就地执行与跨窗主窗执行同一份映射。
   *  用 setup 期捕获的 deps.router（非 inject 的 useRouter），避免 440ms 延时回调里 inject 丢失。 */
  function runMeteorAction(m: IMeteorItem) {
    // dialogue/status/hide 是宿主就地动作，无路由目标
    if (m.key === 'dialogue') { deps.toggleDialogue(); closeMeteors(); return }
    if (m.key === 'status') { deps.toggleInfoSheet(); closeMeteors(); return }
    if (m.key === 'hide') { deps.hideBead(); closeMeteors(); return }

    // room 缺省切下一间：读模块级 currentSceneId（纯 ref，无 inject），交给真源算目标
    const currentRoomId = m.key === 'room' ? useRoomAtmosphere().currentSceneId.value : undefined
    const target = commandToRoute(m.key as CompanionCommandKey, undefined, currentRoomId)
    if (target) void deps.router.push(target.query ? { path: target.path, query: target.query } : target.path)
    closeMeteors()
  }

  function dispose() {
    if (meteorDocHandler) document.removeEventListener('click', meteorDocHandler, false)
    stopTracking()
  }

  return {
    meteorOpen, orbFlash, firedKey, meteorCenter, meteorItems, meteorStyle: meteorStyleOf,
    toggleMeteors, onMeteorClick, closeMeteors, dispose,
  }
}
