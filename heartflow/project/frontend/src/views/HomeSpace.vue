<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance home-space" :style="{ '--atmos-color': currentScene.atmosphereColor }">
    <!-- 氛围背景 -->
    <div data-enter class="home-atmos">
      <div class="atmos-warm-glow"></div>
      <div class="atmos-door-light"></div>
    </div>

    <header data-enter class="home-header">
      <div class="home-header-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
      <h1 class="home-title">家</h1>
      <p class="home-subtitle">原点 · 从这里走向所有房间</p>
      <div class="home-header-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
    </header>

    <!-- 今日历面速览（跨房联动：七曜 / 二十八宿，经 useLuminary 取当日值；宪法：只呈现不评判） -->
    <DailyAlmanacChip margin="0 auto" />

    <!-- 场景切换栏 -->
    <section data-enter class="scene-tabs">
      <div class="scene-tabs-track">
        <div
          class="scene-tab-indicator"
          :style="{
            left: activeTabOffset + 'px',
            width: activeTabWidth + 'px',
          }"
        />
      </div>
      <button
        v-for="scene in ROOM_SCENES"
        :key="scene.id"
        ref="tabRefs"
        class="scene-tab hf-press"
        :class="{ active: currentSceneId === scene.id }"
        @click="switchScene(scene.id)"
      >
        <span class="scene-tab-icon">{{ scene.icon }}</span>
        <span class="scene-tab-name">{{ scene.name }}</span>
      </button>
    </section>

    <!-- 跨房直达：家 · 1:1 复刻（独立 WebGL 沉浸房间，曝光治理后默认进侧栏） -->
    <div data-enter class="home-room-links">
      <button class="home-room-link" data-test="home-replica-entry" @click="handleNavigate('home-replica')">
        <span class="home-room-link-icon">🏠</span>
        <span>家 · 1:1 复刻</span>
      </button>
    </div>

    <!-- 氛围签名（光维度 + 气味维度） -->
    <section data-enter class="ambiance-signature">
      <span class="amb-sig-item amb-sig-light">💡 <b>{{ currentScene.atmosphereLabel }}</b></span>
      <button
        v-if="currentScent"
        class="amb-sig-item amb-sig-scent"
        :style="{ '--scent-color': currentScent.color }"
        :title="currentScent.description"
        @click="cycleSceneScent"
      >
        <span class="amb-sig-emoji">{{ currentScent.emoji }}</span>
        <span class="amb-sig-name">{{ currentScent.name }}</span>
        <span class="amb-sig-mood">{{ currentScent.mood }}</span>
        <span class="amb-sig-hint">点按换一种</span>
      </button>
      <button v-if="!enabled" class="amb-sig-item amb-sig-off" @click="setEnabled(true)">
        🌫️ 气味维度已隐 · 点按开启
      </button>
    </section>

    <!-- 氛围预设（气候层 · 含气味维度第五维） -->
    <section data-enter class="spatial-section">
      <h3 class="section-label">氛围预设</h3>
      <div class="preset-track">
        <button
          v-for="preset in roomAtmospherePresets"
          :key="preset.id"
          class="preset-chip hf-press"
          :class="{ active: activePresetId === preset.id }"
          :title="preset.description"
          @click="activateAtmospherePreset(preset.id)"
        >
          {{ preset.name }}
        </button>
      </div>
      <Transition name="scent-fade">
        <div v-if="activeScentHints.length" class="preset-scent-row">
          <span class="preset-scent-tag">气味</span>
          <span
            v-for="s in activeScentHints"
            :key="s.symbolId"
            class="amb-sig-item amb-sig-scent preset-scent"
            :style="{ '--scent-color': s.color }"
            :title="`${s.label} · ${s.description}`"
          >
            <span class="amb-sig-name">{{ s.label }}</span>
            <span class="amb-sig-mood">{{ Math.round(s.intensity * 100) }}%</span>
          </span>
        </div>
      </Transition>
    </section>

    <!-- 当前房间组件（2D / 3D 可切换） -->
    <section
      data-enter
      class="room-viewport"
      :class="{ 'room-viewport--3d': viewMode === '3d' }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointerleave="onPointerUp"
    >
      <canvas v-show="viewMode === '3d'" ref="roomCanvas" class="room-3d-canvas"></canvas>
      <div class="room-content" :class="{ 'room-content--3d': viewMode === '3d' }">
        <Transition name="room-fade" mode="out-in">
          <component
            :is="currentRoomComponent"
            :key="currentSceneId"
            @navigate="handleNavigate"
          />
        </Transition>
        <!-- 房间日记三形式共享入口（T1-T3）：覆盖 11 房，书房自动隐藏笔记页签 -->
        <RoomDiaryEntry :room-id="currentSceneId" />
      </div>
      <button class="view-mode-toggle" :class="{ active: viewMode === '3d' }" @click="toggleViewMode">
        {{ viewMode === '3d' ? '◈ 3D 房间' : '▢ 2D 房间' }}
      </button>
    </section>

    <!-- 走廊导航 -->
    <section data-enter class="hallway-section">
      <Hallway
        :current-room-id="currentSceneId"
        :rooms="hallwayRooms"
        @navigate="handleNavigate"
      />
    </section>

    <!-- 殿堂状况 -->
    <section data-enter class="spatial-section">
      <h3 class="section-label">殿堂状况</h3>
      <div class="status-grid">
        <div class="status-card">
          <span class="status-value">{{ stats.totalCrystals }}</span>
          <span class="status-label">结晶总数</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ stats.totalEmotions }}</span>
          <span class="status-label">情绪记录</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ stats.totalNotes }}</span>
          <span class="status-label">笔记总数</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ stats.todayFocus }}</span>
          <span class="status-label">今日专注</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ stats.totalAnchors }}</span>
          <span class="status-label">心锚留存</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ stats.totalPlugins }}</span>
          <span class="status-label">已装插件</span>
        </div>
      </div>
    </section>

    <!-- 家·桥接总览（INCR-385 补挂载孤儿桥接面板 HomeBridgePanel：useHomeBridge 聚合 homeHealth 家健康度/roomHeatmap 房间热力/activityTimeline 活动节律/decorationUsageRanking 装饰排行/roomRecommendations 归家指引, HomeSpace.vue 原只直引 useRoomAtmosphere/useHomeAtmosphereEngine/aggregateTodayRoomStats, 桥接层驾驶舱概览面零呈现, 真缺口） -->
    <HomeBridgePanel />

    <!-- 家·陪伴精灵（桌面宠物养成闭环 · INCR-488，落点家/殿堂触角） -->
    <DesktopCompanionPanel />

    <!-- 家·宠物屋（蛋→孵化 + 材料建造 + 升级奖励 · INCR-497，补 488 养成闭环前置与后置） -->
    <PetHatchPanel />

    <!-- 今日 · 跨房间聚合 -->
    <section data-enter class="spatial-section">
      <h3 class="section-label">今日</h3>
      <div class="status-grid">
        <div class="status-card">
          <span class="status-value">{{ todayRoomStats.anchorToday }}</span>
          <span class="status-label">今日心锚</span>
          <span class="status-sub">{{ todayRoomStats.anchorDone }} 已安放 · {{ todayRoomStats.anchorPending }} 待启</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ todayRoomStats.meditationToday }}</span>
          <span class="status-label">今日冥想</span>
          <span class="status-sub">留光阁</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ todayRoomStats.releaseToday }}</span>
          <span class="status-label">今日释怀</span>
          <span class="status-sub">留光阁</span>
        </div>
        <div class="status-card">
          <span class="status-value">{{ todayRoomStats.movementToday }}</span>
          <span class="status-label">今日律动</span>
          <span class="status-sub">动律之间</span>
        </div>
      </div>
    </section>

    <!-- 访客模式 -->
    <section data-enter class="spatial-section">
      <h3 class="section-label">访客模式</h3>
      <div class="guest-toggle">
        <button
          class="guest-btn"
          :class="{ active: visitorMode }"
          @click="toggleVisitorMode"
        >
          {{ visitorMode ? '访客模式已开启' : '开启访客模式' }}
        </button>
        <p class="guest-hint">
          {{ visitorMode
            ? '访客只能看到客厅与餐厅，个人空间已被遮蔽。'
            : '开启后，客人将只能看到你指定的公共区域。'
          }}
        </p>
      </div>
    </section>

    <!-- 宪法箴言 -->
    <footer
      data-enter
      class="home-mantra"
      role="button"
      tabindex="0"
      aria-label="替换宪法箴言"
      @click="refreshMantra"
      @keydown.enter="refreshMantra"
    >
      <span class="mantra-icon">⚜</span>
      <blockquote class="mantra-text">{{ mantra.text }}</blockquote>
      <cite class="mantra-source">{{ mantra.source }}</cite>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onUnmounted, type Component } from 'vue'
