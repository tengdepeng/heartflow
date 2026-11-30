<template>
  <UnlockGate v-if="showUnlock" />
  <div v-else-if="!isAuraWindow && !isDesktopWidgetWindow && !isARBubbleWindow" class="app-shell" :class="{
        'sidebar-collapsed': appearance === 'hidden',
        'sidebar-rail': appearance === 'rail',
        'rail-flyout': sidebarCollapseMode === 'rail-flyout',
        'rail-expand': sidebarCollapseMode === 'rail-expand',
        'rail-text': sidebarCollapseMode === 'rail-text',
        'rail-three': sidebarCollapseMode === 'three-state',
        'chrome-hidden': chromeHidden, 'is-mobile': isMobile, 'docked-mode': navMode === 'docked', 'surface-3d': is3dShell, 'sidebar-glass': sidebarBgMode === 'glass',
        'tile-lite': tileLiteMode !== 'off', 'tile-lite-deep': tileLiteMode === 'performance'
      }" :style="shellStyle">
    <!-- 全局自定义背景层：垫在画布之下，跨路由持久化 -->
    <!-- effectiveBackground 已注入单房间覆盖的背景场景（否则跟随全局） -->
    <div class="app-base-bg" aria-hidden="true">
      <HomeBackgroundMedia :background="effectiveBackground" @loadError="handleAppBackgroundError" />
    </div>

    <!-- 路由顶部加载条（接线孤儿 RouteProgress：跨路由常驻的细进度条） -->
    <RouteProgress ref="routeProgressRef" />

    <!-- 夜静调暗遮罩（宪法第53条：22:00–05:00 自动调暗；Ctrl+Shift+N 手动 override） -->
    <div class="night-dim-overlay" :class="{ active: isNight || nightOverride }" aria-hidden="true"></div>

    <!-- 数字安息日叠层（宪法第54条：每周日全面断联；pointer-events:none 不拦截交互） -->
    <div class="sabbath-overlay" :class="{ active: isSabbath }" aria-hidden="true">
      <span class="sabbath-label">数字安息日 · 今日不扰</span>
    </div>

    <!-- 瓦片减负：开关打开时由 tile-lite.css 隐藏纯装饰画布层（canvas-room），
         玻璃面实底由 CSS 单独提供，app-shell 自身底色兜底。
         不再使用全屏 veil 遮罩——它曾以 z-index:0 盖住内容层导致整屏发黑。 -->

    <!-- 引力场画布背景层（跨路由持久化 — 全强度常驻）。
         render-mode="ambient"：全局仅作世界壳氛围背景，不渲染 crystal-count 与空态、
         不拦截点击（否则 full 态的「N 颗结晶 / 尚未收集到任何结晶」会透到每个内容页造成杂乱）。 -->
    <CanvasRoom :intensity="canvasIntensity" render-mode="ambient" />

    <!-- 中层交互面容器：整屏三态（屏风/3D正厅/2D宅院俯瞰），非屏风态整屏接管屏幕 -->
    <SurfaceStage />

    <!-- 画布轻量笔记层：编辑器 / 笔记板 / 新建入口（浮动便签本身由 CanvasRoom 内的 CanvasNotes 渲染） -->
    <NoteLayer />

    <!-- 环境氛围层 -->
    <div class="ambient-layer">
      <div class="ambient-glow"></div>
      <div class="ambient-grain"></div>
      <div class="ambient-dust"></div>
    </div>

    <!-- 锁屏光痕（殿堂触角）：应用内氛围底光，移动端安全，不拦截交互 -->
    <GlowOverlay />

    <!-- 移动端应用内静默覆盖（B2-EXT-3）：桌面无原生多窗口时的降级浮层 -->
    <MobileSilentOverlay />

    <!-- 桌面端侧边导航（悬浮窗模式：可拖到任意位置，松手吸附最近边，空闲半透明贴边收缩） -->
    <nav
      ref="navBarEl"
      class="nav-bar"
      :class="[
        { collapsed: sidebarCollapsed },
        `float-edge-${sidebarFloatEdge}`,
        { dragging: sidebarDragging },
        { 'room-drag-active': navReorder.active },
      ]"
      :style="navBarFloatStyle"
      @pointerdown="onNavBarPointerDown"
    >
      <!-- 移动/平板端抽屉关闭按钮：覆盖层抽屉无自带收回开关，需显式提供（汉堡在打开时被本栏盖住无法点击） -->
      <button
        v-if="isMobileOrTablet"
        class="nav-drawer-close hf-touch-target"
        @click="setSidebarCollapsed(true); setSidebarPinned(false)"
        aria-label="收起导航"
        title="收起导航"
      >✕</button>

      <div class="nav-brand drag-handle" title="拖动可移动侧栏 · 松手自动吸附最近边">
        <div class="brand-emblem">
          <img v-if="isImageIcon(appBrandIcon)" :src="appBrandIcon ?? ''" alt="品牌图标" class="brand-emblem-img" />
          <template v-else>{{ appBrandIcon || '✦' }}</template>
        </div>
        <div class="brand-text">
          <strong>心流工坊</strong>
          <span class="brand-note">深夜食堂 · 灯一直亮着</span>
        </div>
      </div>

      <div class="sidebar-pos" v-if="!isMobileOrTablet" role="group" aria-label="侧边栏位置">
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('left') }" title="贴左" aria-label="贴左" @click="setSidebarEdge('left')">◧</button>
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('right') }" title="贴右" aria-label="贴右" @click="setSidebarEdge('right')">◨</button>
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('free') }" title="自由摆放" aria-label="自由摆放" @click="setSidebarFree()">⤢</button>
        <button type="button" class="pos-btn hf-press" title="复位" aria-label="复位" @click="resetSidebarPos()">⟲</button>
      </div>

      <div class="style-row">
        <button v-for="p in styleStore.installedPacks" :key="p.id"
          :class="['style-swatch', 'hf-touch-target', {active: styleStore.activeId === p.id}]"
          :title="p.name" @click="styleStore.activate(p.id)" />
        <span class="style-name">{{ styleStore.activePack?.name }}</span>
      </div>
      <!-- 房间主题分区：传统房间默认暖琥珀。宪法第二条：可关、持久化 -->
      <label class="palette-partition-toggle" title="开启后，岁时阁等传统房间默认使用暖琥珀配色；关闭则全站跟随全局主题">
        <input type="checkbox" :checked="palettePartitionOn" @change="roomPalette.setPartition(($event.target as HTMLInputElement).checked)" />
        <span>传统房间配色</span>
      </label>

      <!-- 空间面包屑导航 -->
      <div class="spatial-breadcrumb" v-if="currentRoom && currentRoomId !== 'home'">
        <div class="breadcrumb-path">
          <button class="breadcrumb-home hf-touch-target" @click="nav.goHome" title="返回引力场">⊙</button>
          <span class="breadcrumb-arrow">›</span>
          <span class="breadcrumb-current">{{ currentRoom.name }}</span>
        </div>
        <div class="breadcrumb-nav">
          <button v-if="nav.previousOnMainPath.value"
            class="breadcrumb-btn hf-touch-target" @click="nav.goPreviousOnMainPath()"
            :title="'← ' + nav.previousOnMainPath.value.name">←</button>
          <button v-if="nav.nextOnMainPath.value"
            class="breadcrumb-btn hf-touch-target" @click="nav.goNextOnMainPath()"
            :title="nav.nextOnMainPath.value.name + ' →'">→</button>
          <button class="breadcrumb-btn hf-touch-target" @click="nav.goBack()" title="返回上一间">↩</button>
        </div>
      </div>

      <div class="nav-scroll" ref="navScrollRef" @mouseover="onNavItemEnter" @mouseout="onNavItemLeave">
        <!-- 蓝图18空间排布 · 全量导航树（家为原点 → 主链路 → 世界空间七领域 → 系统边界） -->
        <div class="nav-links nav-tree">
          <!-- 激活项滑动指示条：锚定列表内容随滚动同步移动，房间切换/分组展开时垂直+水平滑动（细节交互） -->
          <div class="nav-active-indicator" :class="{ 'is-ready': indicatorReady }" :style="indicatorStyle" aria-hidden="true"></div>
          <NavTreeNode
            v-for="node in navTree"
            :key="node.id"
            :node="node"
            :depth="0"
            :active-id="currentRoomId"
            :adjacent-ids="adjacentIds"
            :expanded-ids="expandedIds"
            :toggle-expand="toggleExpand"
            :draggable="true"
            @move-node="onMoveNode"
            @close="closeMobileDrawer"
          />
        </div>
      </div>
      <!-- 图标栏·悬停浮出标签（rail-flyout）：fixed 定位逃逸 nav-scroll 裁剪，跟随悬停项右侧 -->
      <div v-if="railFlyout.show" class="rail-flyout-chip" :style="{ top: railFlyout.top + 'px', left: railFlyout.left + 'px' }">{{ railFlyout.text }}</div>

      <!-- 幕僚任务：侧栏常驻显示调令任务（与幕僚阁调令系统联动） -->
      <div
        class="nav-tasks"
        v-if="taskRecent.length"
        role="button"
        tabindex="0"
        :aria-label="'查看幕僚任务' + (taskRunning ? '，' + taskRunning + '项进行中' : '')"
        title="查看幕僚任务"
        @click="goAdvisors"
        @keydown.enter.prevent="goAdvisors"
        @keydown.space.prevent="goAdvisors"
      >
        <div class="nav-tasks-head">
          <span class="nav-tasks-title">幕僚任务</span>
          <span v-if="taskRunning" class="nav-tasks-badge">{{ taskRunning }} 进行中</span>
        </div>
        <ul class="nav-tasks-list">
          <li
            v-for="t in taskRecent"
            :key="t.id"
            class="nav-task-item"
            :class="{ done: t.status === 'done' }"
          >
            <span class="nav-task-dot" :class="t.status"></span>
            <span class="nav-task-label">{{ t.intentLabel }}</span>
          </li>
        </ul>
      </div>

      <!-- 底部氛围 -->
      <div class="nav-footer">
        <div class="nav-footer-light"></div>
      </div>

      <!-- 2D/3D 切换：floating 模式有 FloatingNavBar 常驻三态循环键(bar-mode)；
           另 SwitchPanel(全局常驻) + 命令面板「切换2D/3D视图」动作 + 反引号/长按空白手势。
           下方补「反引号」快捷键提示，提升可发现性（评估 P1-2）。 -->

      <!-- 快捷键提示 -->
      <div class="nav-shortcut-hint">
        <span class="hint-key">Ctrl+K</span>
        <span class="hint-label">命令面板</span>
      </div>
      <div v-if="switchTriggerKeyLabel" class="nav-shortcut-hint">
        <span class="hint-key">{{ switchTriggerKeyLabel }}</span>
        <span class="hint-label">切换 2D / 3D 视图</span>
      </div>
    </nav>

    <!-- 移动/平板端侧边栏遮罩：点击遮罩区域收起抽屉（仅覆盖式抽屉模式） -->
    <div v-if="isMobileOrTablet && !sidebarCollapsed" class="sidebar-overlay" @click="setSidebarCollapsed(true); setSidebarPinned(false)"></div>

    <!-- 主内容区（就地绑定单房间覆盖的 CSS 变量，不污染侧栏/壳层） -->
    <main class="main-content" :style="mainStyleVars">
      <!--
        真太阳时 · 共享时钟条（形态① · time:solar-clock）
        挂在此处而非各房间内部 ⇒ **一处改动、全房间生效**，这正是「跨房间联动」的落法。
        默认关闭（宪法 elastic-solar-time 默认 enabled:false）⇒ 关闭时不渲染任何内容，
        界面与改造前逐字节一致。room-name 仅用于读数入时间线时标记来源。
      -->
      <SolarClockBar v-if="solarClockOn" :room-name="currentRoomId" />
      <router-view v-slot="{ Component, route }">
        <transition :name="pageTransition" mode="out-in" @after-enter="onAfterRouteEnter">
          <component :is="Component" v-if="Component" :key="route.fullPath" />
          <SkeletonLoader v-else :variant="currentSkeletonVariant" />
        </transition>
      </router-view>
      <!-- 房间级锁 · 进入遮罩（INCR-469）：当前房间上锁且本会话未解锁时覆盖全屏 -->
      <RoomLockGate v-if="!showUnlock" :room-id="currentRoomId" />
    </main>

    <!-- 全局介质呼吸层 -->
    <BreathingLayer ref="breathingRef" />

    <!-- 边缘面板（全局） -->
    <EdgePanel :visible="panelVisible" @close="panelVisible = false" />

    <!-- 全局 Toast 消息 -->
    <ToastContainer />

    <!-- 三层空间 · 切换面板（键盘/长按空白触发） -->
    <SwitchPanel />

    <!-- 三层空间 · 上层浮层宿主（从物件激活、可关闭） -->
    <FloatingLayerHost />

    <!-- 三级操作模式 · 待确认/建议 托盘 -->
    <PendingActionsTray />

    <!-- 悬浮液态玻璃双浮岛底栏（全局常驻：左岛 ≡/房间/前后/星盘/画布控制，右岛 返回/添加弹层）。
         接管并取代原先散落的 astrolabe-summon-btn 与 canvas-controls 孤儿浮层。
         桌面端随沉浸模式(自动隐藏)一并淡出。
         导航布局 = floating 时显示；docked 模式改由上下固定栏承载（见下方 docked 栏）。 -->
    <FloatingNavBar
      v-if="navMode === 'floating'"
      @toggle-sidebar="onToggleSidebar"
    />

    <!-- 幕僚形象：全局常驻一颗「幕僚」珠（原镜我/玉珠合并为主陪伴幕僚），除安全岛外每页都在。
         单击唤对话 / 按住拖动重定位 / hover 看今日状态与切房间 / 四幕入口，均在 MirrorSelf 内。
         形态（玉珠/晶簇/焰/种）实时反映「幕僚设置」里主陪伴幕僚的载体几何；位置与隐藏本地持久化。
         门厅态时通过 hallAnchor 把玉珠光球锚定到屏风计时器旁（屏风契约）。
         不再随宅院壳全局居中：宅院壳为默认壳，真机遍历 81/83 路由确认所有页面中央均为实内容
         （空态文案/房间按钮/卡片），居中会遮挡内容（如家·引力场盖住「卧室」按钮）。
         仅保留首页 homeCentered（计时珠正上方珠列），其余页面回落右下常驻位。 -->
    <MirrorSelf
      :active-room-id="currentRoomId"
      :hall-anchor="hallAnchor"
      :centered="false"
      :home-centered="homeCentered"
    />

    <!-- 照片日记悬浮 Dock（每页常驻）：今日缩略图 + 记此刻 + 相册跳转。
         本地私有（不落盘 intent、不发网络）；仅在有照片时出现，极简单元素不抢主界面。 -->
    <PhotoDiaryDock />

    <!-- 全局下拉抽屉（每页常驻）：屏幕左上 / 右上各一个把手，向下拉或点击均可唤出同一面板。
         内容为通用插槽 —— 留空时走中性占位说明，接业务时替换默认插槽即可。
         层级消费令牌：遮罩 --z-drawer-backdrop、面板 --z-floating；
         与幕僚珠的流星径向菜单并存互不干扰（二者不会同时占用同一手势区域）。 -->
    <GlobalDropDrawer label="快捷面板"><DrawerScratchPanel /></GlobalDropDrawer>

    <!-- 星盘导航 -->
    <Astrolabe :visible="astrolabe.isOpen.value" @close="astrolabe.close()" />

    <!-- 命令面板（Ctrl/Cmd+K 呼出，聚合 房间/页面/动作 检索） -->
    <CommandPalette
      :visible="cmdOpen"
      :items="commandItems"
      @close="cmdOpen = false"
      @select="onCommandSelect"
    />

    <!-- 房间外观 · 统一壳层外观编辑器（悬浮窗，拖动滑块即时改变下方房间） -->
    <RoomAppearancePopover v-model:open="roomShellOpen" />

    <!-- 安全岛全局覆盖层（五击触发） -->
    <SanctuaryOverlay :breath-progress="sanctuaryBreathProgress" />
  </div>

  <!-- 系统桌面小组件窗内容：desktop-widget 透明窗（Tauri）下仅渲染此视图 -->
  <DesktopWidgetView v-if="isDesktopWidgetWindow" />

  <!-- R5: AR 悬浮标注球 — ar-bubble 透明 80x80 窗下仅渲染小球（不加载完整 SPA 壳） -->
  <div v-if="isARBubbleWindow" class="ar-bubble-overlay">
    <div class="ar-bubble-core"></div>
    <div class="ar-bubble-ring"></div>
  </div>

  <!-- 桌面美化层 AuraLayer：透明常驻浮层 + 多元氛围主题。
       aura 窗（Tauri 透明窗）下主壳经 v-else-if 隐藏，仅渲染此层。 -->
  <AuraLayer />
