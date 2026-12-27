<template>
  <!-- 液态玻璃浮岛：左功能簇（左下）+ 右返回/添加簇（右下），两枚独立浮岛，不再是一条长 shelf -->
  <div class="floating-nav">
    <!-- 拖拽容器：docked 时透传、不定位；floating 时固定到自由坐标、两岛并排居中 -->
    <div
      ref="dragEl"
      class="floating-nav__drag"
      :class="{ 'is-floating': navFloating, 'bar-idle': barIdle, 'edge-split': edgesMode && !navFloating }"
      :style="dragStyle"
    >
    <!-- ============ 左浮岛 · 功能类（左下角） ============ -->
    <div class="bar-cluster bar-cluster--left" :class="{ 'no-breath': !barBreathEnabled, 'bar--focus': isFocus }" :style="barStyle">
      <span class="bar-sheen-mask" aria-hidden="true"><span class="bar-sheen"></span></span>
      <!-- 拖拽手柄：拖动=自由摆放；单击=切换 docked/floating -->
      <button class="bar-grip" @pointerdown.stop.prevent="startDrag" title="拖动以自由摆放（单击切换贴边/悬浮）" aria-label="拖动导航栏"><UiIcon name="grip" size="15px" /></button>

      <!-- 汉堡：开/合侧栏（侧栏含全部房间树） -->
      <button class="bar-btn bar-menu" @click="$emit('toggle-sidebar')" title="空间导航" aria-label="空间导航">
        <span class="bar-menu-line"></span>
        <span class="bar-menu-line"></span>
        <span class="bar-menu-line"></span>
      </button>

      <!-- 当前房间：图标 + 名，点击回引力场 -->
      <button class="bar-room" @click="nav.goHome()" :title="`${currentRoom?.name ?? '心流工坊'} · 返回引力场`">
        <!-- 图片型自定义图标由宿主渲染 <img>：RoomGlyph 按设计忽略图片型 custom，退到内置字形。
             与侧栏/星盘同一判据（utils/icon.ts isImageIcon），保证三处显示一致。 -->
        <img
          v-if="isImageIcon(currentCustomIcon)"
          class="bar-room-icon bar-room-icon-img"
          :src="currentCustomIcon ?? ''"
          :alt="currentRoom?.name ?? ''"
          aria-hidden="true"
        />
        <RoomGlyph
          v-else
          class="bar-room-icon"
          :room-id="currentRoom?.id"
          :custom="currentCustomIcon"
          :fallback="currentRoom?.icon ?? '✦'"
          :size="'1.05em'"
        />
        <span class="bar-room-name">{{ currentRoom?.name ?? '心流工坊' }}</span>
      </button>

      <!-- 3D 院落入口（仅心流页）：不再藏在星盘/命令面板里，首页左浮岛一键展开整座院子 -->
      <button
        v-if="isFocus"
        type="button"
        class="bar-btn bar-3d"
        :class="{ 'is-on': hall3DActive }"
        :title="hall3DActive ? '收起 3D 院落' : '展开 3D 院落 · 建筑即房间入口'"
        :aria-label="hall3DActive ? '收起 3D 院落' : '展开 3D 院落'"
        :aria-pressed="hall3DActive"
        data-testid="bar-3d"
        @click="toggleHall3D"
      >
        <span class="bar-3d-text" aria-hidden="true">3D</span>
      </button>

      <!-- 主链路前后切换（仅非心流页出现；心流页左岛仅 ≡ + 房间 + 3D 院落） -->
      <div v-if="!isFocus" class="bar-nav-cluster">
        <button
          class="bar-btn"
          :disabled="!nav.previousOnMainPath.value"
          @click="nav.goPreviousOnMainPath()"
          :title="nav.previousOnMainPath.value ? '← ' + nav.previousOnMainPath.value.name : '已在最前'"
        >‹</button>
        <button
          class="bar-btn"
          :disabled="!nav.nextOnMainPath.value"
          @click="nav.goNextOnMainPath()"
          :title="nav.nextOnMainPath.value ? nav.nextOnMainPath.value.name + ' →' : '已在最后'"
        >›</button>
      </div>

      <!-- 星盘入口（仅非心流页；心流页左岛保持极简 3 键） -->
      <button
        v-if="!isFocus"
        class="bar-btn bar-astro"
        @click="astrolabe.open('bar')"
        title="打开星盘（命令面板搜「星盘」）"
        aria-label="打开星盘"
      >
        <img class="bar-astro-icon" src="/icons/ink-astrolabe.png" alt="" aria-hidden="true" />
      </button>

      <!-- 边缘面板：相邻房间 / 快捷操作 / 风格（常驻左浮岛，与侧栏、星盘同源；App 已 provide edgePanelVisible） -->
      <button
        v-if="!isFocus"
        class="bar-btn bar-edge"
        :class="{ 'is-on': edgePanelVisible }"
        @click="toggleEdgePanel"
        :title="edgePanelVisible ? '关闭侧边入口' : '打开侧边入口（相邻房间 / 快捷操作 / 风格）'"
        :aria-label="edgePanelVisible ? '关闭侧边入口' : '打开侧边入口'"
        :aria-pressed="edgePanelVisible"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="14" y1="4" x2="14" y2="20" />
        </svg>
      </button>

      <!-- 画布控制：仅在「首页」或「已有结晶」的语境下出现，避免常驻按键过多 -->
      <div v-if="showCanvasControls" class="bar-canvas-controls">
        <button
          class="bar-btn bar-opacity"
          :title="`画布透明度 ${canvasAlphaValue}%`"
          @click="cycleCanvasAlpha"
        >
          <span class="bar-glyph">{{ opacityGlyph }}</span>
        </button>
        <button
          class="bar-btn bar-layout"
          :class="{ 'is-pending': canvasCrystalsCount <= 1 }"
          :title="canvasLayoutMode === 'gravity' ? '切为网格布局' : '切为引力布局'"
          @click="toggleCanvasLayout"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <template v-if="canvasLayoutMode === 'gravity'">
              <circle cx="12" cy="12" r="5" />
              <circle cx="12" cy="12" r="10" opacity="0.3" />
              <line x1="12" y1="2" x2="12" y2="7" />
              <line x1="12" y1="17" x2="12" y2="22" />
              <line x1="2" y1="12" x2="7" y2="12" />
              <line x1="17" y1="12" x2="22" y2="12" />
            </template>
            <template v-else>
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </template>
          </svg>
        </button>
      </div>
    </div>

    <!-- ============ 右浮岛 · 返回添加类（右下角） ============ -->
    <div class="bar-cluster bar-cluster--right" :class="{ 'no-breath': !barBreathEnabled, 'bar--focus': isFocus }" :style="barStyle">

      <!-- 世界壳三态循环键（仅非心流页；首页由左岛 3D 键承担）：3D 正厅 → 2D 宅院 → 屏风（写 surfaceState 单一真源） -->
      <button
        v-if="!isFocus"
        class="bar-btn bar-mode"
        :class="{ 'is-3d': is3dHighlight }"
        @click="toggleSurfaceFromShell"
        :title="currentMeta.tip"
        :aria-label="currentMeta.aria"
      >
        <!-- 非 screen 态（3D 院落 / 2D 地图）：显示闭眼=退出壳层；screen 态：显示立方体=进入 3D 院落。
             旧版三态循环在 screen 态也画闭眼但点击却进 3D，语义相反，是“退不出 3D”的直接诱因。 -->
        <svg v-if="surfaceState !== 'screen'" class="bar-mode-icon bar-mode-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M2 12 C 5 7.5 19 7.5 22 12 C 19 16.5 5 16.5 2 12 Z" opacity="0.45" />
          <path d="M4 4 L20 20" />
        </svg>
        <svg v-else class="bar-mode-icon bar-mode-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M12 3.2 L20 7.6 V16.4 L12 20.8 L4 16.4 V7.6 Z" />
          <path d="M4 7.6 L12 12 L20 7.6" />
          <path d="M12 12 V20.8" />
        </svg>
      </button>

      <!-- 返回 -->
      <button class="bar-btn bar-back" @click="nav.goBack()" title="返回上一间" aria-label="返回">
        <span class="bar-back-icon" aria-hidden="true"><UiIcon name="back" /></span>
      </button>

      <!-- 添加：仅非心流页出现（心流页右岛仅留返回，遵循不打断沉浸） -->
      <div v-if="!isFocus" class="bar-add-wrap">
        <button class="bar-btn bar-add" :class="{ 'is-on': showAdd }" @click="showAdd = !showAdd" title="快速新建" aria-label="快速新建">
          <span class="bar-add-icon" aria-hidden="true"><UiIcon name="plus" /></span>
        </button>

        <!-- 添加弹层：真实可建项 -->
        <Transition name="add-pop">
          <div v-if="showAdd" class="bar-add-pop" @click.stop>
            <button class="add-item" data-test="quick-writing-intent" @click="openWritingChooser">
              <span class="add-item-ic" aria-hidden="true"><UiIcon name="edit" /></span>
              <span class="add-item-label">写点什么</span>
            </button>
            <button class="add-item" @click="quickNote">
              <span class="add-item-ic" aria-hidden="true"><UiIcon name="note" /></span>
              <span class="add-item-label">便签</span>
            </button>
            <button class="add-item" @click="go('/anchor')">
              <span class="add-item-ic" aria-hidden="true"><UiIcon name="anchor" /></span>
              <span class="add-item-label">锚点</span>
            </button>
            <button class="add-item" @click="go('/garden')">
              <span class="add-item-ic" aria-hidden="true"><UiIcon name="crystal" /></span>
              <span class="add-item-label">结晶</span>
            </button>
            <button class="add-item" @click="go('/room-manager')">
              <span class="add-item-ic" aria-hidden="true"><UiIcon name="room" /></span>
              <span class="add-item-label">房间</span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
    </div>

    <!-- 四路自选分流器：点「写点什么」才出现，四条路同权，不替用户选 -->
    <WritingIntentChooser
      :open="showWritingChooser"
      @close="showWritingChooser = false"
      @choose="onWritingIntentChosen"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject, onMounted, onUnmounted, type Ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import RoomGlyph from './RoomGlyph.vue'