import { usePersistedView } from '../modules/customization/room-layout-prefs'
import { useRouter, useRoute } from 'vue-router'
import { useConstitution } from '../resonance/bridges/constitution'
import { useRoomAtmosphere, ROOM_SCENES } from '../composables/useRoomAtmosphere'
import { useRoomScent } from '../modules/scene'
import { useHomeAtmosphereEngine, type AtmospherePreset } from '../modules/home'
import { useStatsStore } from '../stores'
import { useAdaptiveQuality } from '../modules/adaptive'
import type { HomeRoomScene } from '../modules/home/useHomeRoomScene3D'

// ---- 房间组件导入 ----
import EntranceHall from '../components/home/EntranceHall.vue'
import ClosetRoom from '../components/home/ClosetRoom.vue'
import KitchenDining from '../components/home/KitchenDining.vue'
import DiningRoom from '../components/home/DiningRoom.vue'
import Bedroom from '../components/home/Bedroom.vue'
import Bathroom from '../components/home/Bathroom.vue'
import LivingRoom from '../components/home/LivingRoom.vue'
import StudyRoom from '../components/home/StudyRoom.vue'
import Courtyard from '../components/home/Courtyard.vue'
import Balcony from '../components/home/Balcony.vue'
import StorageRoom from '../components/home/StorageRoom.vue'
import Hallway from '../components/home/Hallway.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useAnchor } from '../modules/anchor'
import { useLightPavilion } from '../modules/light/pavilion'
import { useMovementRhythm } from '../modules/movement/rhythm'
import { aggregateTodayRoomStats } from '../modules/home/today-room-stats'
import type { TodayRoomStats } from '../modules/home/today-room-stats'
import HomeBridgePanel from '../components/HomeBridgePanel.vue'
import DesktopCompanionPanel from '../components/DesktopCompanionPanel.vue'
import DailyAlmanacChip from '../components/DailyAlmanacChip.vue'
import PetHatchPanel from '../components/PetHatchPanel.vue'
import RoomDiaryEntry from '../components/home/RoomDiaryEntry.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
const constitution = useConstitution()
const statsStore = useStatsStore()