</template>

<script setup lang="ts">
import { ref, reactive, provide, onMounted, computed, onUnmounted, nextTick, watch, defineAsyncComponent } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useConstitutionStore } from './stores/constitution'
import { initAutoArchiveScheduler } from './modules/archive/auto-archive'
import { useAdvisorStore } from './stores/advisor'
import { useStyleStore } from './stores/style'
import { useConfigStore } from './stores/config'
import { isImageIcon } from './utils/icon'
import { useUnlockStore } from './stores/unlock'
// 首屏体积优化：默认不渲染的条件组件改为异步，仅条件满足时才下载+实例化
// （首屏不请求这些 chunk；v-if=false 时行为零变化）
const UnlockGate = defineAsyncComponent(() => import('./components/safety/UnlockGate.vue'))
import { useRoomNavigation } from './composables/useRoomNavigation'
import { getAllRooms, type RoomNode, type RoomGroup, type RoomSlot, type RoomDomain } from './engine/room-graph'
import NavTreeNode from './components/NavTreeNode.vue'
import { useRoomManager } from './modules/room-manager'
import { useRoomTaxonomy, DOMAIN_LABELS, GROUP_LABELS, SLOT_LABELS, UNGROUPED_KEY, collectTaxonomyKeys } from './modules/room-taxonomy'
import type { BackgroundMediaConfig } from './types'
// composable 静态导入（触发逻辑小），重组件懒加载，首屏不打包
import { useAstrolabe } from './modules/astrolabe'
import { useLayerSwitch } from './composables/useLayerSwitch'
import { useGlobalFileDrop } from './composables/useGlobalFileDrop'
import { safePush } from '@/utils/router-safe'
const CommandPalette = defineAsyncComponent(() => import('./components/CommandPalette.vue'))
const RoomAppearancePopover = defineAsyncComponent(() => import('./components/RoomAppearancePopover.vue'))
import type { CommandItem } from './modules/command-palette/types'
import { useAppearance } from './modules/customization/useAppearance'
import { useChromeAutoHide } from './modules/customization/useChromeAutoHide'
import { showToast } from './modules/toast'
import { useRoomStyle } from './modules/customization/useRoomStyle'
import { useRoomPalette } from './modules/customization/useRoomPalette'
import { initDesignTokens, roomTokenVars } from './composables/useDesignTokens'
import { applyRoomShellAppearance } from './modules/customization/useRoomShellAppearance'
import { prefetchRooms } from './modules/perf/routePrefetch'
import { applyBrandIconToWindow } from './modules/customization/applyWindowIcon'
import { useRuntimeState } from './resonance/bridges/runtime'
import { usePlugin } from './resonance/bridges/plugin'
import { registerCorePluginRooms, syncPluginRooms } from './modules/plugin/room-registrar'
import CanvasRoom from './modules/canvas/CanvasRoom.vue'
import SurfaceStage from './modules/canvas/SurfaceStage.vue'
import NoteLayer from './components/NoteLayer.vue'
const SolarClockBar = defineAsyncComponent(() => import('./components/SolarClockBar.vue'))
import { useEffect } from './modules/constitution/use-effect'
import MirrorSelf from './components/MirrorSelf.vue'
import PhotoDiaryDock from './components/PhotoDiaryDock.vue'
import RoomLockGate from './components/RoomLockGate.vue'
import GlobalDropDrawer from './components/GlobalDropDrawer.vue'
import DrawerScratchPanel from './components/DrawerScratchPanel.vue'
import FloatingNavBar from './components/FloatingNavBar.vue'
// ① 窗口缩放重锚：侧栏自由浮动位置钳回视口（接回 floatReanchor 规划好的重锚逻辑）
import { clampSidebarFloat } from './modules/customization/floatReanchor'
import BreathingLayer from './modules/breathing/BreathingLayer.vue'
import AuraLayer from './modules/aura/AuraLayer.vue'
import { useAura } from './modules/aura/auraLayer'
const DesktopWidgetView = defineAsyncComponent(() => import('./views/DesktopWidgetView.vue'))
import { useDesktopWidget } from './modules/desktop-widget'
import { startWidgetSnapshotSync } from './modules/desktop-widget/sync'
import ToastContainer from './components/ToastContainer.vue'
import PendingActionsTray from './components/PendingActionsTray.vue'
import SkeletonLoader from './components/SkeletonLoader.vue'
import { initConstitutionEffect } from './engine/constitution-effect'
// INCR-604：监听 Rust 侧窗口焦点变化事件 → blur 时暂停呼吸动画 / focus 时恢复
import { onWindowFocusChange } from './engine/tauri-bridge'
import { useNightDim } from './composables/useNightDim'
import { useDigitalSabbath } from './composables/useDigitalSabbath'
import { useLongDormancy } from './composables/useLongDormancy'
import { useRustShortcutEvents } from './composables/useRustShortcutEvents'
import { useNotificationScheduler } from './composables/useNotificationScheduler'
import { useEyeCareScheduler } from './modules/guard/eye-care'
import { initAppearance } from './modules/customization/useAppearance'
import { ROUTE_TRANSITION_DONE_KEY } from './composables/useViewEntrance'
import { useConfig } from './resonance/bridges/config'
import HomeBackgroundMedia from './components/HomeBackgroundMedia.vue'
import RouteProgress from './components/RouteProgress.vue'
import GlowOverlay from './components/GlowOverlay.vue'
import MobileSilentOverlay from './components/MobileSilentOverlay.vue'
import SwitchPanel from './components/SwitchPanel.vue'
import FloatingLayerHost from './components/FloatingLayerHost.vue'
import { useLayerSwitchTrigger } from './composables/useLayerSwitchTrigger'
import { useBreakpoint } from './composables/useBreakpoint'
import { navReorder } from './modules/nav/navReorderState'