import UiIcon from './ui/UiIcon.vue'
import { isImageIcon } from '../utils/icon'
import { useRoomNavigation } from '../composables/useRoomNavigation'
import { useRoomManager } from '../modules/room-manager'
import { useCanvasRoom } from '../modules/canvas'
import { useAppearance } from '../modules/customization/useAppearance'
import { clampNavFloat } from '../modules/customization/floatReanchor'
import WritingIntentChooser from './WritingIntentChooser.vue'
import { intentPath, type WritingIntentId } from '../modules/writing-intent'
import { useConfigStore } from '../stores/config'
import { rememberFourDSpaceMode, rememberLegacySpaceMode } from '../modules/canvas/space-mode'
import type { SurfaceState } from '../types'

defineEmits<{ (e: 'toggle-sidebar'): void }>()

const router = useRouter()
const route = useRoute()
const nav = useRoomNavigation()
// 房间管理器（模块级单例）——读取用户为房间设定的自定义图标
const rm = useRoomManager()
const { state: canvasState, canvasCrystals, toggleLayout: toggleCanvasLayout } = useCanvasRoom()
const { canvasAlpha, setCanvasAlpha, edgeBarAlpha, barBreathEnabled, barBreathSpeed, navFloatPos, setNavFloatPos } = useAppearance()
const configStore = useConfigStore()
const hall3DActive = computed(() => configStore.config.worldShell.surfaceState === 'hall-3d')
function toggleHall3D() {
  if (hall3DActive.value) {
    // 退出 3D 院落：持久化 legacy，后续点房间/返回都不再自动回 4D。
    rememberLegacySpaceMode()
    configStore.setSurfaceState('screen')
  } else {
    rememberFourDSpaceMode()
    configStore.setSurfaceState('hall-3d')
  }
}