const { currentScene, currentSceneId, switchScene } = useRoomAtmosphere()

// ---- 房间气味维度（第四感官氛围，纯前端暗示）----
const { currentScent, enabled, cycleSceneScent, setEnabled, load: loadScent } = useRoomScent()
loadScent()

// ---- 气候层氛围预设（含气味维度第五维）接线 ----
// ROOM_SCENES 与 HOME_ROOMS 已统一为同一套房间词表（living-room / dining-room / bathroom / balcony），
// 场景 id 可直接作为氛围引擎的 roomType 命中「适合房间的预设」；无命中时回退全量预设。
const atmosphere = useHomeAtmosphereEngine()
const roomAtmospherePresets = computed<AtmospherePreset[]>(() => {
  const matched = atmosphere.getPresetsForRoom(currentSceneId.value)
  return matched.length > 0 ? matched : atmosphere.presets.value
})
const activePresetId = atmosphere.activePresetId
const activeScentHints = atmosphere.activeScentHints
function activateAtmospherePreset(id: string) {
  atmosphere.activatePreset(id)
}

// ---- 场景标签指示器 ----
const tabRefs = ref<HTMLElement[]>([])
const activeTabOffset = ref(0)
const activeTabWidth = ref(0)

function updateTabIndicator() {
  nextTick(() => {
    const idx = ROOM_SCENES.findIndex(s => s.id === currentSceneId.value)
    const el = tabRefs.value[idx]
    if (el) {
      activeTabOffset.value = el.offsetLeft
      activeTabWidth.value = el.offsetWidth
    }
  })
}

watch(currentSceneId, updateTabIndicator)

// ---- 房间 ID → 组件映射 ----
const ROOM_COMPONENTS: Record<string, Component> = {
  entrance: EntranceHall,
  wardrobe: ClosetRoom,
  kitchen: KitchenDining,
  'dining-room': DiningRoom,
  bedroom: Bedroom,
  bathroom: Bathroom,
  'living-room': LivingRoom,
  study: StudyRoom,
  courtyard: Courtyard,
  balcony: Balcony,
  storage: StorageRoom,
}

/** 房间 ID 别名映射（仅保留非恒等的遗留别名；HOME_ROOMS 与场景词表已统一为同一套 id） */
const ROOM_ID_ALIAS: Record<string, string> = {
  'yard': 'courtyard',
}

// ---- 深链：从「家 · 3D」等距场景点击房间进入时，切换到对应 2D 场景 ----
// 接收 ?room=<HOME_ROOMS id>（含 living-room / bathroom / dining-room），
// 经 ROOM_ID_ALIAS 映射到 2D 场景词表（living / bath / dining）。
const route = useRoute()
watch(
  () => route.query.room,
  (roomId) => {
    if (typeof roomId !== 'string' || roomId.length === 0) return
    const normalized = ROOM_ID_ALIAS[roomId] ?? roomId
    switchScene(normalized)
  },
  { immediate: true },
)