// 非首屏重组件：按需加载
const Astrolabe = defineAsyncComponent(() =>
  import('./modules/astrolabe').then((m) => m.Astrolabe)
)
const SanctuaryOverlay = defineAsyncComponent(() =>
  import('./modules/sanctuary').then((m) => m.SanctuaryOverlay)
)
const EdgePanel = defineAsyncComponent(() =>
  import('./components/EdgePanel.vue')
)
import { getPerception } from './modules/perception/usePerception'
import { usePerceptionStore } from './stores/perception'

useConstitutionStore()
const { isNight } = useNightDim()
// G2: 全局热键 Ctrl+Shift+N 手动护眼 override（不受时段限制）
const nightOverride = ref(false)
useRustShortcutEvents()
// H12: 定时桌面提醒调度器（宪法门控 isOsNotificationBlocked() 默认 true，用户显式开启后才发）
useNotificationScheduler()
// 第10类安全护眼借鉴点④：护眼定时启停调度器（本地计算零网络，守宪法第1条本地私有）
useEyeCareScheduler()
// 监听 html.night-dim-override class 变化 → 同步到 Vue 响应式
let _nightOverrideMo: MutationObserver | null = null
if (typeof document !== 'undefined') {
  _nightOverrideMo = new MutationObserver(() => {
    nightOverride.value = document.documentElement.classList.contains('night-dim-override')
  })
  _nightOverrideMo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
}
onUnmounted(() => { _nightOverrideMo?.disconnect() })
const { isSabbath } = useDigitalSabbath()
const { isAuraWindow } = useAura()
// 系统桌面小组件窗识别：命中时主壳隐藏，仅渲染 DesktopWidgetView
const { isDesktopWidgetWindow, detectDesktopWidgetWindow } = useDesktopWidget()
void detectDesktopWidgetWindow()

// R5: AR 悬浮标注球窗识别 — label === 'ar-bubble' 时只渲染小球（和 aura/desktop-widget 同架构）
const isARBubbleWindow = ref(false)
async function detectARBubbleWindow(): Promise<void> {
  try {
    const mod = await import('@tauri-apps/api/window')
    const w = mod.getCurrentWindow()
    if (w.label === 'ar-bubble') {
      isARBubbleWindow.value = true
      if (typeof document !== 'undefined') {
        document.documentElement.classList.add('ar-bubble-window')
      }
    }
  } catch {
    isARBubbleWindow.value = false
  }
}
void detectARBubbleWindow()
useLongDormancy()
const styleStore = useStyleStore()
const advisor = useAdvisorStore()
const commandTasks = computed(() =>
  Array.isArray(advisor.commandTasks) ? advisor.commandTasks : []
)
const taskRunning = computed(
  () => commandTasks.value.filter((t) => t.status === 'running').length
)
const taskRecent = computed(() => [...commandTasks.value].reverse().slice(0, 3))
function goAdvisors() {
  window.location.hash = '/advisors'
}
const perceptionStore = usePerceptionStore()
const nav = useRoomNavigation()
// 三层空间 · 切换触发器（键盘 + 长按空白，三端通用、可自定义）
useLayerSwitchTrigger()
const astrolabe = useAstrolabe()
provide('astrolabe', astrolabe)

// ---- 命令面板（Ctrl/Cmd+K 呼出，聚合 房间/页面/动作 统一检索）----
const cmdOpen = ref(false)
// 房间外观悬浮窗（统一壳层外观编辑器）开关
const roomShellOpen = ref(false)
const router = useRouter()
const { open: openLayerSwitch } = useLayerSwitch()
// 全局文件拖入监听：拖入 .md/.txt/.pdf/图片 → emit hf://files-dropped
useGlobalFileDrop()

const commandItems = computed<CommandItem[]>(() => {
  const roomPaths = new Set(getAllRooms().map((r) => r.path))
  // 房间配置（用户自定义图标/名称）一次性建索引，避免逐房 find 造成 O(n²)
  const cfgById = new Map(rm.getAllRoomConfigs().map((c) => [c.roomId, c]))
  const rooms: CommandItem[] = getAllRooms().map((r) => ({
    id: 'room:' + r.id,
    kind: 'room',
    label: r.name,
    keywords: r.id + ' ' + r.path,
    hint: r.path,
    roomId: r.id,
    icon: r.icon,
    customIcon: cfgById.get(r.id)?.customIcon ?? undefined,
    run: () => safePush(router, r.path),
  }))
  const pages: CommandItem[] = router
    .getRoutes()
    .filter((r) => {
      const t = (r.meta as any)?.title as string | undefined
      return t && !roomPaths.has(r.path)
    })
    .map((r) => {
      const t = (r.meta as any)?.title as string
      return {
        id: 'page:' + r.path,
        kind: 'page',
        label: t,
        keywords: r.path,
        hint: r.path,
        run: () => safePush(router, r.path),
      }
    })
  const actions: CommandItem[] = [
    { id: 'act:astrolabe', kind: 'action', label: '星盘导航', keywords: 'astrolabe star map 星盘 导航', run: () => astrolabe.open('keyboard') },
    { id: 'act:switch-view', kind: 'action', label: '切换 2D/3D 视图', keywords: 'switch 2d 3d view 视图 三维 二维 切换', run: () => openLayerSwitch() },
    { id: 'act:settings', kind: 'action', label: '打开设置', keywords: 'settings 设置 偏好 配置', hint: '/settings', run: () => safePush(router, '/settings') },
    { id: 'act:room-shell', kind: 'action', label: '房间外观设置', keywords: 'room shell appearance 房间 外观 统一 壳层 排版 设置', hint: '悬浮窗', run: () => { roomShellOpen.value = true } },
    { id: 'act:edge-panel', kind: 'action', label: '打开边缘面板', keywords: 'edge panel 边缘 相邻 房间 adjacent 导航', hint: '相邻房', run: () => { panelVisible.value = true } },
    { id: 'act:home', kind: 'action', label: '回到首页', keywords: 'home 首页 心流', hint: '/', run: () => safePush(router, '/') },
  ]
  return [...actions, ...rooms, ...pages]
})

function onCommandSelect(item: CommandItem) {
  cmdOpen.value = false
  item.run()
}

function onCommandKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault()
    cmdOpen.value = !cmdOpen.value
  }
}
onMounted(() => document.addEventListener('keydown', onCommandKeydown))
onUnmounted(() => document.removeEventListener('keydown', onCommandKeydown))

// ---- 外观设置（侧栏宽度/玻璃等驱动壳层；画布控制已移交 FloatingNavBar 内部）----
const {
  sidebarWidth,
  sidebarGlass,
  sidebarBgMode,
  sidebarDefaultCollapsed,
  sidebarDensity,
  sidebarBorderEnabled,
  sidebarBorderTone,
  sidebarBorderWidth,
  sidebarBorderRadius,
  edgeBarAlpha,
  autoHideDelay,
  immersiveHint,
  immersiveHintShown,
  setImmersiveHintShown,
  navMode,
  sidebarCollapsed,
  setSidebarCollapsed,
  sidebarCollapseMode,
  tileLiteMode,
} = useAppearance()

// 导航布局模式：floating（悬浮双浮岛）/ docked（桌面端上下固定栏），由 navMode 直接驱动模板

// ---- 界面自动隐藏（沉浸模式）----
// chromeHidden 驱动壳层显隐（底栏 + 浮岛等沉浸元素）。
// 侧边浮动窗的「无操作自动吸附最近边框并隐藏」由独立的 sidebarAutoHidden 控制
// （侧栏显示时全局无操作超时 → 吸附边框滑出完全隐藏；对侧栏操作 → 原位置出现），
// 与 chromeHidden 解耦、互不打架。
const { chromeHidden, sidebarAutoHidden, autoHideChrome, immersiveTimer, poke, pokeSidebar, setSidebarPinned, initChromeAutoHide } =
  useChromeAutoHide()
// 悬浮侧栏：自由位置（持久化） + 收缩时贴附的最近边（持久化）
const { sidebarFloatEdge, setSidebarFloatEdge, sidebarFloatPos, setSidebarFloatPos } =
  useAppearance()
// 设置里重新开启自动隐藏时，立即重启空闲计时（否则需等下次活动才生效）
watch(autoHideChrome, (on) => { if (on) poke() })
// 空闲时长变更时，若界面当前可见则重启计时，使新时长即时生效（隐藏态不强行唤醒）
watch(autoHideDelay, () => { if (!chromeHidden.value) poke() })

// 沉浸首次提示：第一次进入沉浸（含「启动即沉浸」初始态）时，给一次信息性 toast 告知如何唤出导航。
// - 排除常驻沉浸（immersiveTimer）：那是用户主动进的专注模式，无需提示。
// - 一次性：shown 持久化，看过即永不再弹；用户可在设置关 immersiveHint，关闭后不再弹也不写 shown。
// - immediate：启动即沉浸（sidebarDefaultCollapsed）时 chromeHidden 初始即为 true，没有 false→true 转换，
//   必须 immediate 才能覆盖；flush:post + nextTick 保证 ToastContainer 已挂载。
watch(chromeHidden, (hidden) => {
  if (hidden && !immersiveTimer.value && autoHideChrome.value && immersiveHint.value && !immersiveHintShown.value) {
    setImmersiveHintShown(true)
    nextTick(() => showToast('界面已进入沉浸 · 移动鼠标或触摸即可唤出导航（设置中可关闭自动隐藏）', 'info'))
  }
}, { immediate: true, flush: 'post' })