// ---- 悬浮液态栏 · docked/floating 自由定位（拖拽手柄） ----
// navFloatPos 为 null = 贴底 docked；{x,y} = 自由悬浮中心（px）。状态持久化。
const navFloating = computed(() => navFloatPos.value !== null)
// docked 态的两种排布：默认两岛整体居中；单击手柄切到「贴左右两边」（滕 2026-12-16 反馈）。
// 与 floating 互斥（CSS 仅在 !is-floating 时消费），无需持久化——重载回默认居中契约。
const edgesMode = ref(false)

const dragStyle = computed<Record<string, string>>(() => {
  if (!navFloating.value || !navFloatPos.value) return {} as Record<string, string>
  return { left: `${navFloatPos.value.x}px`, top: `${navFloatPos.value.y}px` }
})

let dragMoved = false
let dragStartX = 0
let dragStartY = 0
let dragOriginX = 0
let dragOriginY = 0

function startDrag(e: PointerEvent) {
  dragMoved = false
  dragStartX = e.clientX
  dragStartY = e.clientY
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (navFloating.value && navFloatPos.value) {
    dragOriginX = navFloatPos.value.x
    dragOriginY = navFloatPos.value.y
  } else {
    dragOriginX = vw / 2
    dragOriginY = vh - 64
  }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
}
function onDragMove(e: PointerEvent) {
  const dx = e.clientX - dragStartX
  const dy = e.clientY - dragStartY
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true
  if (!dragMoved) return
  setNavFloatPos({ x: Math.round(dragOriginX + dx), y: Math.round(dragOriginY + dy) })
}
function onDragEnd() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  if (!dragMoved) {
    // 单击手柄：在「docked 居中」与「docked 贴两边」之间切换（滕 2026-12-16 图1 反馈：
    // 点左侧第一个按钮期望两岛从中间分开到左右两边）。拖拽仍照旧进入自由 floating 定位。
    // floating 态单击则先回 docked（保留原「单击退出自由摆放」语义）。
    if (navFloating.value) {
      setNavFloatPos(null)
    } else {
      edgesMode.value = !edgesMode.value
    }
    return
  }
  const vh = window.innerHeight
  // 边缘吸附：松手靠近底部 → 回 docked 贴底
  if ((navFloatPos.value?.y ?? 0) > vh * 0.72) setNavFloatPos(null)
}

// ① 窗口缩放重锚：液态底栏自由悬浮时钳进视口，避免缩小窗口后停在原位 / 跑出屏幕。
const dragEl = ref<HTMLElement | null>(null)
let navReanchorRaf = 0
function reanchorNav() {
  if (!navFloating.value || !navFloatPos.value || !dragEl.value) return
  const rect = dragEl.value.getBoundingClientRect()
  const next = clampNavFloat(
    navFloatPos.value,
    { width: rect.width, height: rect.height },
    window.innerWidth,
    window.innerHeight,
  )
  if (next.x !== navFloatPos.value.x || next.y !== navFloatPos.value.y) setNavFloatPos(next)
}
function onNavResize() {
  if (navReanchorRaf) cancelAnimationFrame(navReanchorRaf)
  navReanchorRaf = requestAnimationFrame(reanchorNav)
}

// ---- 自动收缩：空闲 N 秒后收成小条，任意活动即展开 ----
const BAR_IDLE_MS = 4500
const barIdle = ref(false)
let barIdleTimer: ReturnType<typeof setTimeout> | null = null
function pokeBar() {
  if (barIdle.value) barIdle.value = false
  if (barIdleTimer) clearTimeout(barIdleTimer)
  barIdleTimer = setTimeout(() => { barIdle.value = true }, BAR_IDLE_MS)
}
const barActivityEvs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']
onMounted(() => {
  barActivityEvs.forEach((ev) => window.addEventListener(ev, pokeBar, { passive: true }))
  pokeBar()
  window.addEventListener('resize', onNavResize)
  onNavResize() // 初始按当前视口重锚一次（上次会话可能在不同尺寸下存过 pos）
})
onUnmounted(() => {
  barActivityEvs.forEach((ev) => window.removeEventListener(ev, pokeBar))
  if (barIdleTimer) clearTimeout(barIdleTimer)
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('resize', onNavResize)
  if (navReanchorRaf) cancelAnimationFrame(navReanchorRaf)
})