/** 外部路由（非家内部房间，走 vue-router） */
const EXTERNAL_ROUTES = new Set([
  'garden',
  'roots',
  'dream-nook',
  'body',
  'discipline-workshop',
  'sanctuary',
])

/** 当前房间组件 */
const currentRoomComponent = computed<Component>(() => {
  return ROOM_COMPONENTS[currentSceneId.value] ?? EntranceHall
})

/** 走廊导航用的房间列表 */
const hallwayRooms = computed(() =>
  ROOM_SCENES.map(s => ({ id: s.id, name: s.name, icon: s.icon }))
)

/** 处理房间组件发出的导航事件 */
function handleNavigate(roomId: string) {
  // 1. 检查是否外部路由
  if (EXTERNAL_ROUTES.has(roomId)) {
    router.push({ name: roomId })
    return
  }

  // 2. 检查是否别名映射
  const normalizedId = ROOM_ID_ALIAS[roomId] ?? roomId

  // 3. 尝试切到家内部房间
  const switched = switchScene(normalizedId)
  if (!switched) {
    // 4. 不是家内部房间，尝试当作路由名导航
    router.push({ name: normalizedId })
  }
}

const visitorMode = ref(false)

function toggleVisitorMode() {
  visitorMode.value = !visitorMode.value
}

const stats = statsStore.homeStats

// ---- 跨房间「今日」聚合（纯本地汇聚，无日历云同步） ----
const anchorModule = useAnchor()
const lightModule = useLightPavilion()
const movementModule = useMovementRhythm()

const todayRoomStats = computed<TodayRoomStats>(() =>
  aggregateTodayRoomStats({
    anchors: anchorModule.allAnchors.value,
    meditations: lightModule.meditations.value,
    releases: lightModule.releases.value,
    movements: movementModule.records.value,
  })
)

const mantra = ref(constitution.getRandomMantra())
function refreshMantra() {
  mantra.value = constitution.getRandomMantra()
}

// ---- 家 3D 房间壳（M3-一期 · Three.js 动态导入，懒加载不进主包） ----
const { profile: qualityProfile } = useAdaptiveQuality()
const viewMode = usePersistedView<'2d' | '3d'>('homeSpace', '2d')
const roomCanvas = ref<HTMLCanvasElement | null>(null)
let scene3d: HomeRoomScene | null = null

async function enable3D(): Promise<void> {
  if (!scene3d) {
    // 动态导入：three 仅在此刻进入运行时，2D 首屏零包体增量
    const mod = await import('../modules/home/useHomeRoomScene3D')
    scene3d = mod.createHomeRoomScene({ dprCap: qualityProfile.value.dprCap })
  }
  await nextTick()
  if (roomCanvas.value) {
    scene3d.mount(roomCanvas.value)
    scene3d.setRoom({ glow: currentScene.value.atmosphereColor })
  }
}

function disable3D(): void {
  scene3d?.dispose()
  scene3d = null
}

function toggleViewMode(): void {
  if (viewMode.value === '3d') {
    viewMode.value = '2d'
    disable3D()
  } else {
    viewMode.value = '3d'
    void enable3D()
  }
}

// 房间切换时同步 3D 壳颜色（仅 3D 态，不重建几何）
watch(currentSceneId, () => {
  if (viewMode.value === '3d' && scene3d) {
    scene3d.setRoom({ glow: currentScene.value.atmosphereColor })
  }
})

// 拖拽环绕相机（指针事件绑在 room-viewport 容器）
let dragging = false
let lastX = 0
let lastY = 0
function onPointerDown(e: PointerEvent): void {
  dragging = true
  lastX = e.clientX
  lastY = e.clientY
}
function onPointerMove(e: PointerEvent): void {
  if (!dragging || !scene3d) return
  scene3d.rotateBy(e.clientX - lastX, e.clientY - lastY)
  lastX = e.clientX
  lastY = e.clientY
}
function onPointerUp(): void {
  dragging = false
}

onUnmounted(() => disable3D())
</script>

<style scoped>
.home-space {
  position: relative;
  max-width: 860px;
  margin: 0 auto;
  padding: calc(48px * (0.7 + 0.3 * var(--hf-empty-space, 1))) 32px calc(100px * (0.7 + 0.3 * var(--hf-empty-space, 1)));
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-4xl);
}