// ---- 侧边栏自定义：派生 CSS 变量注入壳层（超级自定义 · 侧边栏子组） ----
// 宽度 / 毛玻璃通透度 / 背景模式 / 项目组密度 统一映射为 :root 级自定义属性，
// 由壳层与各断点样式消费，避免散落硬编码。
const SIDEBAR_DENSITY: Record<string, { py: string; font: string; gp: string }> = {
  compact: { py: '7px', font: '12px', gp: '10px' },
  standard: { py: '9px', font: '13px', gp: '14px' },
  relaxed: { py: '12px', font: '14px', gp: '18px' },
}
// 侧栏边框色调：theme=不注入通道（走 CSS 分态默认 --border-light / --glass-clear-rim，即现状）
// 其余为固定色相，注入到 --sidebar-border-color 供 border 与光条共用。
const SIDEBAR_BORDER_TONES: Record<string, string> = {
  theme: '',
  accent: 'rgba(var(--accent-rgb), 0.35)',
  gold: 'rgba(212, 165, 116, 0.45)',
  jade: 'rgba(124, 204, 160, 0.42)',
  frost: 'rgba(230, 235, 245, 0.42)',
}
const shellStyle = computed<Record<string, string>>(() => {
  const density = SIDEBAR_DENSITY[sidebarDensity.value] ?? SIDEBAR_DENSITY.standard
  const mode = sidebarBgMode.value
  let blur = 0
  let mul = 1
  if (mode === 'glass') {
    const g = Math.min(100, Math.max(0, sidebarGlass.value)) / 100
    // 净透琉璃：基底透明度由全局主控 --glass-clear-alpha 决定；
    // 侧栏自身的「叠加倍率」滑块只在其上做乘法（100 = 完全跟随主控，越低越透）。
    mul = g
    blur = g * 14
  }
  const style: Record<string, string> = {
    '--sidebar-bg-alpha': '1',
    '--sidebar-blur': `${blur.toFixed(2)}px`,
    '--glass-mul-sidebar': String(mul),
    '--nav-item-py': density.py,
    '--nav-item-font': density.font,
    '--nav-group-py': density.gp,
    // 侧栏边框（超级自定义）：关闭 = border-width:0 + 光条透明（弱化隐藏）。
    // 默认 tone=theme → 不注入 --sidebar-border-color，CSS 走现状分态默认，像素零变化。
    '--sidebar-border-width': `${sidebarBorderEnabled.value ? sidebarBorderWidth.value : 0}px`,
    '--sidebar-corner': `${sidebarBorderRadius.value}px`,
    '--sidebar-rim-opacity': sidebarBorderEnabled.value ? '1' : '0',
    // 顶栏/底栏（移动/平板端）背景不透明度，与侧边栏同级控制
    // 滑块语义为「不透明度」：值越大越实（100% 完全不透明），直接映射为 rgba alpha
    '--edge-bar-alpha': String(Math.min(100, Math.max(0, edgeBarAlpha.value)) / 100),
  }
  // 宽度仅在桌面端生效（平板/移动端侧栏为覆盖层，宽度另由媒体查询控制，避免挤压内容）。
  // 默认侧栏宽(220)走 CSS 流式 clamp(200px,17vw,280px)；仅当用户显式自定义(≠220)时才用固定 px 覆盖。
  if (isDesktop.value && sidebarWidth.value !== 220) {
    style['--sidebar-w'] = `${sidebarWidth.value}px`
  }
  const toneColor = SIDEBAR_BORDER_TONES[sidebarBorderTone.value]
  if (toneColor) {
    style['--sidebar-border-color'] = toneColor
    // 固定色调：右缘光条与边框同色系（theme 时不注入，光条回落现状强调色渐变）
    style['--sidebar-rim-color'] = toneColor
    style['--sidebar-rim-color-mid'] = toneColor
  }
  return style
})

// ---- 悬浮侧栏：拖动 + 松手吸附最近边 + 无操作自动隐藏（独立 sidebarAutoHidden） ----
// 仅桌面端启用自由悬浮拖动；平板/移动端沿用覆盖式抽屉（不拖）。
// 交互：
//  - ≡ 调出/隐藏 → sidebarCollapsed（collapsed=true 用户主动隐藏）
//  - 显示后全局无操作超时 → sidebarAutoHidden=true → 吸附最近边框滑出并完全隐藏
//  - 对侧栏操作（pointerdown / 全局活动）→ pokeSidebar() 唤醒 → 在原位置出现
const navBarEl = ref<HTMLElement | null>(null)
const sidebarDragging = ref(false)
const dragPos = ref<{ x: number; y: number } | null>(null)
let dragStart: { sx: number; sy: number; ox: number; oy: number } | null = null

/** 浮动定位：
 *  - 拖动中：内联 left/top 跟随指针（禁过渡）
 *  - 常态（有自由位置）：内联 left/top 停在任意位置
 *  - 从未拖动/已吸附（pos 为 null）：交 CSS float-edge-* 类定位（严丝合缝贴边）
 *  - 隐藏态（用户 ≡ 收起 或 无操作超时）：就近滑出 + 完全淡出 */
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
  if (isMobileOrTablet.value) {
    const hidden = sidebarCollapsed.value || appearance.value === 'hidden'
    return {
      opacity: hidden ? '0' : '1',
      pointerEvents: hidden ? 'none' : 'auto',
      transition: 'transform calc(var(--hf-motion-xl) + calc(var(--hf-motion-xs) - 50ms)) ease, opacity calc(var(--hf-motion-xl) + calc(var(--hf-motion-xs) - 50ms)) ease',
    }
  }
  // 常态定位（先算好，隐藏时在其上叠加滑出，不重设 left/top 以免破坏吸附居中）
  let normal: Record<string, string>
  if (sidebarFloatPos.value) {
    // 有自由坐标：内联 left/top 停任意位置。
    // 关键：覆盖 float-edge-left/right 类的 top:50%+translateY(-50%) 居中，
    // 以及 float-edge-top/bottom 的 left:50%+translateX(-50%) 居中，
    // 否则单边吸附时用户拖动的自由轴会被 CSS 强制拉回居中（「归位中间」的根源）。
    normal = {
      left: `${sidebarFloatPos.value.x}px`,
      top: `${sidebarFloatPos.value.y}px`,
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
    }
  } else {
    // pos 为 null（吸附态或从未拖动）：交给 CSS float-edge-* 类定位（严丝合缝贴边）
    normal = {}
  }
  const edge = sidebarFloatEdge.value || 'left'
  // 各吸附边的「滑出」位移（与 CSS .nav-bar.float-edge-*.collapsed 合并居中偏移一致），
  // 以及「显示」位移（与 CSS .nav-bar.float-edge-* 居中偏移一致）。
  // 用查表而非运行时拼字符串，确保与 CSS 完全对齐、不出错。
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
  // 隐藏态（用户主动收起 sidebarCollapsed 或 无操作超时 appearance==='hidden'）：就近滑出 + 完全淡出。
  // 内联收起 transform 必须覆盖 CSS .nav-bar.float-edge-*.collapsed 类（内联优先级高于类），
  // 否则用户点 ≡ 收起侧栏时显示态内联 transform 会盖掉收起位移，侧栏收不起来。
  if (sidebarCollapsed.value || appearance.value === 'hidden') {
    return {
      ...normal,
      transform: slideOut[edge] ?? 'translateX(-110%)',
      opacity: '0',
      pointerEvents: 'none',
      transition: 'transform var(--hf-motion-2xl) ease, opacity var(--hf-motion-2xl) ease',
    }
  }
  // 显示态【必须】携带与 CSS float-edge-* 一致的居中 transform + opacity/pe/transition 内联值。
  // 否则「隐藏内联 → 显示回退 CSS 类」会因内联 transform 被移除而触发过渡冻结
  // （transition 卡在 0% 不前进），表现为点 ≡ 后侧栏逻辑已展开却仍停在屏外/透明，
  // 房间链接落在屏外 → 点击不跳转。两条内联 transform 互切，过渡稳定可靠。
  return {
    ...normal,
    // 关键：有自由坐标时 normal.top 已是精确像素值，必须用 normal.transform（'none'）；
    // 若叠加 showAt[edge] 的 translateY(-50%)（left/right 居中值），侧栏会整体上移半个身位，
    // 拖放贴边后只剩上半截可见（真机实测 rect.y=-256 / 高544）。
    // 仅当无坐标（pos=null、完全交 CSS float-edge-* 定位）时才需要 showAt 与 CSS 居中值对齐，
    // 保障「隐藏内联 → 显示」两态均有内联 transform、不触发过渡冻结。
    transform: sidebarFloatPos.value ? (normal.transform ?? 'none') : (showAt[edge] ?? 'none'),
    opacity: '1',
    pointerEvents: 'auto',
    transition: 'transform var(--hf-motion-2xl) ease, opacity var(--hf-motion-2xl) ease',
  }
})

let pendingDragTimer: number | null = null
let pendingDragStart: { x: number; y: number } | null = null