// ---- 世界壳出口键（仅非心流页；与 SwitchPanel 共用单一真源） ----
// 只做「进入 3D 院落 ↔ 退出回屏风」两态：
// - screen（屏风）：立方体图标 = 进入 3D 院落；
// - hall-3d / map-2d：闭眼图标 = 退出 3D/地图，回到屏风并进入 legacy 模式。
// 不再做三态循环：原循环在 screen 态画闭眼却点击进 3D，造成“一退出再点又回 3D”。
const surfaceState = computed<SurfaceState>(() => {
  const raw = configStore.config.worldShell.surfaceState
  return raw === 'hall-3d' || raw === 'map-2d' ? raw : 'screen'
})

const currentMeta = computed(() => {
  if (surfaceState.value === 'hall-3d') {
    return { label: '退出', tip: '退出 3D 院落 · 回到屏风', aria: '退出 3D 院落，回到屏风' }
  }
  if (surfaceState.value === 'map-2d') {
    return { label: '退出', tip: '退出地图 · 回到屏风', aria: '退出地图，回到屏风' }
  }
  return { label: '3D', tip: '进入 3D 院落', aria: '进入 3D 院落' }
})

// 非 screen 态描金，表示当前处于 3D/地图壳层（此键此时是退出键）
const is3dHighlight = computed(() => surfaceState.value !== 'screen')

// 单一动作：screen → 进入 3D 院落（four-d）；3D/地图 → 退出到屏风（legacy）
function toggleSurfaceFromShell() {
  if (surfaceState.value === 'screen') {
    rememberFourDSpaceMode()
    configStore.setSurfaceState('hall-3d')
  } else {
    rememberLegacySpaceMode()
    configStore.setSurfaceState('screen')
  }
}

// 星盘（App 已 provide）
const astrolabe = inject<{ open: (src?: string) => void }>('astrolabe', { open: () => {} })

const currentRoom = computed(() => nav.currentRoom.value)
// 超级自定义 · 图标可定制：当前房间若被用户改过图标，浮岛按钮同步显示该图标
const currentCustomIcon = computed(
  () => rm.getRoomConfig(nav.currentRoomId.value)?.customIcon ?? null,
)

// 上下文判定：心流页（'/' 月下抚琴极简沉浸）= true → 仅保留极简三键
const isFocus = computed(() => route.path === '/')
// 画布控制仅在「首页（引力场，控制最直接相关）」或「已有结晶（布局切换有意义）」时出现，
// 其余页面让出常驻位，把左岛按键压到 4 个（≡ / 房间 / 前后 / 星盘），减少视觉负担。
const showCanvasControls = computed(() => isFocus.value || canvasCrystalsCount.value > 1)

// ---- 液态玻璃通透度 / 呼吸节奏：由设置（超级自定义）实时驱动 ----
// --bar-a：背景不透明度倍率（0–1，100 对应现状磨砂）；--bar-blur：模糊 px（8–20）；
// --bar-breath-dur：呼吸周期（基准 7s / 节奏倍率）。
const barStyle = computed<Record<string, string | number>>(() => {
  const g = Math.min(100, Math.max(0, edgeBarAlpha.value))
  const a = g / 100
  const blur = 8 + (g / 100) * 12
  const speed = Math.min(2, Math.max(0.5, barBreathSpeed.value))
  const dur = 7 / speed
  return {
    '--bar-a': a,
    '--bar-blur': `${blur}px`,
    '--bar-breath-dur': `${dur}s`,
  }
})

// ---- 画布控制（合并自 App 原右上簇） ----
const canvasLayoutMode = computed(() => canvasState.value.layoutMode)
const canvasCrystalsCount = computed(() => canvasCrystals.value.length)
const canvasAlphaValue = computed(() => canvasAlpha.value)
const ALPHA_PRESETS = [100, 60, 35]
const opacityGlyph = computed(() => {
  const a = canvasAlpha.value
  if (a >= 90) return '◉'
  if (a >= 50) return '◐'
  return '◌'
})
function cycleCanvasAlpha() {
  const idx = ALPHA_PRESETS.indexOf(canvasAlpha.value)
  const next = ALPHA_PRESETS[(idx + 1) % ALPHA_PRESETS.length]
  setCanvasAlpha(next)
}

// ---- 添加弹层 ----
const showAdd = ref(false)
const noteBoardVisible = inject<Ref<boolean>>('noteBoardVisible', ref(false))
// 边缘面板（App 已 provide）：相邻房间 / 快捷操作 / 风格 入口。
// 此前 panelVisible 仅在 App 内被 :visible 绑定 + provide，全仓无可达开关注册（死触发）；
// 这里消费注入的 ref，给浮岛一个常驻可见的开关，让面板真正可打开。
const edgePanelVisible = inject<Ref<boolean>>('edgePanelVisible', ref(false))
function toggleEdgePanel() {
  edgePanelVisible.value = !edgePanelVisible.value
}
function quickNote() {
  noteBoardVisible.value = !noteBoardVisible.value
  showAdd.value = false
}
function go(path: string) {
  router.push(path)
  showAdd.value = false
}

