<template>
  <!-- 伪装模式（一本日记 · 默认关）：激活时整棵主壳不渲染，杜绝真实条目文本与计数泄漏到 DOM -->
  <template v-if="!decoyActive">
  <!-- 全局启动锁（静读天下 P3 · 默认关）：独立节点不打断 UnlockGate/app-shell 条件链；
       未配置时组件内部不渲染任何内容，零行为变化 -->
  <AppLockGate :suspended="showUnlock" />
  <UnlockGate v-if="showUnlock" />
  <div v-else-if="!isAuraWindow && !isDesktopWidgetWindow && !isARBubbleWindow && !isDesktopCompanionWindow" class="app-shell" :class="{
        'sidebar-collapsed': appearance === 'hidden',
        'sidebar-rail': appearance === 'rail',
        'rail-flyout': sidebarCollapseMode === 'rail-flyout',
        'rail-expand': sidebarCollapseMode === 'rail-expand',
        'rail-text': sidebarCollapseMode === 'rail-text',
        'rail-three': sidebarCollapseMode === 'three-state',
        'chrome-hidden': chromeHidden, 'immersive-timer': immersiveTimer, 'is-mobile': isMobile, 'docked-mode': navMode === 'docked', 'surface-3d': is3dShell, 'sidebar-glass': sidebarBgMode === 'glass',
        'tile-lite': tileLiteMode !== 'off', 'tile-lite-deep': tileLiteMode === 'performance', 'route-home': currentRoomId === 'home',
        'mobile-drawer-open': isMobileOrTablet && !sidebarCollapsed,
        'has-base-media': hasBaseMedia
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
         不拦截点击（否则 full 态的「N 颗结晶 / 尚未收集到任何结晶」会透到每个内容页造成杂乱）。
         手机端默认不挂载：真机侧栏开合/路由切换时这张纯装饰画布触发 103 次布局、+1214 节点，
         是「点侧栏卡」的根因（瓦片减负开时不卡正因它隐藏了本层）。设置可开回。 -->
    <CanvasRoom v-if="mountAmbientCanvas" :intensity="canvasIntensity" render-mode="ambient" />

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
      ><UiIcon name="close" /></button>

      <div class="nav-brand drag-handle" title="拖动可移动侧栏 · 松手自动吸附最近边">
        <div class="brand-emblem">
          <img v-if="isImageIcon(appBrandIcon)" :src="appBrandIcon ?? ''" alt="品牌图标" class="brand-emblem-img" />
          <template v-else>{{ appBrandIcon || '✦' }}</template>
        </div>
        <div class="brand-text">
          <strong>{{ appBrandName }}</strong>
          <span class="brand-note">{{ appBrandSlogan }}</span>
        </div>
      </div>

      <div class="sidebar-pos" v-if="!isMobileOrTablet" role="group" aria-label="侧边栏位置">
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('left') }" title="贴左" aria-label="贴左" @click="setSidebarEdge('left')"><UiIcon name="pin-left" /></button>
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('right') }" title="贴右" aria-label="贴右" @click="setSidebarEdge('right')"><UiIcon name="pin-right" /></button>
        <button type="button" class="pos-btn hf-press" :class="{ active: sidebarEdgeActive('free') }" title="自由摆放" aria-label="自由摆放" @click="setSidebarFree()"><UiIcon name="free" /></button>
        <button type="button" class="pos-btn hf-press" title="复位" aria-label="复位" @click="resetSidebarPos()"><UiIcon name="reset" /></button>
      </div>

      <div class="style-row">
        <button v-for="p in styleStore.installedPacks" :key="p.id"
          :class="['style-swatch', 'hf-touch-target', 'swatch-ink-' + p.id, {active: styleStore.activeId === p.id}]"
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
          <button class="breadcrumb-home hf-touch-target" @click="nav.goHome" title="返回引力场" aria-label="返回引力场"><UiIcon name="home" /></button>
          <span class="breadcrumb-arrow">›</span>
          <span class="breadcrumb-current">{{ currentRoom.name }}</span>
        </div>
        <div class="breadcrumb-nav">
          <button v-if="nav.previousOnMainPath.value"
            class="breadcrumb-btn hf-touch-target" @click="nav.goPreviousOnMainPath()"
            :title="'← ' + nav.previousOnMainPath.value.name" :aria-label="'上一间：' + nav.previousOnMainPath.value.name"><UiIcon name="previous" /></button>
          <button v-if="nav.nextOnMainPath.value"
            class="breadcrumb-btn hf-touch-target" @click="nav.goNextOnMainPath()"
            :title="nav.nextOnMainPath.value.name + ' →'" :aria-label="'下一间：' + nav.nextOnMainPath.value.name"><UiIcon name="next" /></button>
          <button class="breadcrumb-btn hf-touch-target" @click="nav.goBack()" title="返回上一间" aria-label="返回上一间"><UiIcon name="back" /></button>
        </div>
      </div>

      <div class="nav-filter">
        <input
          v-model="navQuery"
          class="nav-filter-input"
          type="search"
          placeholder="筛选房间…"
          aria-label="筛选房间"
        />
        <button
          v-if="navQuery"
          type="button"
          class="nav-filter-clear"
          aria-label="清空筛选"
          title="清空筛选"
          @click="navQuery = ''"
        ><UiIcon name="close" size="14px" /></button>
      </div>
      <div class="nav-scroll" ref="navScrollRef" @mouseover="onNavItemEnter" @mouseout="onNavItemLeave">
        <!-- 蓝图18空间排布 · 全量导航树（家为原点 → 主链路 → 世界空间七领域 → 系统边界） -->
        <div class="nav-links nav-tree">
          <!-- 激活项滑动指示条：锚定列表内容随滚动同步移动，房间切换/分组展开时垂直+水平滑动（细节交互） -->
          <div class="nav-active-indicator" :class="{ 'is-ready': indicatorReady }" :style="indicatorStyle" aria-hidden="true"></div>
          <NavTreeNode
            v-for="node in visibleNavTree"
            :key="node.id"
            :node="node"
            :depth="0"
            :active-id="currentRoomId"
            :adjacent-ids="adjacentIds"
            :expanded-ids="effectiveExpandedIds"
            :toggle-expand="toggleExpand"
            :draggable="!navFiltering"
            @move-node="onMoveNode"
            @close="closeMobileDrawer"
          />
          <p v-if="navFiltering && !visibleNavTree.length" class="nav-filter-empty">没有匹配的房间</p>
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
           另 SwitchPanel(空间切换面板) + 命令面板动作 + 反引号/长按空白手势。 -->
      <!-- 快捷键提示（命令面板提示可直接点击打开，鼠标/触屏用户无需记快捷键） -->
      <button type="button" class="nav-shortcut-hint nav-shortcut-hint--btn" aria-label="打开命令面板" title="打开命令面板" @click="cmdOpen = true">
        <span class="hint-key">Ctrl+K</span>
        <span class="hint-label">命令面板</span>
      </button>
      <div v-if="switchTriggerKeyLabel" class="nav-shortcut-hint">
        <span class="hint-key">{{ switchTriggerKeyLabel }}</span>
        <span class="hint-label">切换 2D / 3D 视图与氛围壳</span>
      </div>
    </nav>

    <!-- 移动/平板端侧边栏遮罩：点击遮罩区域收起抽屉（仅覆盖式抽屉模式） -->
    <div v-if="isMobileOrTablet && !sidebarCollapsed" class="sidebar-overlay" @click="setSidebarCollapsed(true); setSidebarPinned(false)"></div>

    <!-- 主内容区（就地绑定单房间覆盖的 CSS 变量，不污染侧栏/壳层） -->
    <main ref="mainContentRef" class="main-content" :style="mainStyleVars">
      <!--
        真太阳时 · 共享时钟条（形态① · time:solar-clock）
        挂在此处而非各房间内部 ⇒ **一处改动、全房间生效**，这正是「跨房间联动」的落法。
        默认关闭（宪法 elastic-solar-time 默认 enabled:false）⇒ 关闭时不渲染任何内容，
        界面与改造前逐字节一致。room-name 仅用于读数入时间线时标记来源。
      -->
      <SolarClockBar v-if="solarClockOn" :room-name="currentRoomId" />
      <router-view v-slot="{ Component, route }">
        <transition :name="pageTransition" mode="out-in" appear @after-enter="onAfterRouteEnter" @after-appear="onAfterRouteEnter">
          <component :is="Component" v-if="Component" :key="route.fullPath" />
          <SkeletonLoader v-else :variant="currentSkeletonVariant" />
        </transition>
      </router-view>
      <!-- 房间级锁 · 进入遮罩（INCR-469）：当前房间上锁且本会话未解锁时覆盖全屏 -->
      <RoomLockGate v-if="!showUnlock" :room-id="currentRoomId" />
      <!-- 书架锁（静读天下 P3 · 默认关）：仅阅览殿 + 已配置书架锁时覆盖，与房间锁互不干扰 -->
      <ShelfLockGate v-if="!showUnlock" :room-id="currentRoomId" />
    </main>

    <!-- 全局介质呼吸层 -->
    <BreathingLayer ref="breathingRef" />

    <!-- 边缘面板（全局） -->
    <EdgePanel :visible="panelVisible" @close="panelVisible = false" />

    <!-- 全局 Toast 消息 -->
    <ToastContainer />
    <!-- 全局统一确认框（askConfirm）：替代原生 window.confirm -->
    <ConfirmDialog />
    <!-- 全局统一输入框（askPrompt）：替代原生 window.prompt -->
    <PromptDialog />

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

  <!-- 幕僚球独立置顶窗：desktop-companion 透明窗下仅渲染她本人 -->
  <DesktopCompanionWindowView v-if="isDesktopCompanionWindow" />

  <!-- R5: AR 悬浮标注球 — ar-bubble 透明 80x80 窗下仅渲染小球（不加载完整 SPA 壳） -->
  <div v-if="isARBubbleWindow" class="ar-bubble-overlay">
    <div class="ar-bubble-core"></div>
    <div class="ar-bubble-ring"></div>
  </div>

  <!-- 桌面美化层 AuraLayer：透明常驻浮层 + 多元氛围主题。
       aura 窗（Tauri 透明窗）下主壳经 v-else-if 隐藏，仅渲染此层。 -->
  <AuraLayer />
  </template>
  <DecoyModeOverlay v-else />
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
// 静读天下 P3 · 应用锁（默认关）：未配置时组件内部零渲染，异步加载不进首屏关键包
const AppLockGate = defineAsyncComponent(() => import('./components/AppLockGate.vue'))
const ShelfLockGate = defineAsyncComponent(() => import('./components/ShelfLockGate.vue'))
// 伪装模式（一本日记 · 默认关）：仅 decoyActive 时加载无害界面
const DecoyModeOverlay = defineAsyncComponent(() => import('./components/DecoyModeOverlay.vue'))
import { decoyActive, useDecoyMode } from './modules/reward/decoy-mode'
import { useRoomNavigation } from './composables/useRoomNavigation'
import { suppressNextFourDRouteRedirect } from './modules/canvas/four-d-route-entry'
import { rememberFourDSpaceMode, rememberLegacySpaceMode, isLegacySpaceMode } from './modules/canvas/space-mode'
import { getAllRooms, getRoomByPath, type RoomNode, type RoomGroup, type RoomSlot, type RoomDomain } from './engine/room-graph'
import { getRoomTemplate } from './engine/room-template'
import NavTreeNode from './components/NavTreeNode.vue'
import UiIcon from './components/ui/UiIcon.vue'
import { useRoomManager } from './modules/room-manager'
import { useRoomTaxonomy, DOMAIN_LABELS, GROUP_LABELS, SLOT_LABELS, UNGROUPED_KEY, collectTaxonomyKeys } from './modules/room-taxonomy'
import type { BackgroundMediaConfig } from './types'
// composable 静态导入（触发逻辑小），重组件懒加载，首屏不打包
import { useAstrolabe } from './modules/astrolabe'
import { useLayerSwitch } from './composables/useLayerSwitch'
import { useGlobalFileDrop } from './composables/useGlobalFileDrop'
import { useNativeBookImport } from './modules/reading/use-native-book-import'
import { safePush } from '@/utils/router-safe'
const CommandPalette = defineAsyncComponent(() => import('./components/CommandPalette.vue'))
const RoomAppearancePopover = defineAsyncComponent(() => import('./components/RoomAppearancePopover.vue'))
import type { CommandItem } from './modules/command-palette/types'
import { useAppearance } from './modules/customization/useAppearance'
import { applyAndroidStatusBar } from './modules/customization/android-status-bar'
import { applyAdvisorFloat } from './modules/customization/android-advisor-float'
import { useChromeAutoHide } from './modules/customization/useChromeAutoHide'
import { showToast } from './modules/toast'
import { useBookmarks } from './modules/bookmarks'
import { syncKeeperFromBookmarks } from './modules/bookmarks/keeper'
import { isExternalLinkBlocked } from './engine/compliance-gate'
import { useRoomStyle } from './modules/customization/useRoomStyle'
import { useRoomPalette } from './modules/customization/useRoomPalette'
import { initDesignTokens, roomTokenVars } from './composables/useDesignTokens'
import { applyRoomShellAppearance } from './modules/customization/useRoomShellAppearance'
import { prefetchRooms } from './modules/perf/routePrefetch'
import { applyBrandIconToWindow } from './modules/customization/applyWindowIcon'
import { useRuntimeState } from './resonance/bridges/runtime'
import { useAppBreathSim } from './composables/useAppBreathSim'
import { useAppRouteProgress } from './composables/useAppRouteProgress'
import { useAppSidebarDrag } from './composables/useAppSidebarDrag'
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
const DesktopCompanionWindowView = defineAsyncComponent(() => import('./views/DesktopCompanionWindowView.vue'))
import { useDesktopWidget } from './modules/desktop-widget'
import { useDesktopCompanionWindow } from './modules/desktop-companion/window'
import { startWidgetSnapshotSync } from './modules/desktop-widget/sync'
import ToastContainer from './components/ToastContainer.vue'
import ConfirmDialog from './components/ui/ConfirmDialog.vue'
import PromptDialog from './components/ui/PromptDialog.vue'
import PendingActionsTray from './components/PendingActionsTray.vue'
import SkeletonLoader from './components/SkeletonLoader.vue'
import { initConstitutionEffect } from './engine/constitution-effect'
// INCR-604：监听 Rust 侧窗口焦点变化事件 → blur 时暂停呼吸动画 / focus 时恢复
import { onWindowFocusChange } from './engine/tauri-bridge'
// 幕僚三形态统一 · 主窗监听桌面窗/养成面板 emit 的跳转类指令
import { listenCompanionCommand, commandToRoute } from './modules/companion/cross-window'
import { isCustomBackground } from './modules/settings/use-settings-background'
import { useRoomAtmosphere } from './composables/useRoomAtmosphere'
import { useNightDim } from './composables/useNightDim'
import { useDigitalSabbath } from './composables/useDigitalSabbath'
import { useLongDormancy } from './composables/useLongDormancy'
import { useRustShortcutEvents } from './composables/useRustShortcutEvents'
import { useNotificationScheduler } from './composables/useNotificationScheduler'
import { useEyeCareScheduler, setEyeCareRoom } from './modules/guard/eye-care'
import { initAppearance } from './modules/customization/useAppearance'
import { ROUTE_TRANSITION_DONE_KEY } from './composables/useViewEntrance'
import { useConfig } from './resonance/bridges/config'
import HomeBackgroundMedia from './components/HomeBackgroundMedia.vue'
import { useBackgroundSlideshow } from './modules/background'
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
// 幕僚球独立窗识别：命中时主壳隐藏，仅渲染 DesktopCompanionWindowView
const { isDesktopCompanionWindow, detectDesktopCompanionWindow, showDesktopCompanion, hideDesktopCompanion } = useDesktopCompanionWindow()
void detectDesktopCompanionWindow()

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
// Android 文档“打开方式”/分享文件：原生桥 → 入书架 → 自动打开阅读器
useNativeBookImport()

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
      // 动态路由（含 :id 等参数）不能当字面路径 push，排除出 page 命令；
      // 房间项单独走 room 命令，不受此过滤影响。
      return t && !roomPaths.has(r.path) && !r.path.includes(':')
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
    { id: 'act:switch-view', kind: 'action', label: '切换 2D/3D 视图', keywords: 'switch 2d 3d view 视图 三维 二维 正厅 院落 庭院 房间 切换 屏风 地图 氛围壳', run: () => openLayerSwitch() },
    { id: 'act:settings', kind: 'action', label: '打开设置', keywords: 'settings 设置 偏好 配置', hint: '/settings', run: () => safePush(router, '/settings') },
    { id: 'act:room-shell', kind: 'action', label: '房间外观设置', keywords: 'room shell appearance 房间 外观 统一 壳层 排版 设置', hint: '悬浮窗', run: () => { roomShellOpen.value = true } },
    { id: 'act:edge-panel', kind: 'action', label: '打开边缘面板', keywords: 'edge panel 边缘 相邻 房间 adjacent 导航', hint: '相邻房', run: () => { panelVisible.value = true } },
    { id: 'act:home', kind: 'action', label: '回到首页', keywords: 'home 首页 心流', hint: '/', run: () => safePush(router, '/') },
  ]
  // ---- 房间级上下文命令：当前路由指向某房间时，从模板里抽 checkinQuestions + suggestedEngines ----
  const roomActions: CommandItem[] = []
  const currentRoom = getRoomByPath(route.path)
  if (currentRoom) {
    const tpl = getRoomTemplate(currentRoom.id)
    if (tpl) {
      const prefix = `[${tpl.displayName}]`
      for (let i = 0; i < tpl.checkinQuestions.length; i++) {
        const q = tpl.checkinQuestions[i]
        roomActions.push({
          id: `act:room-checkin:${currentRoom.id}:${i}`,
          kind: 'action',
          label: `${prefix} Check-in：${q}`,
          keywords: `checkin 签到 ${q} ${currentRoom.id} ${tpl.displayName}`,
          hint: currentRoom.path,
          run: () => showToast(`💡 试试回答这个："${q}" — 可以在当前房间写一条笔记`),
        })
      }
      for (const eng of tpl.suggestedEngines) {
        const engLabel: Record<string, string> = {
          'checkin': '签到引擎',
          'focus-score': '专注记分',
          'link': '双链关联',
          'gantt': '甘特规划',
          'streak': '连续记录',
        }
        const label = engLabel[eng] ?? eng
        roomActions.push({
          id: `act:room-engine:${currentRoom.id}:${eng}`,
          kind: 'action',
          label: `${prefix} ▶ 启动 ${label}`,
          keywords: `engine 引擎 ${eng} ${label} ${currentRoom.id}`,
          hint: currentRoom.path,
          run: () => showToast(`⚙️ ${tpl.displayName} 推荐引擎：${label}（${eng}）`),
        })
      }
    }
  }
  // ---- 书签直达（Cmd/Ctrl+K 输入标题/URL/标签，回车直达；受宪法第1条外链闸约束）----
  const bookmarkItems: CommandItem[] = useBookmarks()
    .bookmarks.value.filter((b) => b.status !== 'archived')
    .map((b) => ({
      id: 'bm:' + b.bookmark_id,
      kind: 'bookmark',
      label: b.title || b.url,
      keywords: `${b.url} ${(b.tags || []).join(' ')} ${b.folder || ''}`,
      hint: (() => { try { return new URL(b.url).hostname } catch { return '书签' } })(),
      run: () => {
        if (isExternalLinkBlocked()) {
          showToast('外链已被本地私有闸门阻断', 'error')
          return
        }
        window.open(b.url, '_blank', 'noopener')
      },
    }))
  return [...roomActions, ...actions, ...bookmarkItems, ...rooms, ...pages]
})

