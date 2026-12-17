<template>
  <div class="home-room-panel hf-press hf-lift" :class="{ 'room-panel--open': isOpen, 'room-panel--embedded': embedded }">
    <!-- 切换开关（内嵌模式下由幕僚坞标签接管，隐藏） -->
    <button
      v-if="!embedded"
      class="room-toggle"
      @click="isOpen = !isOpen"
      :title="isOpen ? '收起房间面板' : '探索房间'"
      aria-label="切换房间面板"
    >
      <RoomGlyph class="toggle-icon" :room-id="currentRoom.id" :fallback="currentRoom.icon" />
      <span class="toggle-label">{{ currentRoom.name }}</span>
    </button>

    <!-- 房间面板（内嵌模式常驻展开） -->
    <Transition name="panel-slide">
      <div v-if="isOpen || embedded" class="room-selector">
        <div class="selector-header">
          <span class="selector-title">家 · 空间</span>
          <span class="selector-subtitle">选择一处角落</span>
        </div>

        <!-- 房间网格 -->
        <div class="room-grid">
          <button
            v-for="room in rooms"
            :key="room.id"
            :class="['room-card', { 'room-card--active': room.id === activeRoomId }]"
            :style="{
              '--room-color': room.color,
              '--room-atmosphere': room.atmosphereColor,
            }"
            @click="selectRoom(room.id)"
            :title="room.description"
          >
            <RoomGlyph class="room-icon" :room-id="room.id" :fallback="room.icon" />
            <span class="room-name">{{ room.name }}</span>
            <span class="room-dot"></span>
            <span
              v-if="roomNotesToday(room.id) > 0"
              class="room-activity-badge"
              :title="`今日记录 ${roomNotesToday(room.id)} 条`"
            >{{ roomNotesToday(room.id) }}</span>
          </button>
        </div>

        <!-- 当前房间大图预览（R5） -->
        <div class="room-info">
          <div class="room-preview">
            <RoomGlyph class="preview-icon" :room-id="currentRoom.id" :fallback="currentRoom.icon" />
            <div class="preview-text">
              <span class="preview-name">{{ currentRoom.name }}</span>
              <p class="room-description">{{ currentRoom.description }}</p>
            </div>
          </div>
          <div class="room-today" aria-label="今日在此做了什么">
            <span class="today-stat">今日记录 <b>{{ roomNotesToday(currentRoom.id) }}</b> 条</span>
            <span class="today-stat">今日专注 <b>{{ todayFocusCount }}</b> 次</span>
          </div>
          <div class="room-meta">
            <span class="meta-tag">{{ currentRoom.texture }}</span>
            <span class="meta-tag">{{ currentRoom.ambientSound }}</span>
            <span v-if="currentRoom.hasInteractive" class="meta-tag meta-tag--interactive">可交互</span>
          </div>
        </div>

        <!-- 房间活动足迹（消费 engine/room-state + dashboard） -->
        <div v-if="roomsCard.totalTrackedRooms > 0" class="room-activity" aria-label="你的房间足迹">
          <div class="ra-header">
            <span class="ra-title">你的足迹</span>
            <span class="ra-sub">已踏足 {{ roomsCard.totalTrackedRooms }} 处</span>
          </div>

          <div class="ra-section">
            <span class="ra-section-label">最近</span>
            <div class="ra-list">
              <router-link
                v-for="item in roomsCard.recent.slice(0, 3)"
                :key="'r-' + item.roomId"
                :to="roomRoute(item.roomId)"
                class="ra-item"
              >
                <span class="ra-item-icon">{{ item.roomIcon }}</span>
                <span class="ra-item-name">{{ item.roomName }}</span>
                <span v-if="item.consecutiveDaysStreak >= 2" class="ra-item-streak">🔥{{ item.consecutiveDaysStreak }}</span>
              </router-link>
            </div>
          </div>

          <div class="ra-section">
            <span class="ra-section-label">常去</span>
            <div class="ra-list">
              <router-link
                v-for="item in roomsCard.active.slice(0, 3)"
                :key="'a-' + item.roomId"
                :to="roomRoute(item.roomId)"
                class="ra-item"
              >
                <span class="ra-item-icon">{{ item.roomIcon }}</span>
                <span class="ra-item-name">{{ item.roomName }}</span>
                <span class="ra-item-count">{{ item.visitCount }}次</span>
              </router-link>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import RoomGlyph from '../../components/RoomGlyph.vue'
