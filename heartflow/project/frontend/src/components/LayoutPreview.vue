<template>
  <!-- 布局坐标预览：把 LayoutTemplate.roomPositions 按逻辑画布等比缩放渲染成真实房间块。
       数据来自 layout-geometry 生成的确定性坐标，切换布局即时可见。 -->
  <div class="lp-wrap" data-test="layout-preview">
    <div
      class="lp-canvas"
      :style="{ aspectRatio: `${canvas.width} / ${canvas.height}` }"
    >
      <div
        v-for="pos in positions"
        :key="pos.roomId"
        class="lp-room"
        :class="{ 'lp-room--active': pos.roomId === activeRoomId }"
        :style="roomStyle(pos)"
        :title="`${labelOf(pos.roomId)} · (${pos.x}, ${pos.y})`"
      >
        <span class="lp-room__icon">{{ iconOf(pos.roomId) }}</span>
        <span class="lp-room__label">{{ labelOf(pos.roomId) }}</span>
      </div>
      <p v-if="positions.length === 0" class="lp-empty">该布局暂无房间坐标</p>
    </div>
    <p class="lp-caption">{{ caption }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RoomPosition } from '../modules/customization/layouts'
import { LAYOUT_CANVAS } from '../modules/customization/layout-geometry'

const props = defineProps<{
  positions: RoomPosition[]
  layoutName?: string
  activeRoomId?: string
}>()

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