/* ---- 氛围签名（光 + 气味维度）---- */
.ambiance-signature {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}

.amb-sig-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-sm);
  border: 1px solid rgba(180, 160, 130, 0.22);
  background: rgba(255, 252, 245, 0.55);
  color: #6b5d49;
  backdrop-filter: blur(4px);
}

.amb-sig-light b {
  font-weight: var(--hf-fw-semibold);
  color: #5a4a36;
}

.amb-sig-scent {
  cursor: pointer;
  border-color: color-mix(in srgb, var(--scent-color, #c8e8d2) 55%, transparent);
  background: color-mix(in srgb, var(--scent-color, #c8e8d2) 22%, rgba(255, 252, 245, 0.55));
  transition: transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), box-shadow calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.amb-sig-scent:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--scent-color, #c8e8d2) 30%, transparent);
}

.amb-sig-emoji {
  font-size: var(--hf-icon-micro);
}

.amb-sig-name {
  font-weight: var(--hf-fw-semibold);
  color: #e8e0d4; /* W2: inherit #6b5d49 was 3.09 on deep; warm ink 14.75. light overrides below. */
}

.amb-sig-mood {
  opacity: 0.6;
  font-size: var(--hf-f-xs);
  color: #e8e0d4; /* W2: 0.6 warm ink on deep 5.69; light override keeps deep-ink 0.9. */
}

.amb-sig-hint {
  margin-left: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  opacity: 0.55;
  color: #e8e0d4; /* W2: 0.55 warm ink on deep ~4.9; light override keeps deep-ink 0.9. */
}

.amb-sig-off {
  cursor: pointer;
  opacity: 0.6;
  border-style: dashed;
}

.amb-sig-off:hover {
  opacity: 0.9;
}

/* ---- 气候层氛围预设（含气味维度第五维）---- */
.atmosphere-presets .preset-track {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.preset-chip {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-smooth);
}

.preset-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.32);
  color: var(--text-primary);
  transform: translateY(-1px);
}

.preset-chip.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: var(--atmos-color, var(--accent));
  color: var(--accent-text, var(--accent));
}

.preset-scent-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}

.preset-scent-tag {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 1px;
}

.preset-scent {
  cursor: default;
}

.scent-fade-enter-active,
.scent-fade-leave-active {
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), transform var(--hf-motion-xl) var(--hf-ease-base);
}

.scent-fade-enter-from,
.scent-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---- 氛围背景 ---- */
.home-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.atmos-warm-glow {
  position: absolute;
  top: -10%;
  left: 10%;
  width: 80%;
  height: 50%;
  background: radial-gradient(
    ellipse at 30% 40%,
    color-mix(in srgb, var(--atmos-color, var(--accent)) 8%, transparent) 0%,
    transparent 60%
  );
  animation: home-breathe calc(7s / var(--hf-breathing-speed, 1)) var(--hf-ease-in-out) infinite;
}

.atmos-door-light {
  position: absolute;
  bottom: -10%;
  right: 10%;
  width: 50%;
  height: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(90, 184, 160, 0.03) 0%,
    transparent 60%
  );
  animation: home-breathe calc(9s / var(--hf-breathing-speed, 1)) var(--hf-ease-in-out) infinite 2s;
}

@keyframes home-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

/* ---- 头部入场动画 ---- */
.home-header {
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
  animation: home-header-enter var(--hf-motion-3xl) var(--hf-ease-smooth) both;
}

@keyframes home-header-enter {
  from { opacity: 0; transform: translateY(-12px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 场景标签栏入场动画（延迟） */
.scene-tabs {
  animation: home-fade-up calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) var(--hf-motion-xs) both;
}

/* 跨房直达入口（曝光治理 · 家 1:1 复刻） */
.home-room-links {
  display: flex;
  justify-content: center;
  margin: var(--hf-s-md) auto 0;
}

.home-room-link {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.home-room-link:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.32);
}

/* 房间视口入场动画 */
.room-viewport {
  animation: home-fade-up calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) var(--hf-motion-sm) both;
}

/* 殿堂状况入场动画 */
.spatial-section {
  animation: home-fade-up calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) var(--hf-motion-md) both;
}

/* 访客模式入场动画 */
.spatial-section:last-of-type {
  animation: home-fade-up calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) var(--hf-motion-lg) both;
}

@keyframes home-fade-up {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ---- 头部 ---- */

.home-header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}

.orn-line {
  display: block;
  width: 60px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--accent-rgb), 0.25),
    transparent
  );
}

.orn-diamond {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
  opacity: 0.85;
}