function onNavBarPointerDown(e: PointerEvent): void {
  if (sidebarCollapsed.value) return // 用户主动收起态不拖
  const t = e.target as HTMLElement
  // 房间列表（.nav-scroll）整体可抓来拖动侧栏；仅链接/按钮/输入/抽屉关闭钮不触发拖动
  // （房间项自身的「长按重排」由 NavTreeNode 接管，重排进行中 onDragMove 会放弃侧栏拖动）
  // 文字容器（品牌标题 .brand-text、分组头标签 .nav-group-head）有自己的点击语义
  // （跳房 / 展开分组），不可作为侧栏拖柄，否则「点文字就拖整条侧栏」；
  // 仅品牌图标（.brand-emblem）、列表空白区可拖。
  if (t.closest('a, button, input, textarea, .nav-drawer-close, .brand-text, .nav-group-head')) return
  // 桌面鼠标：按下即拖（与桌面一致）；触摸：长按 350ms 才进拖动，
  // 先滑动=滚动房间列表，按住再拖=移动侧栏，避免手势冲突抢占列表触摸滑动。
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

// ---- 侧边栏显式位置按键（贴左 / 贴右 / 自由 / 复位）----
// 盘活已存在但无 UI 入口的 setSidebarFloatEdge：拖拽松手会自动写该状态，
// 但用户此前只能靠拖，无一键切换。按钮为原生 <button>，已被 onNavBarPointerDown
// 守卫排除，不会误触发侧栏拖动。
function sidebarEdgeActive(edge: string): boolean {
  return sidebarFloatEdge.value === edge
}
function setSidebarEdge(edge: string): void {
  setSidebarFloatEdge(edge)
  setSidebarFloatPos(null)
}
function setSidebarFree(): void {
  // 进入自由态：把当前屏幕位置固化为自由坐标，侧栏停在原地、随后可拖到任意处
  const el = navBarEl.value
  if (el) {
    const r = el.getBoundingClientRect()
    setSidebarFloatPos({ x: Math.round(r.left), y: Math.round(r.top) })
  }
  setSidebarFloatEdge('free')
}
function resetSidebarPos(): void {
  // 复位：回到默认左侧吸附、清除自由坐标
  setSidebarFloatEdge('left')
  setSidebarFloatPos(null)
}

function cleanupPendingDrag(): void {
  if (pendingDragTimer !== null) {
    clearTimeout(pendingDragTimer)
    pendingDragTimer = null
  }
  pendingDragStart = null
}

function beginSidebarDrag(e: PointerEvent): void {
  // 对侧栏操作（点按/拖拽）→ pokeSidebar 唤醒无操作隐藏，侧栏立即在
  // 「原位置」（sidebarFloatPos 拖动位置）出现、不回边框隐藏，随后可拖。
  pokeSidebar()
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
  // 房间重排进行中：放弃侧栏拖动，避免「既移侧栏又重排」的手势冲突
  if (navReorder.active) {
    cancelSidebarDrag()
    return
  }
  if (!dragStart || !navBarEl.value) return
  const rect = navBarEl.value.getBoundingClientRect()
  let nx = dragStart.ox + (e.clientX - dragStart.sx)
  let ny = dragStart.oy + (e.clientY - dragStart.sy)
  // 钳制：横向保证侧栏至少有一个 keep 区域留在视口内；
  // 纵向允许侧栏向上溢出（top 可为负，避免比视口高的侧栏底部永远误触吸附），
  // 但不允许向下溢出超过 keep（保证底部可抓取）。
  // 配合「≤24px 才吸附」的判定：自由放置中部时顶/底都不进阈值 → 停任意位置，不再退化贴边。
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
  const pos = dragPos.value // 指针跟手的真实坐标（不受 CSS 类污染）
  sidebarDragging.value = false
  dragStart = null
  dragPos.value = null
  if (!el || !pos) return
  const rect = el.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  // 关键：吸附判定基于「拖动末帧跟手坐标 pos」而非 getBoundingClientRect()——
  // 后者在松手瞬间仍挂着旧 float-edge-* 类（如 left:0/top:50%），会读出被 CSS 拉偏的位置，
  // 导致「一松手自动回缩左上角」。pos 是纯指针位置，干净可靠。
  const left = pos.x
  const top = pos.y
  const right = left + rect.width
  const bottom = top + rect.height
  // 四边各自到视口对应边的真实距离（基于指针跟手坐标 pos，不受 CSS 类污染）
  const distLeft = left
  const distRight = vw - right
  const distTop = top
  const distBottom = vh - bottom
  // 窄屏（手机/平板）：保持覆盖抽屉模型。松手吸附到最近水平边（左/右）并清除自由浮动坐标，
  // 使抽屉收起（translateX(-110%)）仍可正常隐藏，避免拖动后变浮动面板卡死无法收起。
  if (isMobileOrTablet.value) {
    setSidebarFloatEdge(distLeft <= distRight ? 'left' : 'right')
    setSidebarFloatPos(null)
    return
  }
  // 吸附阈值：窗体任意边距视口该边 ≤ 24px 即判定为「贴该边」。
  // 但当侧栏在该方向尺寸 ≥ 视口尺寸时，该方向无法自由放置（必然溢出），
  // 此时不吸附该方向，避免「侧栏太高 → 底部永远进阈值 → 拖到中部也强制贴边」的退化。
  // 这样矮视口下垂直方向自由拖、仅水平吸附；宽视口下四角/单边均正常工作。
  const SNAP = 24
  const vTooShort = rect.height >= vh - SNAP * 2 // 垂直空间不足以自由放置
  const hTooShort = rect.width >= vw - SNAP * 2 // 水平空间不足以自由放置
  const snapL = !hTooShort && distLeft <= SNAP
  const snapR = !hTooShort && distRight <= SNAP
  const snapT = !vTooShort && distTop <= SNAP
  const snapB = !vTooShort && distBottom <= SNAP
  const hEdge = snapL ? 'left' : snapR ? 'right' : '' // 水平贴边（左/右）
  const vEdge = snapT ? 'top' : snapB ? 'bottom' : ''   // 垂直贴边（上/下）
  const edge =
    hEdge && vEdge ? `${vEdge.charAt(0)}${hEdge.charAt(0)}` : // 角落：tl / tr / bl / br（垂直边首字母+水平边首字母）
    hEdge ? hEdge :                                            // 仅水平贴边：left / right（y 自由）
    vEdge ? vEdge :                                            // 仅垂直贴边：top / bottom（x 自由）
    'free'                                                     // 都不贴：自由放置任意位置
  setSidebarFloatEdge(edge)
  // 落档决策 + 坐标存储：
  //  - 四角（hEdge && vEdge）：交 CSS float-edge-tl/tr/bl/br 严丝合缝贴角，清坐标。
  //  - 仅单边（左/右/顶/底）：保留用户拖动的「自由轴」坐标（贴左时 y 自由、贴顶时 x 自由），
  //    只把吸附轴钉到视口边（left=0 / right=0 / top=0 / bottom=0），绝不用 CSS 居中覆盖用户位置。
  //  - 都不贴（free）：存完整坐标，任意位置停。
  if (hEdge && vEdge) {
    // 四角：完全交 CSS 定位
    setSidebarFloatPos(null)
  } else if (hEdge) {
    // 仅贴左/右：y 保留用户拖动位置（自由），x 钉到边
    const x = hEdge === 'left' ? 0 : vw - rect.width
    setSidebarFloatPos({ x: Math.round(x), y: Math.round(top) })
  } else if (vEdge) {
    // 仅贴顶/底：x 保留用户拖动位置（自由），y 钉到边
    const y = vEdge === 'top' ? 0 : vh - rect.height
    setSidebarFloatPos({ x: Math.round(left), y: Math.round(y) })
  } else {
    // free：完整坐标任意停
    setSidebarFloatPos({ x: Math.round(left), y: Math.round(top) })
  }
}
const breathingRef = ref<InstanceType<typeof BreathingLayer> | null>(null)
// 路由顶部加载条实例（接线孤儿 RouteProgress：组件已完工但此前从未挂载）
const routeProgressRef = ref<InstanceType<typeof RouteProgress> | null>(null)

const sanctuaryBreathProgress = ref(0)
// 对接呼吸层真实节律：安全岛激活时全局呼吸层被暂停，此处复用同一引擎暴露的
// --br-cycle-ms（已含 ui:breathing-speed 软效果缩放）驱动余弦平滑呼吸相位。
// 仅在安全岛激活时运行 RAF，避免常驻重渲染（性能守卫同原模拟）。
interface BreathingExposed {
  br: { phase: { value: { styleVars: Record<string, string> } } }
}
let breathRaf: number | null = null
let breathStart = 0

function breathCycleMs(): number {
  const engine = breathingRef.value as unknown as BreathingExposed | null
  const raw = engine?.br.phase.value.styleVars['--br-cycle-ms']
  const ms = raw ? parseInt(raw, 10) : 0
  return ms > 0 ? ms : 8000
}

function breathFrame(now: number) {
  if (!breathStart) breathStart = now
  const cycle = breathCycleMs()
  const t = (now - breathStart) % cycle
  // 0→1→0 平滑呼吸（与呼吸层 ease-in-out 关键帧同构：calm→peak→calm）
  sanctuaryBreathProgress.value = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / cycle)
  breathRaf = requestAnimationFrame(breathFrame)
}

function startBreathSim() {
  if (breathRaf != null) return
  breathStart = 0
  breathRaf = requestAnimationFrame(breathFrame)
}

function stopBreathSim() {
  if (breathRaf != null) {
    cancelAnimationFrame(breathRaf)
    breathRaf = null
  }
  breathStart = 0
  sanctuaryBreathProgress.value = 0
}

const { isSanctuaryActive } = useRuntimeState()
watch(isSanctuaryActive, (active) => {
  if (active) startBreathSim()
  else stopBreathSim()
})
// P2 感知层订阅取消句柄
let perceptionUnsub: (() => void) | null = null
// INCR-604：Rust 侧窗口焦点变化事件订阅取消句柄
let windowFocusUnsub: (() => void) | null = null

// 引力场画布：按路由映射背景强度。
// - 首页（'/'）全强度 1：粒子与连线全开；
// - 安全岛（'/sanctuary'）0：画布近透明、粒子最少，营造静谧（呼吸循环由 Sanctuary 暂停）；
// - 其余路由 0.35：弱化到环境级（粒子数、连线、帧率、透明度随 intensity 缩放，语义不变）。
const $router = useRouter()
const route = useRoute()
const canvasIntensity = computed(() => {
  const path = $router.currentRoute.value.path
  if (path === '/') return 1
  if (path === '/sanctuary') return 0
  return 0.35
})

// ---- 插件化房子：插件贡献房间的引导注册（方案 A MVP） ----
// boot 时初始化插件清单 → 注册内置插件房间组件加载器 → 把已启用插件的贡献房间
// 同步进房间图覆盖层与路由表（侧栏/星盘/邻接导航可见、可直达）；
// 插件启停变化时自动对齐（插件管理器停用 → 房间即刻从导航与路由消失）。
const pluginBridge = usePlugin()
pluginBridge.init?.()
registerCorePluginRooms()
syncPluginRooms($router)
watch(
  () => pluginBridge.plugins.value.map(p => p.manifest.meta.id + ':' + p.enabled).join('|'),
  () => syncPluginRooms($router),
)
// 深链直达修正：插件房路由在挂载后注册，而初始导航早于注册完成——
// 直接以插件房 URL 打开/刷新会匹配为空（导航停留在 START_LOCATION）。
// 注册完成后用地址栏 hash 重解析一次，恢复对插件房的直达渲染。
const bootRoute = $router.currentRoute.value
if (bootRoute.matched.length === 0) {
  const target = window.location.hash.replace(/^#/, '') || '/'
  void $router.replace(target)
}

// ---- 全局自定义背景（画布之下，跨路由持久化） ----
const configBridge = useConfig()
const { config: appConfig } = configBridge

// 三态表面态：3D 正厅时驱动 .nav-bar 自动降级，避免侧栏顶部吸附态压住镜我顾问球（2026-08-26 补）
const configStore = useConfigStore()
const is3dShell = computed(() => configStore.config.worldShell.surfaceState === 'hall-3d')
// ---- 层切换快捷键提示（侧栏提示区；键位用户可在装修工坊自定义，故动态读取而非硬编码 Backquote）----
const SWITCH_KEY_LABELS: Record<string, string> = {
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
}
const switchTriggerKeyLabel = computed(() => {
  const k = configStore.config.worldShell.switchTrigger?.key
  return k ? (SWITCH_KEY_LABELS[k] ?? k) : ''
})
// 模板 :class 已消费 is3dShell；显式 void 让 vue-tsc 视为「已使用」（避免 TS6133 误报）
void is3dShell.value

// 应用品牌图标（app 自身 logo）：侧栏品牌徽标 + 运行时 favicon 同步
const appBrandIcon = computed(() => configStore.config.appBrandIcon ?? null)
watch(appBrandIcon, async (v) => {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link && v && isImageIcon(v)) link.href = v
  // 桌面端：品牌图（图片）热替换窗口标题栏 / 任务栏图标（item3 运行时补全）
  await applyBrandIconToWindow(v)
}, { immediate: true })

// B0 加密存储：启动期若磁盘已加密且内存未解锁，挂起主界面、显示解锁遮罩
const unlockStore = useUnlockStore()
const showUnlock = computed(() => unlockStore.needsUnlock())
// 心流页('/')：幕僚珠珠列顶端居中（与计时珠纵向并存，D4/D5）
const homeCentered = computed(() => route.path === '/')
const appBackground = computed(() => appConfig.background)
function handleAppBackgroundError() {
  configBridge.resetBackgroundMedia()
}

// 边缘面板全局状态
const panelVisible = ref(false)
provide('edgePanelVisible', panelVisible)

// ---- 路由过渡协调 ----
// 路由过渡完成后置为 true，子视图通过 useViewEntrance 注入感知
const routeTransitionDone = ref(false)
provide(ROUTE_TRANSITION_DONE_KEY, routeTransitionDone)

/** 路由过渡动画完成后，通知子视图入场 */
function onAfterRouteEnter() {
  nextTick(() => {
    routeTransitionDone.value = true
  })
}

// ---- 路由加载状态（骨架屏） ----
const currentSkeletonVariant = ref<'home' | 'card-list' | 'list' | 'detail' | 'stats' | 'default'>('default')