function onCommandSelect(item: CommandItem) {
  cmdOpen.value = false
  // 全局搜索结果：优先按 routeName 路由跳转，没有则回退 run()
  if (item.routeName) {
    safePush(router, { name: item.routeName, params: item.routeParams })
    return
  }
  item.run()
}

function onCommandKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault()
    cmdOpen.value = !cmdOpen.value
    return
  }
  // 伪装模式紧急避让（默认关，未启用时零行为变化）
  if (e.altKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
    e.preventDefault()
    useDecoyMode().emergencyExit()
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
  spaceCustomizerShortcut,
  androidStatusBarHidden,
  advisorFloatOn,
  sidebarCollapsed,
  setSidebarCollapsed,
  sidebarCollapseMode,
  tileLiteMode,
  mobileAmbientCanvas,
} = useAppearance()

// 导航布局模式：floating（悬浮双浮岛）/ docked（桌面端上下固定栏），由 navMode 直接驱动模板

// ---- 界面自动隐藏（沉浸模式）----
// chromeHidden 驱动壳层显隐（底栏 + 浮岛等沉浸元素）。
// 侧边浮动窗的「无操作自动吸附最近边框并隐藏」由独立的 sidebarAutoHidden 控制
// （侧栏显示时全局无操作超时 → 吸附边框滑出完全隐藏；对侧栏操作 → 原位置出现），
// 与 chromeHidden 解耦、互不打架。
const { chromeHidden, sidebarAutoHidden, sidebarPinned, autoHideChrome, immersiveTimer, poke, pokeSidebar, setSidebarPinned, initChromeAutoHide } =
  useChromeAutoHide()