// ---- 四路自选：只有用户点了自己的那条路才导航，B 留在分流器内写给自己 ----
const showWritingChooser = ref(false)
function openWritingChooser() {
  showAdd.value = false
  showWritingChooser.value = true
}
function onWritingIntentChosen(id: WritingIntentId) {
  showWritingChooser.value = false
  const path = intentPath(id)
  if (path) router.push(path)
}

// 点击外部关闭弹层
function onDocClick() {
  if (showAdd.value) showAdd.value = false
}
onMounted(() => document.addEventListener('click', onDocClick, true))
onUnmounted(() => document.removeEventListener('click', onDocClick, true))
</script>

<style scoped>
/* ============================================================
   悬浮液态玻璃 · 双浮岛（左下功能 / 右下返回添加）
   通透度与呼吸节奏由 --bar-a / --bar-blur / --bar-breath-dur 驱动（设置可调）
   ============================================================ */
.floating-nav {
  position: fixed;
  inset: 0;
  z-index: var(--z-floating, 90);
  pointer-events: none; /* 仅浮岛本身承接交互 */
  /* 触屏最小命中区令牌（iOS HIG / Android 规范） */
  --tap-target: 44px;
}

/* 拖拽容器：docked 时透传、不定位；floating 时固定到自由坐标、两岛并排居中 */
.floating-nav__drag {
  position: static;
  pointer-events: none;
}
.floating-nav__drag.is-floating {
  position: fixed;
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-sm);
  transform: translate(-50%, -50%);
  z-index: var(--z-floating, 90);
}
.floating-nav__drag.is-floating .bar-cluster {
  position: relative;
  bottom: auto;
  left: auto;
  right: auto;
}

/* 拖拽手柄：与 .bar-btn 同源半透玻璃底（否则会继承全局 button 的浅色实心底，
   在手机端左侧岛里显出一块刺眼的白块；点击默认 active 高亮更白 → 突兀） */