/** 路由路径到骨架屏变体的映射 */
const SKELETON_VARIANT_MAP: Record<string, string> = {
  '/': 'home',
  '/home-space': 'card-list',
  '/timeline': 'list',
  '/anchor': 'card-list',
  '/garden': 'card-list',
  '/sanctuary': 'stats',
  '/guard': 'stats',
  '/knowledge': 'card-list',
  '/workhub': 'card-list',
  '/worklog': 'card-list',
  '/study': 'card-list',
  '/dream-nook': 'card-list',
  '/growth-garden': 'card-list',
  '/constitution': 'detail',
  '/material-workshop': 'card-list',
  '/advisors': 'card-list',
  '/bag': 'list',
  '/craft': 'card-list',
  '/reward': 'card-list',
  '/self-reward': 'card-list',
  '/career': 'list',
  '/rest': 'stats',
}

// 通过 router.beforeEach 跟踪路由加载，设置骨架屏变体
$router.beforeEach((to) => {
  currentSkeletonVariant.value = (SKELETON_VARIANT_MAP[to.path] as any) || 'default'
  // 路由切换启动顶部加载条（RouteProgress 已在模板挂载，可选链防初始未绑定）
  routeProgressRef.value?.start()
  return true
})

// 路由落地后收束顶部加载条（与 router/index.ts 既有 afterEach 触觉反馈互不冲突）
$router.afterEach(() => {
  routeProgressRef.value?.finish()
})

// ---- 响应式状态 ----
// 注意：sidebarCollapsed 现由 useAppearance 持久化（ui:sidebar-collapsed），
// 此处不再声明本地 ref，避免与持久化状态脱节（汉堡 ≡ 切换需跨刷新保留）。
// 响应式断点统一走 useBreakpoint()（与设备能力 hasCapability 解耦，T6.1）
const bp = useBreakpoint()
const isMobile = bp.isPhone
const isMobileOrTablet = computed(() => !bp.isDesktop.value)
const isDesktop = bp.isDesktop

// 侧栏收起形态：rail 仅桌面端(≥1024)生效；三态循环的「完全隐藏」子态由 railHidden 记录。
// appearance：expanded(全展开) / rail(窄栏常驻) / hidden(完全隐藏·现状)。
// - hidden 模式：与现状一致，collapsed=滑出隐藏。
// - rail 模式(桌面)：collapsed=窄栏常驻（不滑出）；移动/平板降级为 hidden 保现状。
// - three-state：≡ 在 展开→窄栏→隐藏 间循环。
const railMode = computed(() => sidebarCollapseMode.value !== 'hidden' && !isMobileOrTablet.value)
const railHidden = ref(false)
const appearance = computed<'expanded' | 'rail' | 'hidden'>(() => {
  const collapsed = sidebarCollapsed.value || sidebarAutoHidden.value
  if (!collapsed) return 'expanded'
  if (sidebarCollapseMode.value === 'hidden') return 'hidden'
  if (!railMode.value) return 'hidden'
  if (sidebarCollapseMode.value === 'three-state' && railHidden.value) return 'hidden'
  return 'rail'
})

// 图标栏·悬停浮出标签（rail-flyout）：委托监听，读悬停项 .nav-label 文本，fixed 浮标跟随。
const railFlyout = reactive({ show: false, text: '', top: 0, left: 0 })
function onNavItemEnter(e: MouseEvent) {
  if (sidebarCollapseMode.value !== 'rail-flyout' || appearance.value !== 'rail') return
  const el = (e.target as HTMLElement).closest('.nav-item') as HTMLElement | null
  if (!el) return
  const label = el.querySelector('.nav-label')?.textContent?.trim() || ''
  if (!label) { railFlyout.show = false; return }
  const r = el.getBoundingClientRect()
  railFlyout.text = label
  railFlyout.top = r.top + r.height / 2
  railFlyout.left = r.right + 8
  railFlyout.show = true
}
function onNavItemLeave(e: MouseEvent) {
  const el = (e.target as HTMLElement).closest('.nav-item') as HTMLElement | null
  // 仅在真正离开条目时隐藏，避免子元素间移动闪烁
  if (el && (e.relatedTarget as HTMLElement | null)?.closest?.('.nav-item') === el) return
  railFlyout.show = false
}

// 上一次视口断点（isDesktop 态），用于检测 1024px 边界跃迁
let lastIsDesktop: boolean | null = null

// ① 窗口缩放重锚：侧栏若为自由浮动位置（sidebarFloatPos 有值），钳进视口，
//    避免「缩小窗口后侧栏停在旧像素位置 / 跑出屏幕」。
//    吸附态（pos 为 null，四角/单边吸附）由 CSS float-edge-* 接管，本就不受缩放影响。
let reanchorRaf = 0
function reanchorSidebar() {
  if (!sidebarFloatPos.value) return
  const el = navBarEl.value
  if (!el) return
  const next = clampSidebarFloat(
    sidebarFloatPos.value,
    sidebarFloatEdge.value || 'free',
    { width: el.offsetWidth, height: el.offsetHeight },
    window.innerWidth,
    window.innerHeight,
  )
  if (next.x !== sidebarFloatPos.value.x || next.y !== sidebarFloatPos.value.y) {
    setSidebarFloatPos(next)
  }
}

function onResize() {
  const nowDesktop = window.innerWidth >= 1024
  // 仅在跨过 1024px 断点（桌面 <-> 移动/平板）时重置折叠态：
  // 普通 resize（桌面拖拽窗口、iOS 键盘弹出等不跨断点的宽度变化）不干扰用户手动展开/收起。
  // 首次初始化（lastIsDesktop 为 null）时采用「桌面端启动默认状态」设置（侧栏自定义 · 默认折叠）。
  if (lastIsDesktop === null) {
    setSidebarCollapsed(sidebarDefaultCollapsed.value)
  } else if (lastIsDesktop !== nowDesktop) {
    setSidebarCollapsed(true)
  }
  lastIsDesktop = nowDesktop
  // 缩放重锚（rAF 合帧，规避拖拽缩放时高频写存储）
  if (reanchorRaf) cancelAnimationFrame(reanchorRaf)
  reanchorRaf = requestAnimationFrame(reanchorSidebar)
}

// 汉堡 ≡ 切换侧栏显隐（调出 / 隐藏）：
// - 调出（collapsed → false）：pokeSidebar() 唤醒无操作隐藏，侧栏立即在
//   「原位置」（sidebarFloatPos 拖动位置）可见。
// - 隐藏（collapsed → true）：加 .collapsed 类滑出，用户主动收起。
function onToggleSidebar() {
  // 三态循环：展开 → 窄栏(rail) → 隐藏(hidden) → 展开
  if (sidebarCollapseMode.value === 'three-state') {
    if (!sidebarCollapsed.value) {
      setSidebarCollapsed(true); railHidden.value = false; setSidebarPinned(false)
    } else if (!railHidden.value) {
      railHidden.value = true
    } else {
      setSidebarCollapsed(false); railHidden.value = false; setSidebarPinned(true); poke(); pokeSidebar()
    }
    return
  }
  const next = !sidebarCollapsed.value
  setSidebarCollapsed(next)
  railHidden.value = false
  // 显式展开即 pinned：侧栏保持常驻，直至用户再次收起；同时唤醒沉浸态(chrome)与无操作隐藏，
  // 确保「点 ≡ 展开后」侧栏稳定可见、房间链接可点（不被空闲自动隐藏吞掉点击）。
  setSidebarPinned(!next)
  if (!next) { poke(); pokeSidebar() }
  else { pokeSidebar() }
}

// 移动/平板端：抽屉为覆盖层，点击其中导航项后自动收起，避免遮挡界面
function closeMobileDrawer() {
  if (isMobileOrTablet.value) { setSidebarCollapsed(true); setSidebarPinned(false) }
}

onMounted(() => {
  window.addEventListener('resize', onResize)
  onResize()

  // 宪法效果引擎初始化（监听规则开关，自动应用产品行为效果）
  // 引擎内部已对各 apply 步骤做隔离兜底；此处再包一层防御，确保其异常不波及后续首屏初始化链。
  try {
    initConstitutionEffect()
  } catch (err) {
    console.error('[宪法引擎] 初始化失败', err)
  }

  // 自动归档调度器：宪法条款 data:auto-archive 启用后按阈值归档闲置条目
  // 默认关闭 → 零动作；启用后首屏后 30s 首检 + 每 24h 周期执行
  initAutoArchiveScheduler()

  // 超级自定义 · 视觉强度初始化（粒子画布 / 环境辉光 / 颗粒 / 微尘 / 背景 各项不透明度）
  initAppearance()

  // 超级自定义 · 统一房间壳层外观初始化（内容内边距写入 :root，全局即时生效）
  applyRoomShellAppearance()

  // 超级自定义 · 设计令牌初始化（统一刻度写入 :root；分组/房间层由 mainStyleVars 作用域注入）
  initDesignTokens()

  // 桌面小组件快照同步：从组件挂载提升为全局启动，
  // 保证离开首页 / 未打开管理页时，安卓原生 widget 与 Tauri 浮窗仍实时刷新。
  // （startWidgetSnapshotSync 有模块级 started 守卫，幂等只启一次）
  startWidgetSnapshotSync()

  // 超级自定义 · 界面自动隐藏（沉浸模式）全局活动监听
  initChromeAutoHide()

  // P2 感知层：采集器已在 main.ts bootstrap 启动；此处订阅并把快照写入感知 store（单一真源）
  const perception = getPerception()
  perceptionUnsub = perception.subscribe((state) => {
    perceptionStore.setEnvironment(state)
  })

  // 全局幕僚顾问初始化（延迟到首帧绘制后，避免阻塞首屏渲染 → 启动提速）
  // resetDaily/checkReturn/onVisit 均为纯谏言逻辑，非首屏渲染所需，放 rAF 后置即可。
  requestAnimationFrame(() => {
    advisor.resetDaily()
    advisor.checkReturn()
    advisor.onVisit(new Date().getHours())
  })

  // 安全岛呼吸模拟：若进入时已处于激活态则启动（watch 只响应后续变化）
  if (isSanctuaryActive.value) {
    startBreathSim()
  }

  // 路由分片空闲预取：消除「首次进入房间」的一次性卡顿
  // （真机实测：首次进入某房间须现场 fetch+解析该分片，阻塞主线程约 270ms；
  //   第二次进入因模块已缓存则平滑，maxGap 由 273ms 降至 7.3ms）。
  // 模块内部串行 + 每片之间让出主线程（requestIdleCallback），且失败静默，
  // 仅作优化，绝不阻塞首屏初始化链。
  void prefetchRooms()

  // 侧栏细节交互：挂载后量一次指示条/边缘渐隐，并监听滚动与尺寸变化
  const sc0 = navScrollRef.value
  if (sc0) sc0.addEventListener('scroll', onNavScroll, { passive: true })
  nextTick(() => {
    measureNav()
    // 首帧后再置 is-ready，避免挂载时指示条从顶部滑入
    requestAnimationFrame(() => { indicatorReady.value = true; measureNav() })
  })
  navScrollRO = new ResizeObserver(() => measureNav())
  if (sc0) navScrollRO.observe(sc0)
  window.addEventListener('resize', measureNav)

  // INCR-604：订阅 Rust 侧 window-focus-change 事件
  // blur 时暂停呼吸动画（省 GPU）/ focus 时恢复——零成本优化
  onWindowFocusChange(({ focused }) => {
    if (focused) {
      if (isSanctuaryActive.value) startBreathSim()
    } else {
      stopBreathSim()
    }
  }).then((unsub) => { windowFocusUnsub = unsub }).catch(() => {})
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  if (navScrollRO) { navScrollRO.disconnect(); navScrollRO = null }
  const scU = navScrollRef.value
  if (scU) scU.removeEventListener('scroll', onNavScroll)
  window.removeEventListener('resize', measureNav)
  if (breathRaf != null) {
    cancelAnimationFrame(breathRaf)
    breathRaf = null
  }
  if (perceptionUnsub) {
    perceptionUnsub()
    perceptionUnsub = null
  }
  // INCR-604：清理 Rust 窗口焦点事件订阅
  if (windowFocusUnsub) {
    windowFocusUnsub()
    windowFocusUnsub = null
  }
})