// 悬浮侧栏：自由位置（持久化） + 收缩时贴附的最近边（持久化）
const { sidebarFloatEdge, setSidebarFloatEdge, sidebarFloatPos, setSidebarFloatPos } =
  useAppearance()
// 设置里重新开启自动隐藏时，立即重启空闲计时（否则需等下次活动才生效）
watch(autoHideChrome, (on) => { if (on) poke() })
// 空闲时长变更时，若界面当前可见则重启计时，使新时长即时生效（隐藏态不强行唤醒）
watch(autoHideDelay, () => { if (!chromeHidden.value) poke() })

// 安卓系统状态栏：偏好变更即时下发原生；首屏在 onMounted 中再重放一次。
// 非安卓由 applyAndroidStatusBar 内部直接返回，桌面/Web 零副作用。
watch(androidStatusBarHidden, (hidden) => { void applyAndroidStatusBar(hidden) })

// 幕僚悬浮球：偏好变更即时下发原生（开且已授权才启服务，关即停）；首屏 onMounted 重放。
// 用户从系统授权页返回时也会重放，保证「授权后无需再切一次开关」。
// 非安卓由 applyAdvisorFloat 内部直接返回 null，桌面/Web 零副作用。
watch(advisorFloatOn, (on) => {
  void applyAdvisorFloat(on) // Android 原生悬浮球
  // 桌面独立窗：辅助窗内部不再重复唤起，避免自触发
  if (isDesktopWidgetWindow.value || isDesktopCompanionWindow.value) return
  void (on ? showDesktopCompanion() : hideDesktopCompanion())
})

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
// 悬浮侧栏拖动 + 松手吸附 + 定位样式（原内联实现 → composable，逻辑零变化）
// isCompact / appearance 在下方断点块才定义，故以 getter 注入惰性求值，避免 TDZ。
const {
  sidebarDragging,
  navBarFloatStyle,
  onNavBarPointerDown,
  sidebarEdgeActive,
  setSidebarEdge,
  setSidebarFree,
  resetSidebarPos,
} = useAppSidebarDrag(navBarEl, {
  isCollapsed: () => sidebarCollapsed.value,
  isCompact: () => isMobileOrTablet.value,
  appearance: () => appearance.value,
  floatEdge: () => sidebarFloatEdge.value,
  floatPos: () => sidebarFloatPos.value,
  setFloatEdge: setSidebarFloatEdge,
  setFloatPos: setSidebarFloatPos,
  pokeSidebar,
})