.home-title {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-primary);
  margin: 0;
}

.home-subtitle {
  font-size: var(--hf-f-sm);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin: var(--hf-s-sm) 0 0;
  letter-spacing: 1px;
}

/* ---- 通用 section ---- */
.section-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 0.5px;
}

.spatial-section {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- 场景切换栏 ---- */
.scene-tabs {
  position: relative;
  z-index: var(--hf-z-raised);
}

.scene-tabs-track {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 100%;
  pointer-events: none;
}

.scene-tab-indicator {
  position: absolute;
  bottom: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  border: 1px solid var(--atmos-color, var(--accent));
  transition: left calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-smooth),
              width calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-smooth);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.scene-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  position: relative;
  z-index: var(--hf-z-raised);
}

.scene-tab {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: color var(--hf-motion-lg) var(--hf-ease-base), transform var(--hf-motion-md) var(--hf-ease-base);
  position: relative;
  z-index: var(--hf-z-raised);
}

.scene-tab:hover {
  color: var(--text-primary);
  transform: translateY(-1px);
}

.scene-tab:active {
  transform: translateY(0) scale(0.97);
}

.scene-tab.active {
  color: var(--atmos-color, var(--accent-text));
}

.scene-tab-icon {
  font-size: var(--hf-icon-sm);
  line-height: 1;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.scene-tab.active .scene-tab-icon {
  transform: scale(1.15);
}

.scene-tab-name {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
}

/* ---- 房间视口 ---- */
.room-viewport {
  position: relative;
  z-index: var(--hf-z-raised);
  min-height: 40vh;
}

/* 房间过渡动画 — 光门扩散效果 */
.room-fade-enter-active {
  position: relative;
  transition: opacity calc(calc(var(--hf-motion-2xl) + 50ms) * var(--hf-scene-transition, 1)) var(--hf-ease-smooth),
              transform calc(calc(var(--hf-motion-2xl) + 50ms) * var(--hf-scene-transition, 1)) var(--hf-ease-smooth);
}

.room-fade-leave-active {
  transition: opacity calc(var(--hf-motion-lg) * var(--hf-scene-transition, 1)) var(--hf-ease-base), transform calc(var(--hf-motion-lg) * var(--hf-scene-transition, 1)) var(--hf-ease-base);
}

.room-fade-enter-from {
  opacity: 0;
  transform: scale(0.96);
}

.room-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* ---- 家 3D 房间壳（M3-一期） ---- */
.room-3d-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: var(--hf-z-base);
  display: block;
  border-radius: var(--hf-r-lg);
}
.room-content {
  position: relative;
  z-index: var(--hf-z-raised);
}
.room-viewport--3d {
  min-height: 52vh;
  overflow: hidden;
  border-radius: var(--hf-r-lg);
  background: radial-gradient(circle at 50% 30%, var(--hf-overlay-white-2), transparent 70%);
}
.room-content--3d {
  margin: var(--hf-s-lg) auto;
  max-width: 720px;
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(16, 13, 10, 0.55);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.4);
}
.view-mode-toggle {
  position: absolute;
  top: var(--hf-s-md);
  right: var(--hf-s-md);
  z-index: calc(var(--hf-z-local) - 7);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(180, 160, 130, 0.3);
  background: rgba(var(--bg-primary-rgb), 0.85);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  cursor: pointer;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.view-mode-toggle:hover {
  color: var(--text-primary);
  border-color: rgba(180, 160, 130, 0.5);
}
.view-mode-toggle.active {
  color: #fce4b3;
  border-color: rgba(252, 228, 179, 0.5);
}

/* ---- 走廊导航 ---- */
.hallway-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-top: var(--hf-s-sm);
}

/* ---- 殿堂状况 ---- */
.status-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.status-card {
  min-height: 100px;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  transition: transform var(--hf-motion-xl) var(--hf-ease-smooth),
              background var(--hf-motion-xl) var(--hf-ease-base),
              border-color var(--hf-motion-xl) var(--hf-ease-base),
              box-shadow var(--hf-motion-xl) var(--hf-ease-base);
  cursor: default;
}

.status-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.18);
  transform: translateY(-2px);
  box-shadow: var(--hf-shadow-lg),
              0 0 24px rgba(var(--accent-rgb), 0.04);
}

.status-card:active {
  transform: translateY(0) scale(0.98);
}