// ---- 单房间风格覆盖（全局为主 + 单房间可覆盖） ----
// 覆盖仅作用于内容容器 .main-content（不污染侧栏/壳层），随路由切换自动应用。
const roomStyle = useRoomStyle()
const roomStyleVars = computed(() => roomStyle.roomStyleVars(currentRoomId.value))
// 房间主题分区：传统房间（岁时阁等）默认走暖琥珀包，两套并存。
// 优先级：用户手动房间覆盖 > 分区默认 > 全局 :root（合并顺序即优先级，后者覆盖前者）。
const roomPalette = useRoomPalette()
const palettePartitionOn = roomPalette.enabled
const paletteVars = computed(() => roomPalette.paletteVars(currentRoomId.value))
// 设计令牌 · 分组/房间层：合并后的有效刻度注入内容容器（仅当前房间生效，
// 不污染侧栏/壳层；全局层已由 initDesignTokens 写入 :root）。
const designTokenVars = computed(() => roomTokenVars(currentRoomId.value))
// 殿堂「切换动画时长」设置：经 CSS 变量注入页面过渡，使滑块真正生效
// （animations.css 的 .page-fade-* / .light-gate-* 读取该变量）。
const pageTransitionDuration = computed(() => `${configStore.config.transitionDuration}ms`)
const mainStyleVars = computed<Record<string, string>>(() => ({
  ...paletteVars.value,
  ...roomStyleVars.value,
  ...designTokenVars.value,
  '--hf-page-td': pageTransitionDuration.value,
}))
const effectiveBackground = computed<BackgroundMediaConfig>(() => {
  const roomBg = roomStyle.roomBackground(currentRoomId.value)
  const base = appBackground.value
  // per-room 全量背景（preset / gradient / image / video）优先；null = 跟随全局
  if (roomBg) return roomBg
  return base
})

// ---- 房间数据 ----
const currentRoomId = computed(() => nav.currentRoomId.value)

// ---- 真太阳时 · 共享时钟条门控（形态① · 弹性条款默认关闭）----
// ⚠️ 这里用 v-if 提前短路：关闭时连组件都不挂载（而非挂载后自我隐藏），
//    确保「关闭 = 零开销 + 零 DOM」，是弹性条款的正确落法。
const { active: solarClockOn } = useEffect('time:solar-clock')

// ---- 侧栏细节交互：激活项滑动指示条 + 列表边缘渐隐 ----
const navScrollRef = ref<HTMLElement | null>(null)
const indicatorY = ref(0)
const indicatorH = ref(0)
const indicatorX = ref(0)
const indicatorVisible = ref(false)
const indicatorReady = ref(false)
const indicatorStyle = computed(() => ({
  transform: `translateY(${indicatorY.value}px)`,
  height: `${indicatorH.value}px`,
  left: `${indicatorX.value}px`,
  opacity: indicatorVisible.value ? 1 : 0,
}))
let navScrollRO: ResizeObserver | null = null
function measureIndicator() {
  const sc = navScrollRef.value
  if (!sc) return
  const active = sc.querySelector('.nav-item.active') as HTMLElement | null
  if (!active) { indicatorVisible.value = false; return }
  // 锚定到 .nav-links（随内容滚动），用内容坐标让指示条与激活项一起滚动，滚动时无需重测
  const links = sc.querySelector('.nav-links') as HTMLElement | null
  const base = (links ?? sc).getBoundingClientRect()
  const ar = active.getBoundingClientRect()
  indicatorX.value = ar.left - base.left
  indicatorY.value = ar.top - base.top
  indicatorH.value = ar.height
  indicatorVisible.value = true
}
function measureScrollFade() {
  const sc = navScrollRef.value
  if (!sc) return
  sc.classList.toggle('can-scroll-up', sc.scrollTop > 2)
  sc.classList.toggle('can-scroll-down', sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2)
}
function measureNav() { measureIndicator(); measureScrollFade() }
function onNavScroll() { measureScrollFade() }
const currentRoom = computed(() => nav.currentRoom.value)
const adjacentIds = computed(() => nav.adjacentRooms.value.map(r => r.id))

// ---- 屏风契约 · 玉珠门厅锚点 ----
// 读取世界壳共享的屏风矩形契约：门厅态（courtyard 或通用门厅）下，
// 把玉珠光球锚定到屏风计时器旁的屏侧玉珠位；其余壳回落默认右下常驻位。
import { screenContract, getEffectiveScreenRect } from './modules/world-shell/screenContract'
const hallAnchor = computed<{ x: number; y: number } | null>(() => {
  if (!screenContract.ready) return null
  const r = getEffectiveScreenRect()
  // 优先取契约内屏侧玉珠位；fallback 矩形自带 jade，缺失时取矩形右侧中点
  const jade = r.jade
  if (jade) return { x: jade.x, y: jade.y }
  return { x: r.x + r.w + 40, y: r.y + r.h / 2 }
})

// ---- 超级自定义 · 收藏式导航（侧栏与底栏统一驱动） ----
const rm = useRoomManager()
const taxonomy = useRoomTaxonomy()

// 未自定义排序时的「自然序」：主链路优先（与现状首屏顺序一致），其余按房间图定义序
// ---- 侧栏全量树 · 按蓝图18空间排布（家为原点 → 主链路 → 世界空间七领域 → 系统边界）----
interface NavNode {
  id: string
  name: string
  icon: string
  /** 超级自定义 · 图标可定制：用户在房间管理器里为该房间选定的图标（字形），为空表示用默认 */
  customIcon?: string | null
  color: string
  path: string
  group: string
  slot?: string
  domain?: string
  children: NavNode[]
}

// 哪些房间需要从"父房间"下作为子节点呈现（更漏、家延伸等）
function childRoomsOf(parentId: string): RoomNode[] {
  return getAllRooms().filter((r) => r.branchFrom === parentId)
}

// 超级自定义 · 用户 pin 覆盖（优先读 pinnedSlot/pinnedDomain，否则沿用 room-graph 默认）
function effSlot(r: RoomNode): RoomSlot {
  const cfg = rm.getRoomConfig(r.id)
  return (cfg?.pinnedSlot as RoomSlot) ?? r.slot
}
function effDomain(r: RoomNode): RoomDomain {
  const cfg = rm.getRoomConfig(r.id)
  return (cfg?.pinnedDomain as RoomDomain) ?? r.domain
}

// 导航可见性：用户在「房间设置 / 房间管理器」隐藏的房间从侧栏移除（home / home-space 为原点，永不隐藏）
function isNavVisible(r: RoomNode): boolean {
  if (r.id === 'home' || r.id === 'home-space') return true
  return rm.getRoomConfig(r.id)?.visible !== false
}

const navTree = computed<NavNode[]>(() => {
  const all = getAllRooms()
  const tree: NavNode[] = []
  // 已入树的房间集合：家子树成员不进桶、桶内分支子空间不 flat 重复出现
  //（修 worklog 七子「挂父下一份 + 桶里 flat 一份」双重显示）
  const displayed = new Set<string>()

  // 1) 家 · 原点（home-space 为根）：branchFrom 链**递归**挂载，还原房间图谱
  //    真实 4 层深度（家延伸 → 其子空间 → 孙空间，如 家→羁绊之厅→幕僚大厅→荣休录）。
  //    用户钉到其他 zone（显式 slot：前院/正堂/后院）的房间离开家子树、归其桶；
  //    不可见房间整支剪除。seen 防分支环（插件房理论可能）。
  const home = all.find((r) => r.id === 'home-space')
  if (home) {
    const buildHomeKids = (parentId: string, seen: Set<string>): NavNode[] =>
      childRoomsOf(parentId)
        .filter((r) => effSlot(r) === undefined && isNavVisible(r) && !seen.has(r.id))
        .sort((a, b) => roomOrder(a.id) - roomOrder(b.id))
        .map((r) => {
          seen.add(r.id)
          displayed.add(r.id)
          return { ...roomToNode(r), children: buildHomeKids(r.id, seen) }
        })
    tree.push({ ...roomToNode(home), children: buildHomeKids('home-space', new Set()) })
  }
  // 心流（引力场）作为家原点旁的入口
  const heart = all.find((r) => r.id === 'home')
  if (heart) tree.push(roomToNode(heart))

  // 2) 其余房间按所选分类体系（taxonomy）聚合重排。
  //    分支子空间通用递归挂载（取代原先仅 worklog 的特例）：父在桶段可见时，
  //    子级挂到父下（可跨桶，如 输出管理 随 数据档案馆 入 system 桶）；
  //    父被用户隐藏/收编不可见时，子级回落本桶 flat，不丢入口。
  const rest = all.filter((r) => r.id !== 'home-space' && r.id !== 'home' && isNavVisible(r) && !displayed.has(r.id))
  const restSet = new Set(rest.map((r) => r.id))
  const kidsOf = new Map<string, RoomNode[]>()
  const roots: RoomNode[] = []
  for (const r of rest) {
    const p = r.branchFrom
    if (p && restSet.has(p)) {
      const arr = kidsOf.get(p) ?? []
      arr.push(r)
      kidsOf.set(p, arr)
    } else {
      roots.push(r)
    }
  }
  const buildNode = (r: RoomNode): NavNode => {
    displayed.add(r.id)
    const kids = (kidsOf.get(r.id) ?? [])
      .sort((a, b) => roomOrder(a.id) - roomOrder(b.id))
      .map(buildNode)
    return { ...roomToNode(r), children: kids }
  }
  const buckets = new Map<string, RoomNode[]>()
  for (const r of roots) {
    const key = dimKey(r)
    const arr = buckets.get(key) ?? []
    arr.push(r)
    buckets.set(key, arr)
  }
  // 分组头集合 = 维度全集 ∪ 实际有房间的桶。
  // 关键修复：空桶同样生成分组头（带「空 · 拖到此处」占位），保证：
  //   · 把某组房间全移走后，源组头仍在 → 还能把房间拖回去（此前源组头消失即永久移不回）；
  //   · 新建的自定义分组（roomIds: []）立刻可见、且是有效拖拽落点。
  const groupKeys = collectTaxonomyKeys(
    taxonomy.selectedTaxonomy.value,
    buckets.keys(),
    taxonomy.customGroups.value.map((g) => g.id),
  )
  // 应用用户分组头排序覆盖（Item 1：预设/自定义分组可拖动重排）
  const orderedKeys = taxonomy.applyGroupOrderOverride(taxonomy.selectedTaxonomy.value, groupKeys)
  for (const key of orderedKeys) {
    const rooms = (buckets.get(key) ?? []).sort((a, b) => roomOrder(a.id) - roomOrder(b.id))
    tree.push(buildGroupHead(key, rooms.map(buildNode)))
  }

  return tree
})