const breathingRef = ref<InstanceType<typeof BreathingLayer> | null>(null)
// 路由顶部加载条实例（接线孤儿 RouteProgress：组件已完工但此前从未挂载）
const routeProgressRef = ref<InstanceType<typeof RouteProgress> | null>(null)

// 对接呼吸层真实节律：复用全局呼吸层的 --br-cycle-ms 驱动余弦相位，
// 仅安全岛激活时跑 RAF（原内联模拟已抽为 composable，逻辑零变化）
const { isSanctuaryActive } = useRuntimeState()
const { sanctuaryBreathProgress, startBreathSim, stopBreathSim, disposeBreathSim } = useAppBreathSim(breathingRef, isSanctuaryActive)
// P2 感知层订阅取消句柄
let perceptionUnsub: (() => void) | null = null
// INCR-604：Rust 侧窗口焦点变化事件订阅取消句柄
let windowFocusUnsub: (() => void) | null = null
// 幕僚跨窗指令监听取消句柄（仅主窗注册）
let companionCmdUnsub: (() => void) | null = null

// 引力场画布：按路由映射背景强度。
// - 首页（'/'）全强度 1：粒子与连线全开；
// - 安全岛（'/sanctuary'）0：画布近透明、粒子最少，营造静谧（呼吸循环由 Sanctuary 暂停）；
// - 其余路由 0.35：弱化到环境级（粒子数、连线、帧率、透明度随 intensity 缩放，语义不变）。
const $router = useRouter()
const route = useRoute()
// 护眼排除房间：随路由房间 id 下发当前场景（K24，应用内场景等价，非系统级白名单）
watch(() => route.meta?.roomId, (id) => setEyeCareRoom(typeof id === 'string' ? id : ''), { immediate: true })
// .main-content 是唯一的纵向滚动容器：切换房间/路由时若不复位，新房间会沿用上一个
// 房间的 scrollTop（真机实测：从书架滚到 1354px 再切花房，花房直接从半页开始、顶部标题全跳过）。
const mainContentRef = ref<HTMLElement | null>(null)
function resetMainScroll() {
  const el = mainContentRef.value || document.querySelector<HTMLElement>('.main-content')
  if (el) el.scrollTop = 0
}
watch(() => route.path, () => {
  nextTick(() => {
    resetMainScroll()
    requestAnimationFrame(resetMainScroll)
  })
})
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

// 应用品牌文案：空值/空白回退内置默认值，保持「超级自定义」但默认叙事完整
const DEFAULT_BRAND_NAME = '心流工坊'
const DEFAULT_BRAND_SLOGAN = '深夜食堂 · 灯一直亮着'
const appBrandName = computed(() => configStore.config.appBrandName?.trim() || DEFAULT_BRAND_NAME)
const appBrandSlogan = computed(() => configStore.config.appBrandSlogan?.trim() || DEFAULT_BRAND_SLOGAN)
watch(appBrandName, (v) => { document.title = `${v} · Heartflow` }, { immediate: true })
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

// ---- 路由加载状态（骨架屏变体 + 顶部进度条同步） ----
const { currentSkeletonVariant } = useAppRouteProgress($router, routeProgressRef)