import { computed, ref } from 'vue'
import { HOME_ROOMS, DEFAULT_HOME_ROOM, getHomeRoom } from './rooms'
import type { HomeRoom } from './rooms'
import { useRoomActivity } from './useRoomActivity'
import { getHomeDashboard } from '../../engine/dashboard'
import { getRoom } from '../../engine/room-graph'

function roomRoute(roomId: string): string {
  return getRoom(roomId)?.path ?? `/${roomId}`
}

const props = withDefaults(defineProps<{
  activeRoomId?: string
  embedded?: boolean
}>(), {
  activeRoomId: DEFAULT_HOME_ROOM.id,
  embedded: false,
})

const emit = defineEmits<{
  (e: 'update:active-room-id', id: string): void
}>()

const isOpen = ref(false)
const rooms = HOME_ROOMS

const { roomNotesToday, todayFocusCount } = useRoomActivity()

const activeRoomId = computed(() => props.activeRoomId)
const currentRoom = computed<HomeRoom>(() => {
  return getHomeRoom(activeRoomId.value) ?? DEFAULT_HOME_ROOM
})

// 消费 engine/room-state 聚合后的房间活动数据
// 用 computed 每次重取（dashboard 内部有 cache，room-states 变化时 invalidate）
const roomsCard = computed(() => getHomeDashboard(true).rooms)

function selectRoom(id: string) {
  emit('update:active-room-id', id)
}
</script>

<style scoped>
/* ============================================================
   家 · 房间面板 — 浮动在 Home 右下角
   ============================================================ */

.home-room-panel {
  position: fixed;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  right: calc(24px + env(safe-area-inset-right, 0px));
  z-index: calc(var(--hf-z-local) + 40);
}

/* ---- 切换开关 ---- */
.room-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  min-height: 44px;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--bg-primary-rgb), 0.9);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  box-shadow: var(--hf-shadow-sm);
  font-family: inherit;
  font-size: var(--hf-f-sm);
}

.room-toggle:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--text-primary);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35), 0 0 20px rgba(var(--accent-rgb), 0.04);
}

.room-panel--open .room-toggle {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: rgba(20, 16, 12, 0.95);
}

/* 内嵌于幕僚坞：取消固定/绝对定位，随容器正常流布局 */
.home-room-panel.room-panel--embedded {
  position: static;
  bottom: auto;
  right: auto;
}

.room-panel--embedded .room-selector {
  position: static;
  bottom: auto;
  right: auto;
  width: 100%;
  max-height: none;
}

.toggle-icon {
  font-size: var(--hf-f-md);
  line-height: 1;
}

.toggle-label {
  letter-spacing: 1px;
}

/* ---- 房间选择器 ---- */
.room-selector {
  position: absolute;
  bottom: calc(100% + 12px);
  right: 0;
  width: 340px;
  max-width: calc(100vw - 32px);
  max-height: 70vh;
  overflow-y: auto;
  background: rgba(16, 13, 10, 0.95);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-xl);
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.4), 0 0 24px rgba(var(--accent-rgb), 0.03);
}

.selector-header {
  margin-bottom: var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.selector-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 2px;
}

.selector-subtitle {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 1px;
}

/* ---- 房间网格 ---- */
.room-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.room-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-2);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
  position: relative;
  overflow: hidden;
}

/* 房间卡片顶部渐变光 */
.room-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--room-color, rgba(var(--accent-rgb), 0.15)),
    transparent
  );
  opacity: 0;
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
}

.room-card:hover {
  background: var(--hf-overlay-white-2);
  border-color: var(--hf-overlay-white-6);
  transform: translateY(-2px);
}

.room-card:hover::before {
  opacity: 1;
}