.bar-grip {
  pointer-events: auto;
  align-self: center;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  margin: 0 var(--hf-s-xxs);
  color: rgba(var(--hf-ink-white-rgb), 0.45);
  cursor: grab;
  font-size: var(--hf-f-sm);
  letter-spacing: -2px;
  user-select: none;
  touch-action: none;
  background: rgba(255, 255, 255, calc(0.06 * var(--bar-a, 1)));
  border: 1px solid rgba(255, 255, 255, calc(0.14 * var(--bar-a, 1) + 0.04));
  border-radius: var(--hf-r-md);
  transition: transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-smooth),
    background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.bar-grip:active { cursor: grabbing; color: #ecd6b5; transform: scale(0.93); }
.bar-grip:hover { color: #ecd6b5; border-color: rgba(var(--accent-rgb), 0.85); background: rgba(255, 255, 255, calc(0.12 * var(--bar-a, 1))); }
.floating-nav__drag.is-floating .bar-grip { color: var(--hf-ink-strong-3); }

/* 自动收缩：空闲收成半透明小条（仅降 opacity，不做 transform: scale，
   否则会把 44px 命中区连同视觉一起缩到 ~34px，违背移动端点击顺畅诉求） */
.floating-nav__drag.bar-idle .bar-cluster {
  opacity: 0.45;
  transition: opacity calc(var(--hf-motion-3xl) - 50ms) var(--hf-ease-base);
}
.floating-nav__drag.bar-idle .bar-cluster:hover {
  opacity: 1;
}

.bar-cluster {
  position: fixed;
  bottom: calc(clamp(14px, 2.4vh, 22px) + env(safe-area-inset-bottom, 0px));
  z-index: var(--z-floating, 90);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  /* 净透琉璃：近白露底 + 上缘环境反射（由全局「琉璃通透度」主控 + 本岛 --bar-a 叠加倍率驱动）
     + 背景模糊 + 厚边环亮描边。发亮、半透，不挡内容，与镜我球同源材质。 */
  background:
    var(--glass-clear-sheen),
    rgba(255, 255, 255, calc(var(--glass-clear-a-white) * var(--bar-a, 1)));
  backdrop-filter: blur(var(--bar-blur, 20px)) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(var(--bar-blur, 20px)) saturate(1.5) brightness(1.06);
  /* 折射边缘：细亮描边模拟玻璃厚度，而非磨砂毛边；描边亦随通透度收放 */
  border: 1px solid var(--glass-clear-rim);
  box-shadow:
    0 14px 46px var(--hf-overlay-black-9),
    0 2px 10px var(--hf-overlay-black-7),
    /* 玻璃厚度：上下内高光/内暗，营造发亮玻璃壳 */
    inset 0 1px 1px rgba(255, 255, 255, calc(0.55 * var(--bar-a, 1))),
    inset 0 -1px 4px var(--hf-overlay-black-7),
    inset 0 0 0 0.5px rgba(255, 255, 255, calc(0.12 * var(--bar-a, 1)));
  pointer-events: auto;
  /* 呼吸：玻璃内高光游走 + 极弱冷白微光（尺寸恒定不缩放），节奏由 --bar-breath-dur 控制。
     注意：此处不能用 overflow:hidden —— 会裁掉呼吸的外发光；扫光裁剪改由 .bar-sheen-mask 承担。
     ⚠️ 呼吸辉光已改由 ::after 的 opacity 淡变承担：本元素带 backdrop-filter，
     若直接动画 box-shadow 会每帧重绘并强制重算背景模糊，移动端 WebView 表现为闪烁。 */
}

/* 呼吸峰值辉光层：只动 opacity（合成属性，GPU 合成，不触发重绘/重算模糊）。
   父级 .bar-cluster 无 overflow:hidden，故外发光不会被裁。 */
.bar-cluster::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow:
    0 16px 50px rgba(var(--hf-black-rgb), 0.34),
    0 2px 10px rgba(var(--hf-black-rgb), 0.22),
    inset 0 1px 2px rgba(255, 255, 255, calc(0.58 * var(--bar-a, 1))),
    inset 0 -2px 7px rgba(var(--hf-black-rgb), 0.34),
    0 0 14px rgba(225, 235, 255, 0.12);
  opacity: 0;
  animation: bar-breathe-veil var(--bar-breath-dur, 7s) var(--hf-ease-in-out) infinite;
}

/* 右岛轻错相：与外壳呼吸保持同一错相 */
.bar-cluster--right::after {
  animation-delay: calc(var(--bar-breath-dur, 7s) * -0.18);
}

@keyframes bar-breathe-veil {
  0%, 100% { opacity: 0; }
  50% { opacity: 1; }
}

/* 扫光裁剪遮罩：仅锁死 .bar-sheen 在浮岛圆角矩形内（满足「闪光只在悬窗内、不允许全屏出现」），
   且不影响 .bar-cluster 的呼吸外发光（外发光不被裁）。 */
.bar-sheen-mask {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
}

/* 左浮岛贴左下，右浮岛贴右下 —— 两枚独立浮岛，不再是一条长 shelf */
.bar-cluster--left { left: calc(clamp(14px, 2.4vw, 22px) + env(safe-area-inset-left, 0px)); }
.bar-cluster--right { right: calc(clamp(14px, 2.4vw, 22px) + env(safe-area-inset-right, 0px)); }

/* 右岛轻错相（约 1/5.5 周期）：形成「涟漪先后传递」的连贯感，
   既不像半周期那样一边亮一边暗显得断联，也不像完全同步那样死板。 */
.bar-cluster--right { animation-delay: calc(var(--bar-breath-dur, 7s) * -0.18); }

/* 关闭呼吸：静止如镜 */
.bar-cluster.no-breath,
.bar-cluster.no-breath::after { animation: none; }

/* 旧 bar-breathe（直接动画 box-shadow）已废弃：辉光改由 .bar-cluster::after 的
   bar-breathe-veil 承担 —— 避免在带 backdrop-filter 的元素上每帧重绘 + 重算背景模糊。 */

/* 缓慢扫过的高光（液态流动感）：严格限定在浮岛矩形内（top/left/宽高均不溢出），
   绝不外泄到全屏 —— 满足「闪光只在悬浮窗内、不允许全屏出现」。 */
.bar-sheen {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(105deg, transparent 0%, rgba(var(--hf-white-rgb), 0.16) 45%, rgba(255, 246, 230, 0.26) 50%, var(--hf-overlay-white-9) 55%, transparent 100%);
  /* 扫光用 transform 平移（合成层，零布局）；原 left:-100%→100% 每帧触发布局 —— 全局常驻故是主因 */
  transform: translateX(-100%);
  will-change: transform, opacity;
  pointer-events: none;
  overflow: hidden;
  animation: bar-sheen calc(var(--bar-breath-dur, 7s) * 1.6) var(--hf-ease-in-out) infinite;
}
@keyframes bar-sheen {
  0%, 100% { transform: translateX(-100%); opacity: 0; }
  45% { opacity: 0.85; }
  60% { transform: translateX(100%); opacity: 0; }
}

/* ---- 通用图标按钮（玻璃质感，背景/描边/内高光均随 --bar-a 收放，通透度无死角覆盖） ---- */
.bar-btn {
  position: relative;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, calc(0.14 * var(--bar-a, 1) + 0.04));
  border-radius: var(--hf-r-md);
  background: rgba(255, 255, 255, calc(0.06 * var(--bar-a, 1)));
  /* W2：glyph 按钮常态色。原 var(--hf-ink-strong-3) 深底 = 白 0.7（W1 值守恒值，不可动），
     探针实测深底 2.52:1（glyph fs20 need 3）。改走 --text-primary（深底 #e8e0d8 暖白 /
     浅底由 deriveVars 翻墨 #1f1b16），深底 13.8:1、浅底维持达标；与 hover 的 #ecd6b5
     仍有色相差，hover 反馈不丢失。 */
  color: var(--text-primary);
  font-size: var(--hf-f-md);
  line-height: 1;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-smooth),
    background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base),
    box-shadow calc(var(--hf-motion-xl) - 20ms) var(--hf-ease-base);
  padding: 0;
}
.bar-btn:hover:not(:disabled) {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(255, 255, 255, calc(0.12 * var(--bar-a, 1)));
  /* 触感微抬升 + 暖琥珀投影，hover 更「立得住」 */
  transform: translateY(-1px);
  box-shadow: 0 4px 18px rgba(212, 165, 116, 0.18);
}
.bar-btn:active:not(:disabled) { transform: scale(0.93) translateY(0); }
.bar-btn:disabled { opacity: 0.28; cursor: default; }