// ---- 响应式状态 ----
// 注意：sidebarCollapsed 现由 useAppearance 持久化（ui:sidebar-collapsed），
// 此处不再声明本地 ref，避免与持久化状态脱节（汉堡 ≡ 切换需跨刷新保留）。
// 响应式断点统一走 useBreakpoint()（与设备能力 hasCapability 解耦，T6.1）
const bp = useBreakpoint()
const isMobile = bp.isPhone
const isMobileOrTablet = computed(() => !bp.isDesktop.value)
const isDesktop = bp.isDesktop
// 手机/平板默认不挂载纯装饰氛围画布（可开回）：消除侧栏开合/路由切换的 103 次布局抖动。
// 桌面端恒挂载，零行为变化。
const mountAmbientCanvas = computed(() => !isMobileOrTablet.value || mobileAmbientCanvas.value)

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
  // 移动/平板端：nav-bar 是覆盖式抽屉，只能通过自身 × 或遮罩关闭；≡ 永远只负责「展开」。
  // 真机实测坑：冷启动/空闲后 sidebarCollapsed=false 但 chrome-hidden 把 nav opacity 压成 0，
  // 旧逻辑按 !sidebarCollapsed 取反 → 第一次点 ≡ 反而把（本来看不见的）侧栏设为 collapsed，
  // 用户看到的就是「点了没反应，要点两次」。以 sidebarPinned 判定抽屉是否真的可见。
  if (isMobileOrTablet.value) {
    const drawerVisible = !sidebarCollapsed.value && sidebarPinned.value
    const nextCollapsed = drawerVisible
    setSidebarCollapsed(nextCollapsed)
    railHidden.value = false
    setSidebarPinned(!nextCollapsed)
    if (!nextCollapsed) { poke(); pokeSidebar() }
    return
  }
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

// 整屏 3D/2D 壳态下用户切到任意 Vue 功能页时先收起壳：
// .shell-hit-layer 全屏 pointer-events:auto，不收起会盖住新页面所有按钮（真机 4D 书签房 → 导入页实测）。
watch(() => route.path, () => {
  if (configStore.config.worldShell.surfaceState !== 'screen') {
    configStore.setSurfaceState('screen')
  }
})