.room-card--active {
  background: var(--hf-overlay-white-2);
  border-color: var(--room-color, rgba(var(--accent-rgb), 0.2));
  box-shadow: inset 0 0 20px color-mix(in srgb, var(--room-color, #d4a574) 4%, transparent);
}

.room-card--active::before {
  opacity: 1;
}

.room-icon {
  font-size: var(--hf-f-xl);
  line-height: 1;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.room-card:hover .room-icon {
  transform: scale(1.1);
}

.room-name {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 1px;
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.room-card--active .room-name {
  color: var(--room-color, var(--accent-text, var(--accent)));
}

.room-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--room-color, rgba(var(--accent-rgb), 0.2));
  opacity: 0;
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
}

.room-card--active .room-dot {
  opacity: 1;
  box-shadow: 0 0 6px var(--room-color, rgba(var(--accent-rgb), 0.3));
}

/* ---- 房间信息 ---- */
.room-info {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--bg-surface);
}

.room-description {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0 0 var(--hf-s-sm);
}

.room-meta {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.meta-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  letter-spacing: 0.5px;
  color: var(--text-secondary);
  border: 1px solid var(--hf-overlay-white-2);
  background: var(--hf-overlay-white-1);
}

.meta-tag--interactive {
  color: rgba(90, 184, 160, 0.4);
  border-color: rgba(90, 184, 160, 0.1);
}

/* ---- R5：内嵌模式 2 列紧凑 ---- */
.room-panel--embedded .room-grid {
  grid-template-columns: repeat(2, 1fr);
}
.room-panel--embedded .room-card {
  padding: var(--hf-s-sm) var(--hf-s-xs);
  gap: var(--hf-s-xs);
}
.room-panel--embedded .room-icon {
  font-size: var(--hf-f-lg);
}

/* ---- R5：当前房间大图预览 ---- */
.room-preview {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.preview-icon {
  font-size: var(--hf-f-4xl);
  line-height: 1;
  filter: drop-shadow(0 0 10px var(--room-color, rgba(var(--accent-rgb), 0.25)));
}
.preview-text {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  min-width: 0;
}
.preview-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 1px;
}
.room-preview .room-description {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.room-today {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.today-stat {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.today-stat b {
  color: var(--room-color, var(--accent-text, var(--accent)));
  font-weight: var(--hf-fw-semibold);
}

/* ---- R6：房间卡今日活跃度徽标 ---- */
.room-activity-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  min-width: 16px;
  height: 16px;
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: var(--room-color, rgba(var(--accent-rgb), 0.6));
  color: #1a120a;
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-bold);
  line-height: 16px;
  text-align: center;
  box-shadow: 0 0 8px color-mix(in srgb, var(--room-color, #d4a574) 40%, transparent);
}
/* ---- R7：房间足迹活动面板 ---- */
.room-activity {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--bg-surface);
}

.ra-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.ra-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 1px;
}

.ra-sub {
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 0.5px;
}

.ra-section {
  margin-bottom: var(--hf-s-sm);
}

.ra-section:last-child {
  margin-bottom: 0;
}

.ra-section-label {
  display: block;
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.36));
  letter-spacing: 1px;
  margin-bottom: var(--hf-s-xs);
  text-transform: uppercase;
}

.ra-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ra-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  text-decoration: none;
  font-family: inherit;
  transition: background var(--hf-motion-sm) var(--hf-ease-base);
}

.ra-item:hover {
  background: var(--hf-overlay-white-2);
}

.ra-item-icon {
  font-size: var(--hf-f-sm);
  line-height: 1;
  opacity: 0.7;
}

.ra-item-name {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 0.5px;
}

.ra-item:hover .ra-item-name {
  color: var(--text-primary);
}

.ra-item-streak {
  font-size: var(--hf-f-micro);
  color: rgba(255, 160, 80, 0.85);
  letter-spacing: 0.5px;
}

.ra-item-count {
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  letter-spacing: 0.5px;
}

.room-card:focus-visible {
  outline: 2px solid rgba(124, 108, 240, 0.6);
  outline-offset: 2px;
}

/* ---- 面板滑入动画 ---- */
.panel-slide-enter-active {
  transition: all var(--hf-motion-xl) var(--hf-ease-out);
}
.panel-slide-leave-active {
  transition: all var(--hf-motion-md) var(--hf-ease-in);
}
.panel-slide-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}
.panel-slide-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .home-room-panel {
    bottom: 72px;
    right: var(--hf-s-md);
  }

  .room-selector {
    width: 280px;
    right: 0;
    padding: var(--hf-s-lg);
  }

  .room-grid {
    gap: var(--hf-s-xs);
  }

  .room-card {
    padding: var(--hf-s-sm) var(--hf-s-xs);
  }

  .room-icon {
    font-size: var(--hf-f-lg);
  }

  .room-name {
    font-size: var(--hf-f-micro);
  }
}
</style>