.status-value {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.status-card:hover .status-value {
  color: var(--atmos-color, var(--accent-text));
}

.status-label {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.status-card:hover .status-label {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.status-sub {
  font-size: var(--hf-f-xs);
  line-height: 1.4;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.status-card:hover .status-sub {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

/* ---- 访客模式 ---- */
.guest-toggle {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.guest-btn {
  align-self: flex-start;
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-smooth);
  position: relative;
  overflow: hidden;
}

.guest-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(circle at var(--ripple-x, 50%) var(--ripple-y, 50%),
    rgba(var(--accent-rgb), 0.15) 0%,
    transparent 60%);
  opacity: 0;
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
  pointer-events: none;
}

.guest-btn:hover {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--text-primary);
  transform: translateY(-1px);
}

.guest-btn:hover::after {
  opacity: 1;
}

.guest-btn:active {
  transform: translateY(0) scale(0.97);
}

.guest-btn.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text, var(--accent));
}

.guest-hint {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin: 0;
}

/* ---- 宪法箴言 ---- */
.home-mantra {
  position: fixed;
  bottom: var(--hf-s-2xl);
  /* 用 inset + 自动外边距居中（不依赖 transform），移动端几何探测不会被 transform:none 误伤 */
  left: 0;
  right: 0;
  margin: 0 auto;
  z-index: var(--hf-z-local);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-device);
  background: rgba(var(--bg-panel-rgb), 0.6);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-2xl) var(--hf-ease-base);
  max-width: var(--hf-content-width, 600px);
  backdrop-filter: blur(8px);
  user-select: none;
}

.home-mantra:hover {
  background: var(--bg-card);
  border-color: rgba(var(--accent-rgb), 0.2);
}
.home-mantra:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.5);
  outline-offset: -2px;
}

.mantra-icon {
  font-size: var(--hf-icon-micro);
  /* W2 deep: glyph inherited warm white with alpha 0.3 -> 2.28; raise to 0.85 (light override unchanged). */
  opacity: 0.85;
  flex-shrink: 0;
}

.home-mantra:hover .mantra-icon {
  opacity: 0.6;
}

/* 移动端避让底部导航（沿用壳层 .astrolabe-summon-btn 的 edge-bar 契约） */
@media (max-width: 639px) {
  .home-mantra {
    bottom: calc(var(--edge-bar-h, 56px) + 16px);
    left: var(--hf-s-lg);
    right: var(--hf-s-lg);
    max-width: calc(100vw - 32px);
  }
  .mantra-text {
    min-width: 0;
    max-width: 100%;
  }
}

/* 640–1023px 底栏避让（2026-12-04 hit-test 实测 640/641/700/720/760/820/900/1023 全被挡）：
   .home-mantra 是 position:fixed 贴视口底，上面的避让只在 <=639 生效；而
   FloatingNavBar.vue:757 在 <=1023 就 docked 贴底（900 高视口 navTop~822），
   导致整个区间箴言点击中心被 bar-astro-icon / bar-btn 抢点。沿用同一 edge-bar 契约，
   只补 bottom，不动桌面（>1023 走左侧轨道、无底栏）。 */
@media (min-width: 640px) and (max-width: 1023px) {
  .home-mantra {
    /* +48（非移动端块的 +16）：@820 实测 +16 时点击中心虽通过，
       但箴言卡片下沿仍被底栏压住约 13px；+48 留出完整视觉间距。 */
    bottom: calc(var(--edge-bar-h, 56px) + 48px);
  }
}

.mantra-text {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-style: italic;
  /* Font scale up to 1.5 grows the quote intrinsic width 252px -> 378px,
     while .home-mantra stays fixed at 600px/358px: nowrap + ellipsis drops
     characters. Wrapping keeps the 1.0 single-line layout pixel-identical and
     shows two full lines at 1.5; overflow-wrap guards unbreakable tokens. */
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
  text-overflow: clip;
  margin: 0;
}

.mantra-source {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-style: normal;
  opacity: 0.5;
  flex-shrink: 0;
}

/* ---- 响应式 ---- */
@media (max-width: 860px) {
  /* 平板端：重排 + 密度变化 */
  .home-space {
    padding: var(--hf-s-2xl) var(--hf-s-xl) 100px;
    gap: var(--hf-s-3xl);
  }

  /* 场景切换栏：紧凑排列 */
  .scene-tabs {
    gap: var(--hf-s-xs);
  }

  .scene-tab {
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-xs);
  }

  .scene-tab-icon {
    font-size: var(--hf-icon-micro);
  }

  .scene-tab-name {
    font-size: var(--hf-f-xs);
  }

  /* 殿堂状况：2列 */
  .status-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-sm);
  }

  .status-card {
    min-height: 80px;
    padding: var(--hf-s-md);
  }

  .status-value {
    font-size: var(--hf-f-xl);
  }

  .home-title {
    font-size: var(--hf-f-2xl);
  }

  .home-header-ornament {
    gap: var(--hf-s-sm);
  }

  .orn-line {
    width: 40px;
  }
}