/* 汉堡 */
.bar-menu { flex-direction: column; gap: var(--hf-s-xxs); }
.bar-menu-line {
  width: 15px;
  height: 1.5px;
  border-radius: var(--hf-r-hair);
  background: currentColor;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.bar-menu:hover .bar-menu-line { background: #ecd6b5; }

/* 当前房间 */
.bar-room {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  min-width: 0;
  max-width: 168px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: none;
  border-radius: var(--hf-r-md);
  background: rgba(255, 255, 255, calc(0.04 * var(--bar-a, 1)));
  color: rgba(var(--hf-ink-white-rgb), 0.84);
  cursor: pointer;
  font-family: inherit;
  transition: background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-smooth);
}
.bar-room:hover {
  background: rgba(255, 255, 255, calc(0.10 * var(--bar-a, 1)));
  transform: translateY(-1px);
}
.bar-room:active { transform: scale(0.96); }
.bar-room-icon { font-size: var(--hf-icon-micro); flex-shrink: 0; }
/* 图片型房间图标：与 RoomGlyph 的 1em 字形盒同尺寸，contain 保整图不裁切（用户上传比例任意） */
.bar-room-icon-img {
  width: 1.05em;
  height: 1.05em;
  display: block;
  object-fit: contain;
  border-radius: var(--hf-r-xs);
}
.bar-room-name {
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 主链路前后簇 */
.bar-nav-cluster { display: flex; gap: var(--hf-s-xxs); }
.bar-nav-cluster .bar-btn { width: 32px; height: 38px; font-size: var(--hf-f-xl); border-radius: var(--hf-r-md); }

/* 星盘 */
/* 水墨星盘图标：本地 PNG（透明底、暖白/琥珀墨），不依赖手机 emoji 字形；
   按钮本身已是 44px 命中区，这里只控视觉尺寸，绝不缩小点击区。 */
.bar-astro-icon {
  display: block;
  width: 22px;
  height: 22px;
  object-fit: contain;
  /* 装饰预算：星盘图标改为静态柔光，不再 filter 无限呼吸 */
  filter: drop-shadow(0 0 5px rgba(212, 165, 116, 0.3));
}
.bar-mode-icon {
  display: block;
  width: 20px;
  height: 20px;
  object-fit: contain;
}
.bar-mode-svg { width: 18px; height: 18px; }

/* 画布控制（桌面专属，<1024 隐藏） */
.bar-canvas-controls { display: flex; gap: var(--hf-s-xxs); }
.bar-glyph { font-size: var(--hf-icon-micro); line-height: 1; }
.bar-layout svg { width: 16px; height: 16px; }
.bar-layout.is-pending { opacity: 0.4; }

/* 返回 */
.bar-back-icon { font-size: var(--hf-icon-sm); }

/* 3D 院落入口：心流页左浮岛第三键，展开时描金与星盘 3D 态同源 */
.bar-3d-text {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.3px;
  line-height: 1;
}
.bar-3d.is-on {
  color: #ecd6b5;
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.14);
  box-shadow: 0 0 14px rgba(212, 165, 116, 0.14);
}

/* 2D/3D 形态切换：3D 激活时描金提示（与栏悬停同色系，区分当前态） */
.bar-mode.is-3d {
  color: #ecd6b5;
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.14);
  box-shadow: 0 0 14px rgba(212, 165, 116, 0.14);
}

/* 添加 */
.bar-add-wrap { position: relative; }
.bar-add .bar-add-icon { font-size: var(--hf-icon-md); font-weight: var(--hf-fw-light); }
.bar-add.is-on {
  color: #ecd6b5;
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.16);
}

/* 边缘面板开关：激活态描金（与 .bar-add.is-on / .bar-mode.is-3d 同源） */
.bar-edge.is-on {
  color: #ecd6b5;
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.16);
  box-shadow: 0 0 14px rgba(212, 165, 116, 0.14);
}

/* 添加弹层 */
.bar-add-pop {
  position: absolute;
  bottom: calc(100% + 12px);
  right: 0;
  display: flex;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  background: rgba(255, 255, 255, calc(0.10 * var(--bar-a, 1)));
  backdrop-filter: blur(var(--bar-blur, 20px)) saturate(170%);
  -webkit-backdrop-filter: blur(var(--bar-blur, 20px)) saturate(170%);
  border: 1px solid rgba(255, 255, 255, calc(0.30 * var(--bar-a, 1) + 0.05));
  box-shadow: 0 14px 44px rgba(0, 0, 0, 0.34), inset 0 1px 1px rgba(255, 255, 255, calc(0.45 * var(--bar-a, 1)));
  z-index: var(--z-popover);
}
.add-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  width: 56px;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border: 1px solid rgba(255, 255, 255, calc(0.08 * var(--bar-a, 1) + 0.03));
  border-radius: var(--hf-r-md);
  background: rgba(255, 255, 255, calc(0.05 * var(--bar-a, 1)));
  color: var(--hf-ink-strong-3);
  cursor: pointer;
  font-family: inherit;
  transition: transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-smooth),
    background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.add-item:hover {
  color: #ecd6b5;
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(255, 255, 255, calc(0.12 * var(--bar-a, 1)));
  transform: translateY(-2px);
}
.add-item-ic { font-size: var(--hf-f-lg); line-height: 1; }
.add-item-label { font-size: var(--hf-f-micro); letter-spacing: 1px; }

