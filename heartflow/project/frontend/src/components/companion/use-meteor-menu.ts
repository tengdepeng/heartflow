// 流星径向菜单：展开/跟踪/点击执行，保持原有 RAF 与文档监听时序
import { computed, ref, type Ref } from 'vue'
import { getRoom } from '../../engine/room-graph'
import { ROOM_SCENES, useRoomAtmosphere } from '../../composables/useRoomAtmosphere'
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

  // 流星展开时持续把中心同步到珠体实时位置（覆盖 resize / 拖拽 / 0.3s 定位过渡）
  function trackMeteorCenter() {
    if (!meteorOpen.value) { meteorRAF = null; return }
    const r = deps.orbBtn.value?.getBoundingClientRect()
    if (r) {
      const nx = r.left + r.width / 2
      const ny = r.top + r.height / 2
      const cur = meteorCenter.value
      // 珠体静止时不改写 ref → 不触发重渲染 → 流星空闲浮动动画不受影响
      if (Math.abs(nx - cur.x) > 0.5 || Math.abs(ny - cur.y) > 0.5) {
        meteorCenter.value = { x: nx, y: ny }
      }
    }
    meteorRAF = requestAnimationFrame(trackMeteorCenter)
  }

  const meteorItems = computed<IMeteorItem[]>(() => meteorItemsOf())

  function computeMeteorCenter() {
    const r = deps.orbBtn.value?.getBoundingClientRect()
    if (r) meteorCenter.value = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  function closeMeteors() {
    meteorOpen.value = false
    firedKey.value = null
    if (meteorRAF !== null) { cancelAnimationFrame(meteorRAF); meteorRAF = null }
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
    if (meteorRAF === null) meteorRAF = requestAnimationFrame(trackMeteorCenter)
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
  /** 用 setup 期 router 实例跳房间；房间不存在静默不跳（与原 navigateToRoom 同语义）。 */
  function routeToRoom(roomId: string) {
    const room = getRoom(roomId)
    if (room) void deps.router.push(room.path)
  }

  function runMeteorAction(m: IMeteorItem) {
    switch (m.key) {
      case 'dialogue':
        deps.toggleDialogue()
        break
      case 'status':
        deps.toggleInfoSheet()
        break
      // 用 setup 期捕获的 router 实例（deps.router），而非 navigateToRoom 内部的
      // useRouter()——后者是 inject，在流星 440ms 延时回调里上下文已丢失，
      // 会得到 undefined 并抛 "Cannot read properties of undefined (reading 'push')"。
      case 'focus':
        routeToRoom('home')
        break
      case 'note':
        routeToRoom('study')
        break
      case 'emotion':
        routeToRoom('garden')
        break
      case 'echo':
        deps.router.push('/association-graph')
        break
      case 'room': {
        // 切家内部房间：心流页看不到场景切换，直接跳到家视图并带 ?room= 下一间
        const atmos = useRoomAtmosphere()
        const ids = ROOM_SCENES.map((s) => s.id)
        const cur = atmos.currentSceneId.value
        const idx = ids.indexOf(cur)
        const base = idx < 0 ? 0 : idx
        const next = ids[(base + 1) % ids.length]
        if (next) deps.router.push({ path: '/home-space', query: { room: next } })
        break
      }
      case 'hide':
        deps.hideBead()
        break
    }
    closeMeteors()
  }

  function dispose() {
    if (meteorDocHandler) document.removeEventListener('click', meteorDocHandler, false)
    if (meteorRAF !== null) cancelAnimationFrame(meteorRAF)
  }

  return {
    meteorOpen, orbFlash, firedKey, meteorCenter, meteorItems, meteorStyle: meteorStyleOf,
    toggleMeteors, onMeteorClick, closeMeteors, dispose,
  }
}