@media (max-width: 639px) {
  /* 移动端：完全重排 + 分层变化 */
  .home-space {
    padding: var(--hf-s-xl) var(--hf-s-md) 90px;
    gap: var(--hf-s-2xl);
  }

  .home-header {
    padding-top: var(--hf-s-4xl);
  }

  .home-title {
    font-size: var(--hf-f-xl);
    letter-spacing: 2px;
  }

  .home-subtitle {
    font-size: var(--hf-f-xs);
  }

  .home-header-ornament {
    gap: var(--hf-s-xs);
  }

  .orn-line {
    width: 28px;
  }

  .orn-diamond {
    font-size: var(--hf-f-xs);
  }

  /* 场景切换栏：水平滚动 */
  .scene-tabs {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    gap: var(--hf-s-xs);
    padding-bottom: var(--hf-s-xs);
  }
  .scene-tabs::-webkit-scrollbar { display: none; }

  .scene-tab {
    flex-shrink: 0;
    padding: var(--hf-s-xs) var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }

  .scene-tab-icon {
    font-size: var(--hf-icon-micro);
  }

  .scene-tab-name {
    font-size: var(--hf-f-xs);
  }

  /* 殿堂状况：2列紧凑 */
  .status-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-sm);
  }

  .status-card {
    min-height: 64px;
    padding: var(--hf-s-sm) var(--hf-s-md);
    border-radius: var(--hf-r-md);
    gap: var(--hf-s-xs);
  }

  .status-value {
    font-size: var(--hf-f-lg);
  }

  .status-label {
    font-size: var(--hf-f-xs);
  }

  /* 访客模式：紧凑 */
  .guest-toggle {
    gap: var(--hf-s-sm);
  }

  .guest-btn {
    width: 100%;
    text-align: center;
    padding: var(--hf-s-sm) var(--hf-s-lg);
    font-size: var(--hf-f-xs);
  }

  .guest-hint {
    font-size: var(--hf-f-xs);
  }

  /* 宪法箴言：底部紧凑——移动端抬到底栏占位之上 */
  .home-mantra {
    /* position:fixed 忽略 .main-content 的 max-height 流约束，原 bottom:12px 会压
       FloatingNavBar 双浮岛（navTop~752）；抬到安全区+12px 使其落到底栏之上。
       79bc8a4 当初「零互压」系裁剪感知探针假阳（fixed 元素未被 max-height 护住）的遗留。 */
    bottom: calc(var(--nav-safe-bottom, 120px) + 12px);
    padding: var(--hf-s-sm) var(--hf-s-md);
    max-width: calc(100vw - 28px);
    gap: var(--hf-s-sm);
  }

  .mantra-icon {
    font-size: var(--hf-icon-micro);
  }

  .mantra-text {
    font-size: var(--hf-f-xs);
  }

  .mantra-source {
    display: none;
  }

  /* 视图切换钮：移动端场景区被推下后落在 y≈715，恰好撞进全局镜我浮窗的固定带
     （right:32 / width:54 → x304–358, y691–764）。按钮 z-index 低于浮窗会被盖住
     抢点；复用 --mirror-self-clear 令牌右移，让出浮窗横向带（右沿 ≤ x288，留 ~16px）。 */
  .view-mode-toggle {
    right: calc(var(--mirror-self-clear, 78px) + var(--hf-s-md));
  }
}

/* W2 home-space 浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。
   scope map 把 scene-tab-name / amb-sig-* / view-mode-toggle / mantra-icon 误挂 PetHatchPanel，
   grep 唯一定义 + 模板 text（玄关 / 明亮·开启 / ▢ 2D 房间 / ⚜）实证真源在本文件。
   .orn-diamond 本文件无 W2 回滚保护区注释（保护区仅在 EmotionGarden.vue），非豁免。 */
[data-bg="light"] .orn-diamond { opacity: 0.85; }
[data-bg="light"] .scene-tab-name { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .view-mode-toggle { color: rgba(240, 235, 228, 0.95); }
[data-bg="light"] .amb-sig-name { color: #6b5d49; } /* W2: keep original light tone (5.76) */
[data-bg="light"] .amb-sig-mood,
[data-bg="light"] .amb-sig-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 1); opacity: 0.9; }
[data-bg="light"] .mantra-icon { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); opacity: 0.85; }
</style>