onMounted(() => {
  // 命令面板书签直达需要提前载入书签单例
  const bookmarkStore = useBookmarks()
  bookmarkStore.load()
  // 书签后台保活：启动即把现有清单交给 Rust 调度器（非 Tauri 环境静默跳过）
  void syncKeeperFromBookmarks(bookmarkStore.bookmarks.value)
  // 从 4D 独立页书签房点「导入 / 同步书签」回到 Vue 工作台时，收起可能残留的整屏 3D/2D 壳
  // 并复位 .main-content 旧滚动位置（WebView 会恢复同一 URL 上次的 scrollTop，导致直达引导条滚出首屏）
  if (route.query.legacy === '1' || route.query.intent === 'import') {
    rememberLegacySpaceMode()
    configStore.setSurfaceState('screen')
    nextTick(() => {
      resetMainScroll()
      requestAnimationFrame(resetMainScroll)
    })
  }
  // 从 3D 阅览殿 / 长廊点“← 院落”回来时，自动重新展开 3D 院落（四维时间游标存在 localStorage，回来仍在原地）
  if (route.query.surface === 'hall-3d') {
    rememberFourDSpaceMode()
    configStore.setSurfaceState('hall-3d')
    const q = { ...route.query }
    delete q.surface
    // 抹掉 surface 后的 replace 没有 query，需显式放行一次，避免主路由守卫又把用户送回 4D。
    suppressNextFourDRouteRedirect()
    void router.replace({ path: route.path, query: q })
  } else if (isLegacySpaceMode()) {
    // 用户已明确退出 3D：进入旧版工作台时，不让残留的 3D 壳配置重新盖住页面。
    configStore.setSurfaceState('screen')
  }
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

  // 安卓系统状态栏偏好重放（JS 侧 KV → 原生窗口）；非安卓直接跳过
  void applyAndroidStatusBar(androidStatusBarHidden.value)

  // 幕僚悬浮球偏好重放：冷启动 / 用户从系统授权页返回后，按 KV 决定是否启服务。
  void applyAdvisorFloat(advisorFloatOn.value)

  // 桌面幕僚球独立窗偏好重放（辅助窗内部不重放）
  if (!isDesktopWidgetWindow.value && !isDesktopCompanionWindow.value) {
    void (advisorFloatOn.value ? showDesktopCompanion() : hideDesktopCompanion())
  }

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

  // 幕僚三形态统一 · 主窗监听桌面窗/养成面板 emit 的跳转类指令。
  // 辅助窗（桌面小组件/桌面幕僚窗）不注册，避免自身窗口响应自己的指令。
  if (!isDesktopWidgetWindow.value && !isDesktopCompanionWindow.value) {
    void listenCompanionCommand((p) => {
      // 路由目标统一走 commandToRoute 真源：room 缺省时由真源读模块级 currentSceneId 算下一间
      const currentRoomId = p.key === 'room' ? useRoomAtmosphere().currentSceneId.value : undefined
      const target = commandToRoute(p.key, p.roomId, currentRoomId)
      if (target) void $router.push(target.query ? { path: target.path, query: target.query } : target.path)
    }).then((fn) => { companionCmdUnsub = fn })
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  if (navScrollRO) { navScrollRO.disconnect(); navScrollRO = null }
  const scU = navScrollRef.value
  if (scU) scU.removeEventListener('scroll', onNavScroll)
  window.removeEventListener('resize', measureNav)
  disposeBreathSim()
  if (perceptionUnsub) {
    perceptionUnsub()
    perceptionUnsub = null
  }
  // INCR-604：清理 Rust 窗口焦点事件订阅
  if (companionCmdUnsub) {
    companionCmdUnsub()
    companionCmdUnsub = null
  }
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

const backgroundSlideshow = useBackgroundSlideshow()
// 画布背景层是否真的有可见媒体：自定义背景（image/video/preset/gradient）或随机轮播激活。
// 真机实测用户开着背景轮播时 background.type 仍是 default，但 .app-base-bg 有一张满亮度照片；
// 只按 hf-custom-bg 判断会漏，素页透明底 + 照片透出导致文字不可读。
const hasBaseMedia = computed(() => isCustomBackground(effectiveBackground.value.type) || backgroundSlideshow.active.value)

// ---- 房间数据 ----
const currentRoomId = computed(() => nav.currentRoomId.value)

// 自定义背景激活标记：挂到 <html> 供 .garden-poster 透出壁纸。
// Home 的样图复刻铺了不透明宣纸渐变，会整块盖住 .app-base-bg 的自定义背景；
// 有自定义背景时让样图背景透明（远山装饰保留），default 时保持原样、零行为变化。
// ★ 守红线：判定走 isCustomBackground 单一真源（type !== 'default'），
//   一次覆盖 image/video/preset/gradient 四类，避免 gradient/preset 被整块深遮。
// 零新增 KV：从既有 effectiveBackground 派生，随房间/全局切换自动同步。
// ⚠️ 必须放在 currentRoomId 之后：effectiveBackground 依赖它，immediate watch 会在
//    setup 期同步求值；放在定义前会触发 TDZ（真机探针 currentRoomId before initialization）。
const CUSTOM_BG_HTML_CLASS = 'hf-custom-bg'
watch(
  () => hasBaseMedia.value,
  (on) => {
    if (on) document.documentElement.classList.add(CUSTOM_BG_HTML_CLASS)
    else document.documentElement.classList.remove(CUSTOM_BG_HTML_CLASS)
  },
  { immediate: true },
)
onUnmounted(() => document.documentElement.classList.remove(CUSTOM_BG_HTML_CLASS))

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

  // 超级自定义 · 空间布局直达：被造物工坊收编后无独立房间节点，用户主动加回时
  // 在系统分组后追加一个直达项（默认关 = 零行为变化）。id 用特殊前缀避免与真实房间冲突。
  if (spaceCustomizerShortcut.value) {
    tree.push({
      id: '__shortcut_space_customizer',
      name: '空间布局',
      icon: '🧭',
      color: 'var(--accent)',
      path: '/creation?tab=space-customizer',
      group: 'system',
      children: [],
    })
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

// ---- 侧栏房间筛选（查缺补漏：52 房间深树下快速定位，空查询 = 原树零变化） ----
const navQuery = ref('')
const navQueryTrimmed = computed(() => navQuery.value.trim().toLowerCase())
const navFiltering = computed(() => navQueryTrimmed.value.length > 0)
function filterNavNodes(nodes: NavNode[], q: string): NavNode[] {
  const result: NavNode[] = []
  for (const n of nodes) {
    // 分组自身命中 → 展示整棵子树（如搜「世界」看全组）；否则只保留含命中后代的枝
    if (n.name.toLowerCase().includes(q)) {
      result.push(n)
      continue
    }
    if (n.children.length) {
      const kids = filterNavNodes(n.children, q)
      if (kids.length) result.push({ ...n, children: kids })
    }
  }
  return result
}
const visibleNavTree = computed<NavNode[]>(() =>
  navFiltering.value ? filterNavNodes(navTree.value, navQueryTrimmed.value) : navTree.value,
)
// 筛选时自动展开所有含结果的枝，避免命中房间被折叠藏起来（不改用户原有展开集合）
const effectiveExpandedIds = computed<Set<string>>(() => {
  if (!navFiltering.value) return expandedIds.value
  const set = new Set<string>()
  const walk = (nodes: NavNode[]): void => {
    for (const n of nodes) {
      if (n.children.length) {
        set.add(n.id)
        walk(n.children)
      }
    }
  }
  walk(visibleNavTree.value)
  return set
})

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
  // 筛选态只读：避免把房间拖进被筛选隐藏的分组/错位重排
  if (navFiltering.value) return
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

/* 首页样图复刻（garden-poster）：幕僚小人必须可见、可点、可拖。
   2026-12-22 恢复：此前 poster 把立绘淡到 0.55 并在文末把 img 隐藏换成一枚 ✦ 圆球，
   用户明确反馈「幕僚悬浮窗小人哪去了」。这里去掉淡隐/去色，让立绘以原样显示；
   hover / 键盘聚焦 / 拖动 / 点击对话与拖动定位逻辑均保持不变。 */
html.hf-garden-poster .mirror-self-wrapper {
  opacity: 1;
  filter: none;
  transition: opacity 320ms var(--hf-ease-base, ease), filter 320ms var(--hf-ease-base, ease);
}
/* 交互态浮现：hover 是桌面路径；触屏没有 hover，单击展开流星菜单 / 台词气泡 /
   对话面板时若仍停在 0.55，菜单与气泡会发虚（体感「点了没反应」）。
   MirrorSelf 在 meteorOpen || showDialogue || tapLineShow 时挂 .is-active，
   此处一并浮现到常态——不碰定位与点击/拖动逻辑，静态仍 0.55、沉浸仍由 App.css 归 0。 */
html.hf-garden-poster .mirror-self-wrapper:hover,
html.hf-garden-poster .mirror-self-wrapper:focus-within,
html.hf-garden-poster .mirror-self-wrapper.is-dragging,
html.hf-garden-poster .mirror-self-wrapper.is-active {
  opacity: 1;
  filter: none;
}
/* 手机样图页立绘避让中央三株（2026-12-16 P1）：
   真机量 persona y=148–229 正压中间植株 y=152–329。挪到顶部品牌/stats（y≤58）
   与植株（y≥152）之间的空隙：--column-offset 加大把珠列上移，立绘缩到 44px 高。
   只改 CSS 变量与尺寸，不碰 inline transform 的拖动坐标换算。 */
/* 2026-12-22 恢复：3D 院落整屏接管时不再隐藏全局幕僚小人。
   原规则 `.surface-3d .ms-root { display:none!important }` 直接把用户原设想的
   悬浮窗小人删了；保留它作为全局陪伴入口，3D 房自己的六区标注照常工作。 */

@media (max-width: 639px) {
  html.hf-garden-poster .mirror-self-wrapper {
    --column-offset: 300px;
  }
  /* 手机端基准 30×44（100%），跟随「幕僚小人大小」设置缩放；默认 200% 即 60×88 */
  html.hf-garden-poster .ms-persona {
    width: calc(30px * var(--hf-companion-size, 200) / 100);
    height: calc(44px * var(--hf-companion-size, 200) / 100);
  }
  html.hf-garden-poster .mirror-self .ms-orb {
    width: 40px;
    height: 40px;
  }
}
/* 矮横屏（手机横过来）：宽度过 639 ⇒ 上面竖屏避让不生效，立绘落回默认
   --column-offset:220px + right:32px，真机量 y=-69 直接跑出屏幕顶（滕 2026-12-16 图1）。
   这里重新锚定：left 移到左侧「写小说」株上方空隙，offset 收到 110px 让珠落在 y≈60，
   尺寸同竖屏缩小。与 useBreakpoint.isLandscapeShort 同口径（orientation:landscape + 高≤500）。 */
@media (orientation: landscape) and (max-height: 500px) {
  html.hf-garden-poster .mirror-self-wrapper {
    --column-offset: 110px;
    /* MirrorSelf 用 inline style 写死 left:50%/right:auto 居中，普通声明覆盖不了，
       必须 !important（仅本横屏海报场景，不碰拖动坐标与竖屏契约）。 */
    right: auto !important;
    left: 10% !important;
  }
  html.hf-garden-poster .ms-persona {
    width: calc(30px * var(--hf-companion-size, 200) / 100);
    height: calc(44px * var(--hf-companion-size, 200) / 100);
  }
  html.hf-garden-poster .mirror-self .ms-orb {
    width: 40px;
    height: 40px;
  }
}

/* 种子库闭环面板窄屏布局修复（滕 12-11 图2 反馈）：
   根因在 Home.vue 的 .garden-poster :deep(.gsc) 给了 width:min(280px,34vw)，390px 屏仅 133px，
   而 Panel 的 .gsc-grid 用 minmax(240px,1fr) ⇒ 240px 卡片从 254 溢出到 494（视口 390）104px，
   面板顶被推到 -338 截断。Home.vue 有并发脏不碰，此处在全局层用更高特异性覆盖：
   展开态改为贴视口底部的全宽浮层、两卡单列满宽，避免横向溢出；沉浸条移到统计卡下方避让。
   收起态（visibility:hidden）不变，非 poster 页面零影响。 */
@media (max-width: 639px) {
  html.hf-garden-poster .home .gsc,
  html.hf-garden-poster .home.orb-expanded .gsc,
  html.hf-garden-poster .home .gsc:focus-within {
    /* absolute 的包含块是 .home（实测高约 563px），bottom 会锚到该容器而非视口，
       面板被推到 t48 压住统计卡/沉浸条 ⇒ 改 fixed 锚视口底部。 */
    position: fixed !important;
    left: 12px !important;
    right: 12px !important;
    top: auto !important;
    bottom: clamp(96px, 16vh, 140px) !important;
    width: auto !important;
    max-height: min(58vh, 480px) !important;
    overflow-y: auto !important;
    transform: none !important;
  }
  html.hf-garden-poster .home .gsc .gsc-grid {
    grid-template-columns: 1fr !important;
    gap: 6px !important;
  }
  /* 紧凑化：实测窄屏展开态 scrollHeight 478 > clientHeight 378，需滚一次才看全。
     收紧卡片/条目内边距与行距，把整张浮层压进一屏，减少上下滑动次数。 */
  html.hf-garden-poster .home .gsc { padding: 8px 10px !important; }
  html.hf-garden-poster .home .gsc .gsc-card { padding: 6px 8px !important; }
  html.hf-garden-poster .home .gsc .gsc-card-title { margin-bottom: 3px !important; }
  html.hf-garden-poster .home .gsc .gsc-list { gap: 3px !important; }
  html.hf-garden-poster .home .gsc .gsc-item { padding: 3px 0 !important; }
  html.hf-garden-poster .home .gsc .gsc-note,
  html.hf-garden-poster .home .gsc .gsc-off { margin: 4px 0 !important; }
  /* 沉浸条从 top:14px（压住统计卡 t18-b122）下移到统计卡下方 */
  html.hf-garden-poster .home .immersive-bar {
    top: max(132px, calc(env(safe-area-inset-top, 0px) + 130px)) !important;
  }
  html.hf-garden-poster .home .immersive-bar .immersive-enter,
  html.hf-garden-poster .home .immersive-bar .immersive-mode {
    padding: 6px 14px !important;
  }
}
/* 种子库展开态：面板作为唯一焦点（滕 12-11 真机反馈 A+B）。
   A=三株淡出、计时器从大玉盘缩为右下角收起钮（点击热区随 transform 同步缩小，仍能收起面板）；
   B=面板层级抬升盖住其它浮层，收起钮层级更高保证可点。收起后全部恢复，非展开态零影响。
   Home.vue 并发脏不碰，此处用全局层更高特异性 + !important 覆盖。 */
html.hf-garden-poster .home.orb-expanded .fg {
  opacity: 0 !important;
  pointer-events: none !important;
}
html.hf-garden-poster .home .gsc {
  z-index: calc(var(--hf-z-raised) + 3) !important;
}
/* ★ 2026-12-12 回归修复：原实现用 transform:scale(0.48) 把球缩成收起钮，
   但 transform 会创建包含块，令内部 .orb-controls 的 position:fixed 从「相对视口」
   变成「相对缩小后的球」⇒ 宣纸笺控件面板被压进 91px 小盒、只剩 6px 高且跑出屏幕。
   Home.vue 原防裁切注释的前提（球无 transform）被本规则打破。改为直接缩尺寸，
   不使用 transform，fixed 重新相对视口，面板恢复居中完整显示。 */
html.hf-garden-poster .home.orb-expanded .focus-orb {
  position: fixed !important;
  right: calc(env(safe-area-inset-right, 0px) + 12px) !important;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 12px) !important;
  top: auto !important;
  left: auto !important;
  width: 91px !important;
  height: 91px !important;
  transform: none !important;
  z-index: calc(var(--hf-z-raised) + 5) !important;
}
html.hf-garden-poster .home.orb-expanded .focus-orb .bead-svg {
  width: 91px !important;
  height: 91px !important;
}
html.hf-garden-poster .home.orb-expanded .focus-orb .bead-time {
  font-size: 13px !important;
}

/* ★ 2026-12-12 安卓真机复测：海报下方露出 200+px 深色壳层。
   根因（360×800 移动视口 DOM 实测）：.main-content 高 680px 且带 96px padding-bottom，
   .garden-poster 的 min-height:100% 只算内容盒 ⇒ 只填到 584px，剩余 216px 漏出
   .app-shell 的 --bg-primary 深色。海报模式内容稀疏，不需要给固定底栏预留 padding。 */
html.hf-garden-poster .main-content {
  height: auto !important;
  min-height: 100dvh !important;
  padding-bottom: 0 !important;
}
/* 矮横屏（手机横过来，宽>640 但高≤500）：海报 overlay 把 height:auto 撑成内容全高
   （实测 844×390 下 main-content clientH=1285=scrollH），overflow-y:auto 没有受限高度 ⇒
   scrollTop 始终 0、用户无法下滑，下半截决策台/诗句够不着。恢复 max-height 令其重新成为
   受限滚动容器；与 useBreakpoint.isLandscapeShort / room-adaptive.css §14 同口径。 */
@media (orientation: landscape) and (max-height: 500px) {
  html.hf-garden-poster .main-content {
    max-height: 100dvh !important;
    min-height: 0 !important;
  }
}
html.hf-garden-poster .home.garden-poster {
  min-height: 100dvh !important;
}
/* 展开态收起钮上抬，避免被 Android 三键导航栏切底；非海报页面零影响。 */
html.hf-garden-poster .home.orb-expanded .focus-orb {
  bottom: calc(env(safe-area-inset-bottom, 0px) + 68px) !important;
}
/* 同理抬升两枚悬浮岛，避免底缘压在系统导航栏上。 */
html.hf-garden-poster .bar-cluster {
  bottom: calc(clamp(14px, 2.4vh, 22px) + env(safe-area-inset-bottom, 0px) + 18px) !important;
}
/* 海报内容稀疏，不需要滚动条；安卓 WebView 右侧那条细暗线就是它。 */
html.hf-garden-poster .main-content {
  scrollbar-width: none;
}
html.hf-garden-poster .main-content::-webkit-scrollbar {
  display: none;
}
/* 移动端状态栏是叠在 WebView 上的（edge-to-edge），原来 top:18~20px 的三件套
   被时间/信号压住；整体下让到状态栏之下。桌面宽屏不受影响。 */
@media (max-width: 639px) {
  html.hf-garden-poster .poster-brand,
  html.hf-garden-poster .poster-bloom-count,
  html.hf-garden-poster .poster-stats-slot {
    top: calc(34px + env(safe-area-inset-top, 0px)) !important;
  }
  /* 浮岛遮挡（P1 遗留，2026-12-16 一并修）：海报模式 main-content 满高且 padding:0，
     浮岛 fixed 于 y724-786 压住「记录昨晚睡眠 / 静息心率」按钮。给海报根自身补底部
     留白（背景是它自己的宣纸渐变，不会像 main-content 补 padding 那样露出深色壳层），
     末尾交互区滚到底时落在浮岛上方；非海报页面零影响。 */
  html.hf-garden-poster .home.garden-poster {
    padding-bottom: calc(var(--nav-safe-bottom, 120px) + env(safe-area-inset-bottom, 0px)) !important;
  }
}

/* ============================================================
   2026-12-21 暗夜墨金 · 首页全局收口
   只命中 html.hf-garden-poster（首页 showcase 开启时由 Home watch 挂上），
   其它页面/关 showcase 后零影响。不改组件定位与 inline transform，只换表皮。
   ============================================================ */
/* 用户主题若存的是紫色强调色，会在首页和墨金主屏撞色（顶部两只 Drag 把手发紫就是信号）。
   首页海报态统一收回墨金强调色；主题变量原样保留，退出首页即恢复。 */
html.hf-garden-poster {
  --accent: #d4a574;
  --accent-rgb: 212, 165, 116;
  --accent-text: #e7c493;
}
/* 顶部左右两只拉手（GlobalDropDrawer）：保留功能与 28px 热区，颜色从紫收回极淡金。 */
html.hf-garden-poster .gdd-grip-bar {
  background: linear-gradient(180deg, rgba(212, 165, 116, 0.62) 0%, rgba(212, 165, 116, 0.24) 100%) !important;
  box-shadow: 0 0 10px rgba(212, 165, 116, 0.18) !important;
}
html.hf-garden-poster .gdd-grip:hover .gdd-grip-bar,
html.hf-garden-poster .gdd-grip:focus-visible .gdd-grip-bar {
  background: linear-gradient(180deg, #d4a574 0%, rgba(212, 165, 116, 0.45) 100%) !important;
}
/* 全局 Toast 在首页也收回墨金：原 info 类型吃紫色强调色，弹在暗夜主屏上像外来客。 */
html.hf-garden-poster .toast-item {
  background-image: none !important;
  border-color: rgba(47, 42, 36, 0.12) !important;
  color: #2f2a24 !important;
}
html.hf-garden-poster .toast-item.toast--info {
  background-color: rgba(250, 247, 240, 0.72) !important;
}
html.hf-garden-poster .toast-item .toast-icon {
  color: #a04636 !important;
}
html.hf-garden-poster .toast-item .toast-close {
  color: rgba(47, 42, 36, 0.55) !important;
}
/* 底部浮岛：原「净透琉璃」在暗夜里会泛灰白，改成深墨玻璃 + 金发丝内高光，
   直接匹配新主屏；呼吸扫光/发光层压到很低，避免旧拟物感。 */
html.hf-garden-poster .bar-cluster {
  background: linear-gradient(180deg, rgba(255, 252, 246, 0.68) 0%, rgba(247, 245, 239, 0.78) 100%) !important;
  -webkit-backdrop-filter: blur(24px) saturate(1.25) !important;
  backdrop-filter: blur(24px) saturate(1.25) !important;
  border-color: rgba(47, 42, 36, 0.12) !important;
  box-shadow:
    0 18px 46px rgba(47, 42, 36, 0.18),
    0 2px 10px rgba(47, 42, 36, 0.10),
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 0 -1px 0 rgba(47, 42, 36, 0.06) !important;
}
html.hf-garden-poster .bar-cluster::after {
  opacity: 0 !important;
}
html.hf-garden-poster .bar-sheen-mask {
  opacity: 0.16 !important;
}
html.hf-garden-poster .bar-btn,
html.hf-garden-poster .bar-grip {
  color: rgba(47, 42, 36, 0.72) !important;
}
html.hf-garden-poster .bar-btn:hover,
html.hf-garden-poster .bar-grip:hover {
  color: #a04636 !important;
  background: rgba(196, 106, 90, 0.12) !important;
  border-color: rgba(196, 106, 90, 0.28) !important;
}
html.hf-garden-poster .bar-room-name {
  color: #2f2a24 !important;
}
html.hf-garden-poster .bar-room-icon {
  color: #a04636 !important;
}
html.hf-garden-poster .bar-menu-line {
  background: currentColor;
}
html.hf-garden-poster .bar-back-icon {
  color: rgba(47, 42, 36, 0.66) !important;
}

/* 2026-12-22 恢复：海报模式保留林晓满小人立绘。
   原规则把 `.ms-persona` 改成 44px 墨金圆球并 `display:none!important` 隐藏 `img`，
   等于把小人删掉；这里不再覆盖尺寸/背景/伪元素，尺寸沿用 MirrorSelf 与手机 P1
   的 `--hf-companion-size` 缩放规则，只保留轻微投影让人物落在暖纸底上更清晰。 */
html.hf-garden-poster .ms-persona {
  filter: drop-shadow(0 6px 14px rgba(42, 24, 8, 0.32));
}
/* 手机海报态：全局 Toast 默认挂右上（top 44px），在 390px 会横跨整屏盖住顶栏品牌。
   改挂右下、浮岛上方，收成一张单行宽度的墨金小笺；不改变任何弹出/关闭逻辑。 */
@media (max-width: 639px) {
  html.hf-garden-poster .toast-container {
    top: auto !important;
    right: 14px !important;
    bottom: calc(108px + env(safe-area-inset-bottom, 0px)) !important;
    left: 14px !important;
    align-items: stretch;
  }
  html.hf-garden-poster .toast-item {
    min-width: 0 !important;
    width: 100% !important;
    max-width: none !important;
    padding: 10px 12px !important;
    gap: 8px !important;
    border-radius: 14px !important;
    background-color: rgba(250, 247, 240, 0.97) !important;
    box-shadow:
      0 14px 34px rgba(47, 42, 36, 0.18),
      inset 0 1px 0 rgba(255, 255, 255, 0.85) !important;
  }
  html.hf-garden-poster .toast-item .toast-text {
    font-size: 12px !important;
    line-height: 1.45 !important;
  }
  html.hf-garden-poster .toast-item .toast-icon {
    width: 16px !important;
    font-size: 13px !important;
  }
  html.hf-garden-poster .toast-item .toast-close {
    width: 22px !important;
    height: 22px !important;
    min-width: 22px !important;
    min-height: 22px !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  html.hf-garden-poster .ms-persona { animation: none !important; }
}
</style>

<style scoped src="./App.css"></style>