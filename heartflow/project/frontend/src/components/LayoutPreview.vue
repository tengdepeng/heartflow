<template>
  <!-- 布局坐标预览：把 LayoutTemplate.roomPositions 按逻辑画布等比缩放渲染成真实房间块。
       数据来自 layout-geometry 生成的确定性坐标，切换布局即时可见。 -->
  <div class="lp-wrap" data-test="layout-preview">
    <div
      class="lp-canvas"
      :style="{ aspectRatio: `${canvas.width} / ${canvas.height}` }"
    >
      <component
        :is="interactive && realRoomId(pos.roomId) ? 'button' : 'div'"
        v-for="pos in positions"
        :key="pos.roomId"
        class="lp-room"
        :class="{ 'lp-room--active': pos.roomId === activeRoomId, 'lp-room--interactive': interactive && realRoomId(pos.roomId) }"
        :style="roomStyle(pos)"
        :type="interactive && realRoomId(pos.roomId) ? 'button' : undefined"
        :title="interactive && realRoomId(pos.roomId)
          ? `进入${labelOf(pos.roomId)}`
          : `${labelOf(pos.roomId)} · (${pos.x}, ${pos.y})`"
        @click="onRoomClick(pos.roomId)"
      >
        <span class="lp-room__icon">{{ iconOf(pos.roomId) }}</span>
        <span class="lp-room__label">{{ labelOf(pos.roomId) }}</span>
      </component>
      <p v-if="positions.length === 0" class="lp-empty">该布局暂无房间坐标</p>
    </div>
    <p class="lp-caption">{{ caption }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RoomPosition } from '../modules/customization/layouts'
import { LAYOUT_CANVAS } from '../modules/customization/layout-geometry'
import { navigateToRoom } from '../composables/useRoomNavigation'

const props = defineProps<{
  positions: RoomPosition[]
  layoutName?: string
  activeRoomId?: string
  /** 全局布局真正应用：房间块升级为可点击入口，点击进真实房间 */
  interactive?: boolean
}>()

// 布局模板用的是旧房间 id（造物工坊早期的 10 房口径），映射到整合后的真实 id。
// 未知 id 保持原样（realRoomId 会判空，不升级为按钮，零破坏）。
const LEGACY_ROOM_ID: Record<string, string> = {
  relation: 'relations',
  emotion: 'garden',
  touchpoints: 'touchpoints',
}
function realRoomId(layoutRoomId: string): string | null {
  const id = LEGACY_ROOM_ID[layoutRoomId] ?? layoutRoomId
  return getRoomExists(id) ? id : null
}
function onRoomClick(layoutRoomId: string): void {
  if (!props.interactive) return
  const id = realRoomId(layoutRoomId)
  if (id) navigateToRoom(id)
}

// 惰性导入避免顶层副作用影响单测；getRoom 返回 undefined 表示该 id 在真实房间图中不存在。
import { getRoom } from '../engine/room-graph'
function getRoomExists(id: string): boolean {
  return !!getRoom(id)
}

const canvas = LAYOUT_CANVAS
const ROOM_LABELS: Record<string, string> = {
  home: '家', garden: '花园', study: '书房', craft: '工坊', relation: '关系',
  archive: '档案', emotion: '情绪', touchpoints: '触点', career: '职业', knowledge: '知识',
}
const ROOM_ICONS: Record<string, string> = {
  home: '⌂', garden: '❀', study: '▤', craft: '⚒', relation: '♡',
  archive: '▣', emotion: '❋', touchpoints: '✧', career: '◈', knowledge: '◇',
}
const labelOf = (id: string) => ROOM_LABELS[id] ?? id
const iconOf = (id: string) => ROOM_ICONS[id] ?? '·'
const caption = computed(() => `${props.layoutName ?? '布局'} · ${props.positions.length} 个房间 · 逻辑画布 ${canvas.width}×${canvas.height}`)

function roomStyle(pos: RoomPosition): Record<string, string> {
  return {
    left: `${(pos.x / canvas.width) * 100}%`,
    top: `${(pos.y / canvas.height) * 100}%`,
    width: `${(pos.width / canvas.width) * 100}%`,
    height: `${(pos.height / canvas.height) * 100}%`,
    zIndex: String(pos.zIndex ?? 1),
  }
}
</script>

<style scoped>
.lp-wrap { width: 100%; }
.lp-canvas {
  position: relative;
  width: 100%;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-md);
  background:
    linear-gradient(rgba(var(--accent-rgb), 0.04) 1px, transparent 1px) 0 0 / 100% 12.5%,
    linear-gradient(90deg, rgba(var(--accent-rgb), 0.04) 1px, transparent 1px) 0 0 / 12.5% 100%,
    rgba(var(--accent-rgb), 0.03);
  overflow: hidden;
}
.lp-room {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  min-height: 0;
  padding: 2px;
  box-sizing: border-box;
  border: 1px solid rgba(var(--accent-rgb), 0.42);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text, #d4a574);
  overflow: hidden;
}
.lp-room--active {
  border-color: rgba(var(--accent-rgb), 0.95);
  background: rgba(var(--accent-rgb), 0.28);
}
.lp-room--interactive {
  cursor: pointer;
  font: inherit;
  color: inherit;
  transition: border-color 0.18s, background 0.18s, transform 0.18s;
}
.lp-room--interactive:hover {
  border-color: rgba(var(--accent-rgb), 0.9);
  background: rgba(var(--accent-rgb), 0.32);
  transform: translateY(-2px);
}
.lp-room--interactive:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.lp-room__icon { font-size: var(--hf-f-sm); line-height: 1; }
.lp-room__label {
  font-size: 11px;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.lp-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.lp-caption {
  margin: var(--hf-s-xs) 0 0;
  font-size: 11px;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
</style>