.add-pop-enter-active, .add-pop-leave-active { transition: all calc(var(--hf-motion-lg) - 30ms) var(--hf-ease-smooth); }
.add-pop-enter-from, .add-pop-leave-to { opacity: 0; transform: translateY(10px) scale(0.94); }

/* ---- 心流页：极简，收窄房间名 ---- */
.bar--focus .bar-room { padding: var(--hf-s-xs) var(--hf-s-sm); max-width: 120px; }
.bar--focus .bar-room-name { font-size: var(--hf-f-xs); }

/* ---- 平板/移动：隐藏画布控制，房间名收窄 ---- */
@media (max-width: 1023px) {
  .bar-canvas-controls { display: none; }
  .bar-room { max-width: 96px; }
  .bar-room-name { font-size: var(--hf-f-xs); }

  /* ---- docked 布局优化：两岛作为一个整体居中贴底 ----
     旧行为：左岛贴左下、右岛贴右下，房间页左岛按钮多（手柄/≡/房间/星盘/侧边入口）
     就向右挤到中线、心流页又缩回 3 键，各房间宽度/间距不一，观感像错位。
     新行为：docked 态用 drag 容器把两岛并排整体居中，两岛间距恒定，
     随房间按钮数自适应整体宽度，始终对称。floating 态保持原样不受影响。
     ★ 放 1023 而非 639：手机横屏视口宽 914（>639），必须覆盖，否则不生效。 */
  .floating-nav__drag:not(.is-floating) {
    position: fixed;
    left: 50%;
    bottom: calc(clamp(14px, 2.4vh, 22px) + env(safe-area-inset-bottom, 0px));
    transform: translateX(-50%);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: var(--hf-s-sm);
    max-width: calc(100vw - 16px);
  }
  .floating-nav__drag:not(.is-floating) .bar-cluster {
    position: relative;
    bottom: auto;
    left: auto;
    right: auto;
    max-width: none;
  }
  /* edge-split（单击手柄切换）：撤销上面的「整体居中」，让两岛各自回到基础
     position:fixed + --left{left} / --right{right}，左岛贴左下、右岛贴右下。
     再点手柄回到居中。floating 态不加本类，自由拖拽定位不受影响。 */
  .floating-nav__drag.edge-split {
    position: static;
    display: contents;
    left: auto;
    bottom: auto;
    transform: none;
  }
  .floating-nav__drag.edge-split .bar-cluster {
    position: fixed;
  }
  .floating-nav__drag.edge-split .bar-cluster--left {
    left: calc(clamp(14px, 2.4vw, 22px) + env(safe-area-inset-left, 0px));
  }
  .floating-nav__drag.edge-split .bar-cluster--right {
    right: calc(clamp(14px, 2.4vw, 22px) + env(safe-area-inset-right, 0px));
  }
}

/* 窄屏（手机 <640）：统一 44px 触屏命中区 + safe-area 贴角，两浮岛贴边角避免相撞 */
@media (max-width: 639px) {
  /* !important：对抗 assets/design-tokens.css ≤639px 全局 button 强写的
     min-width/min-height: 36px !important（令牌哲学用 44px，浮岛按钮必须 ≥44 命中区） */
  .bar-btn { min-width: var(--tap-target, 44px) !important; min-height: var(--tap-target, 44px) !important; }
  .bar-nav-cluster .bar-btn { min-width: var(--tap-target, 44px) !important; min-height: var(--tap-target, 44px) !important; }
  .bar-cluster { padding: var(--hf-s-sm) var(--hf-s-sm); gap: var(--hf-s-xxs); }
  /* 移动端房间键与其它键同尺寸同圆心（原 padding 4px 时隐藏文字后图标偏左） */
  .bar-room {
    padding: 0;
    width: var(--tap-target, 44px);
    height: var(--tap-target, 44px);
    max-width: var(--tap-target, 44px);
    justify-content: center;
  }
  /* P2 修复：拖拽手柄与房间钮在移动端也撑到 44px 触控区（原 16px/31px 偏小，低于 36 好标准）；
     与 P0 的 .bar-btn 44px 一致，靠 --tap-target 令牌驱动。 */
  .bar-grip { min-width: var(--tap-target, 44px) !important; min-height: var(--tap-target, 44px) !important; }
  .bar-room { min-width: var(--tap-target, 44px) !important; min-height: var(--tap-target, 44px) !important; }
  /* 移动端减负：隐藏左侧的拖拽手柄与边缘面板键（拖拽自由摆放只服务桌面大屏；
     边缘面板内容与侧栏/星盘重叠），左岛收为 3 键（≡/房间/星盘），
     与右岛 3 键（形态/返回/新建）等宽等高；在 360px 屏上两岛合计约 320px，不再挤压相撞。 */
  .bar-grip,
  .bar-edge { display: none; }
  /* 移动端单行等高：隐藏左侧冗余的 ‹ › 前后键（返回已在右岛），左岛与右岛都单行、同高（约 60px），不再换行高低不齐。 */
  .bar-nav-cluster { display: none; }
  /* 左右各占半屏，各含 3 个 44px 命中区 + 内边距不会越过中线 */
  .bar-cluster { max-width: calc(50vw - 12px); flex-wrap: nowrap; justify-content: flex-start; }
  .bar-room-name { display: none; }
  /* 右岛同样单行、按内容宽，与左岛等高 */
  .bar-cluster--right { flex-wrap: nowrap; }
}
</style>