/** 未应用用户覆盖的分组头默认顺序（供 onReorderGroup 以当前全序为基准重排） */
const defaultGroupKeys = computed<string[]>(() => {
  const rest = getAllRooms().filter((r) => r.id !== 'home-space' && r.id !== 'home' && isNavVisible(r))
  const b = new Map<string, RoomNode[]>()
  for (const r of rest) {
    const k = dimKey(r)
    const a = b.get(k) ?? []
    a.push(r)
    b.set(k, a)
  }
  return collectTaxonomyKeys(
    taxonomy.selectedTaxonomy.value,
    b.keys(),
    taxonomy.customGroups.value.map((g) => g.id),
  )
})

/** 按当前分类体系计算房间的聚合维度 key */
function dimKey(r: RoomNode): string {
  switch (taxonomy.selectedTaxonomy.value) {
    case 'domain':
      // 主链路房间未显式设 domain，归到「时间 · 记忆」
      return effDomain(r) ?? (r.isMainPath ? 'time' : 'system')
    case 'group':
      return r.group
    case 'slot':
      return effSlot(r) ?? r.slot ?? 'screen'
    case 'custom': {
      const gid = taxonomy.groupIdOf(r.id)
      return gid ?? UNGROUPED_KEY
    }
  }
}

/** 按维度 key 构造导航树分组头节点（id 前缀 tax-* 供 onMoveNode 落点判定） */
function buildGroupHead(key: string, children: NavNode[]): NavNode {
  const t = taxonomy.selectedTaxonomy.value
  if (t === 'domain') {
    return { id: `tax-domain-${key}`, name: DOMAIN_LABELS[key as RoomDomain] ?? key, icon: '·', color: '#b89a6a', path: '', group: key, slot: undefined, domain: key, children }
  }
  if (t === 'group') {
    return { id: `tax-group-${key}`, name: GROUP_LABELS[key as RoomGroup] ?? key, icon: '·', color: '#b89a6a', path: '', group: key, slot: undefined, domain: undefined, children }
  }
  if (t === 'slot') {
    return { id: `tax-slot-${key}`, name: SLOT_LABELS[key as RoomSlot] ?? key, icon: '·', color: '#b89a6a', path: '', group: 'world', slot: key, domain: undefined, children }
  }
  // custom（含 roomIds 为空的新建分组：仍生成分组头，作为有效拖拽落点）
  if (key === UNGROUPED_KEY) {
    return { id: 'tax-custom-ungrouped', name: '未分组', icon: '·', color: '#b89a6a', path: '', group: 'world', slot: undefined, domain: undefined, children }
  }
  const g = taxonomy.customGroups.value.find((g) => g.id === key)
  return { id: `tax-custom-${key}`, name: g?.name ?? '未命名分组', icon: '·', color: '#b89a6a', path: '', group: 'world', slot: undefined, domain: undefined, children }
}

/** 房间排序权重（order===0 视为自然序，保持 room-graph 定义序） */
function roomOrder(id: string): number {
  return rm.getRoomConfig(id)?.order ?? 0
}

function roomToNode(r: RoomNode): NavNode {
  const cfg = rm.getRoomConfig(r.id)
  return {
    id: r.id,
    name: cfg?.customName ?? r.name,
    icon: cfg?.customIcon ?? r.icon,
    customIcon: cfg?.customIcon ?? null,
    color: cfg?.customColor ?? r.color,
    path: r.path,
    group: r.group,
    slot: effSlot(r),
    domain: effDomain(r),
    children: [],
  }
}

// 侧栏全量树展开状态。
// 默认展开所有「分类分组头」(tax-*)，让房间立即可见、可拖到别的分组
// （修复：原先仅展开 home-space → 分组全折叠 → 侧栏只渲染分组头、无房间可拖，
//   用户感知为「根本不能移动房间到别的分组」）。用户手动折叠仍生效（watch 仅追加不收回）。
const expandedIds = ref<Set<string>>(
  new Set(['home-space']),
)
function toggleExpand(id: string) {
  const s = new Set(expandedIds.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expandedIds.value = s
}
// 分组展开/收起带动布局位移，动画结束后重测指示条与边缘渐隐
watch(expandedIds, () => { nextTick(measureNav); setTimeout(measureNav, 360) })
// 默认展开分类分组头 + 家原点：挂载即把当前 navTree 中所有 tax-* 头与 home-space
// 加入展开集（仅追加，尊重手动折叠）。家子树还原 4 层后默认展开，结构直接可见。
watch(
  navTree,
  (tree) => {
    const s = new Set(expandedIds.value)
    let changed = false
    for (const n of tree) {
      if ((n.id.startsWith('tax-') || n.id === 'home-space') && !s.has(n.id)) {
        s.add(n.id)
        changed = true
      }
    }
    if (changed) expandedIds.value = s
  },
  { immediate: true },
)

// ---- 超级自定义 · 拖拽落点处理 ----
function findNavNode(nodes: NavNode[], id: string): NavNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n
    const found = findNavNode(n.children, id)
    if (found) return found
  }
  return undefined
}

function onMoveNode(draggedId: string, targetId: string) {
  // 分组头之间拖动 → 重排分组头顺序（预设分组/自定义分组通用，Item 1）
  if (draggedId.startsWith('tax-') && targetId.startsWith('tax-')) {
    onReorderGroup(draggedId, targetId)
    return
  }
  const target = findNavNode(navTree.value, targetId)
  if (!target || draggedId === target.id) return
  // 拖到分组头（无 path）：改变归属维度
  if (!target.path) {
    if (target.id.startsWith('tax-domain-')) {
      const domain = target.id.slice('tax-domain-'.length) as RoomDomain
      // 仅改领域归属，不动 slot 钉：
      // 原先 rm.setRoomPin(draggedId, null, domain) 会把 pinnedSlot 一并写成 null，
      // 属于「改 A 顺手清掉 B」的破坏性副作用（用户明确要求不改变现有状态），
      // 且房间被拖走后丢失原 slot，再拖回来时行为已变、主观感受「拖不回去」。
      rm.updateRoomConfig(draggedId, { pinnedDomain: domain })
    } else if (target.id.startsWith('tax-slot-')) {
      const slot = target.id.slice('tax-slot-'.length) as RoomSlot
      rm.updateRoomConfig(draggedId, { pinnedSlot: slot }) // 保留 domain 钉
    } else if (target.id.startsWith('tax-custom-')) {
      const gid = target.id.slice('tax-custom-'.length)
      if (gid === 'ungrouped') taxonomy.removeRoomFromGroups(draggedId)
      else taxonomy.addRoomToGroup(gid, draggedId)
    }
    // tax-group-* 为只读聚合视图（group 是 room-graph 常量不可写），不触发归属变更
    // 展开目标组，让用户看到结果
    const s = new Set(expandedIds.value)
    s.add(target.id)
    expandedIds.value = s
    return
  }
  // 拖到房间项（有 path）：同组内排序 + 归属对齐到目标房间的大区/分组
  rm.reorderWithinGroup(draggedId, target.id)
  if (target.domain) rm.updateRoomConfig(draggedId, { pinnedDomain: target.domain as RoomDomain })
  if (target.slot) rm.updateRoomConfig(draggedId, { pinnedSlot: target.slot as RoomSlot })
  if (taxonomy.selectedTaxonomy.value === 'custom' && target.id) {
    const gid = taxonomy.groupIdOf(target.id)
    if (gid) taxonomy.addRoomToGroup(gid, draggedId)
  }
}

/** 从分组头 id 剥出维度 key（去掉 tax-<体系>- 前缀） */
function stripGroupKey(id: string): string {
  if (id.startsWith('tax-domain-')) return id.slice('tax-domain-'.length)
  if (id.startsWith('tax-group-')) return id.slice('tax-group-'.length)
  if (id.startsWith('tax-slot-')) return id.slice('tax-slot-'.length)
  if (id.startsWith('tax-custom-')) return id.slice('tax-custom-'.length)
  return ''
}

/** 重排某分类体系下两个分组头的相对顺序：取当前全序 → 移动 fromKey 到 toKey 位 → 持久化 */
function onReorderGroup(fromId: string, toId: string): void {
  const tax = taxonomy.selectedTaxonomy.value
  const fromKey = stripGroupKey(fromId)
  const toKey = stripGroupKey(toId)
  if (!fromKey || !toKey || fromKey === toKey) return
  const current = taxonomy.applyGroupOrderOverride(tax, defaultGroupKeys.value)
  const f = current.indexOf(fromKey)
  const t = current.indexOf(toKey)
  if (f < 0 || t < 0 || f === t) return
  const copy = current.slice()
  const [moved] = copy.splice(f, 1)
  copy.splice(t, 0, moved)
  taxonomy.setGroupOrder(tax, copy)
}

// ---- 页面过渡动画（光门过渡） ----
const pageTransition = computed(() => {
  if (!nav.lastNavigation.value) return 'page-fade'
  const dir = nav.lastNavigation.value.direction
  if (dir === 'forward') return 'light-gate-forward'
  if (dir === 'backward') return 'light-gate-backward'
  if (dir === 'branch') return 'light-gate-branch'
  if (dir === 'return') return 'light-gate-return'
  return 'page-fade'
})

// 路由切换时重置过渡状态，使新视图等待过渡完成再入场
watch(() => nav.currentRoomId.value, () => {
  routeTransitionDone.value = false
  nextTick(measureNav)
})
</script>

<style>
/* 全局样式已迁移至 assets/design-tokens.css 和 assets/animations.css */

/* W2 浅底根因修复：body 基础文字色继承自 :root 的 --text-primary（深底暖墨），
   而全站大量面板（body/guard/bag/time-corridor 等 200+ 处）不设 color、纯继承该暖墨，
   浅底时 derived var 虽翻转 --text-primary，但 body 的 color 计算值仍停留暖墨白字。
   全量 87 路由门控实测：浅底 WCAG 967→443（元素级净修 507 条）。唯一真回归是 rest
   路由（其根 --text-primary 本就是浅绿墨、背景恒深渐变），已在 Rest.vue 根显式设 color 保护。
   此处只加浅底覆写：深底零匹配、渲染逐字节不变；显式设 color 的元素不受继承影响。 */
[data-bg="light"] body { color: var(--text-primary); }
</style>

<style scoped src="./App.css"></style>