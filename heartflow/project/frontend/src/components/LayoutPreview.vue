<template>
  <!-- 布局坐标预览：把 LayoutTemplate.roomPositions 按逻辑画布等比缩放渲染成真实房间块。
       数据来自 layout-geometry 生成的确定性坐标，切换布局即时可见。 -->
  <div class="lp-wrap" data-test="layout-preview">
    <div
      class="lp-canvas"
      :style="{ aspectRatio: `${canvas.width} / ${canvas.height}` }"
    >
      <component
        :is="clickable(pos) ? 'button' : 'div'"
        v-for="pos in positions"
        :key="pos.roomId"
        class="lp-room"
        :class="{
          'lp-room--active': pos.roomId === activeRoomId,
          'lp-room--interactive': clickable(pos),
          'lp-room--sticker': isSticker(pos),
          'lp-room--note': pos.kind === 'note',
          [paperClass(pos)]: true,
          [tapeClass(pos)]: true,
        }"
        :style="roomStyle(pos)"
        :type="clickable(pos) ? 'button' : undefined"
        :title="clickable(pos)
          ? `进入${labelOf(pos.roomId)}`
          : pos.kind === 'note'
            ? pos.text ?? '便签'
            : `${labelOf(pos.roomId)} · (${pos.x}, ${pos.y})`"
        @click="onRoomClick(pos.roomId)"
      >
        <template v-if="pos.kind === 'note'">
          <span class="lp-room__note-text">{{ pos.text ?? '便签' }}</span>
          <span class="lp-room__tape" aria-hidden="true"></span>
        </template>
        <template v-else>
          <RoomGlyph class="lp-room__icon" :room-id="realRoomId(pos.roomId) ?? undefined" :fallback="iconOf(pos.roomId)" />
          <span class="lp-room__label">{{ labelOf(pos.roomId) }}</span>
          <span v-if="isSticker(pos)" class="lp-room__tape" aria-hidden="true"></span>
        </template>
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
import RoomGlyph from './RoomGlyph.vue'

const props = defineProps<{
  positions: RoomPosition[]
  layoutName?: string
  activeRoomId?: string
  /** 全局布局真正应用：房间块升级为可点击入口，点击进真实房间 */
  interactive?: boolean
  /** 贴纸墙形态：应用旋转/纸片/胶带视觉（仅 sticker 布局传 true，零影响其它布局） */
  sticker?: boolean
}>()

/** 该贴纸是否为可点击房间卡：便签永远不可点；房间卡需 interactive + 真实 id 命中 */
function clickable(pos: RoomPosition): boolean {
  return pos.kind !== 'note' && props.interactive && !!realRoomId(pos.roomId)
}
/** 是否套用贴纸视觉：sticker 模式 or 数据自带 rotation/kind（兼容B阶段独立画布） */
function isSticker(pos: RoomPosition): boolean {
  return props.sticker || pos.rotation !== undefined || pos.kind === 'note'
}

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
  const style: Record<string, string> = {
    left: `${(pos.x / canvas.width) * 100}%`,
    top: `${(pos.y / canvas.height) * 100}%`,
    width: `${(pos.width / canvas.width) * 100}%`,
    height: `${(pos.height / canvas.height) * 100}%`,
    zIndex: String(pos.zIndex ?? 1),
  }
  if (pos.rotation !== undefined) {
    style.transform = `rotate(${pos.rotation}deg)`
  }
  return style
}

/** 纸色/胶带色类：走预定义 CSS 类（主题感知），索引 clamp 到 1..9 */
function paperClass(pos: RoomPosition): string {
  if (pos.paper === undefined) return ''
  return `lp-paper-${clampSeries(pos.paper)}`
}
function tapeClass(pos: RoomPosition): string {
  if (pos.tape === undefined) return ''
  return `lp-tape-${clampSeries(pos.tape)}`
}
function clampSeries(n: number): number {
  return Math.min(9, Math.max(1, Math.round(n)))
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
  color: var(--accent-text, var(--accent));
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

/* —— 贴纸墙：纸片 + 胶带 + 手写便签（主题令牌驱动，浅深主题皆可读）—— */
.lp-room--sticker {
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  border-radius: 3px;
  background: var(--lp-paper, rgba(var(--accent-rgb), 0.16));
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.18);
}
.lp-room--note {
  align-items: flex-start;
  justify-content: center;
  padding: 10px 8px;
  color: var(--accent-text, var(--accent));
}
.lp-room__note-text {
  font-family: var(--hf-font-hand, 'Comic Sans MS', cursive);
  font-size: 11px;
  line-height: 1.35;
  white-space: pre-line;
  overflow: hidden;
  text-align: center;
  width: 100%;
}
.lp-room__tape {
  position: absolute;
  top: -6px;
  left: 50%;
  width: 40%;
  height: 13px;
  transform: translateX(-50%) rotate(-3deg);
  background: var(--lp-tape, rgba(var(--accent-rgb), 0.5));
  opacity: 0.72;
  border-radius: 1px;
  pointer-events: none;
}
/* 9 档纸色 / 胶带色：低饱和，深浅主题下均与前景对比清晰 */
.lp-paper-1 { --lp-paper: rgba(108, 156, 245, 0.22); } .lp-tape-1 { --lp-tape: rgba(108, 156, 245, 0.62); }
.lp-paper-2 { --lp-paper: rgba(45, 212, 191, 0.20); } .lp-tape-2 { --lp-tape: rgba(45, 212, 191, 0.58); }
.lp-paper-3 { --lp-paper: rgba(244, 114, 182, 0.20); } .lp-tape-3 { --lp-tape: rgba(244, 114, 182, 0.58); }
.lp-paper-4 { --lp-paper: rgba(167, 139, 250, 0.22); } .lp-tape-4 { --lp-tape: rgba(167, 139, 250, 0.60); }
.lp-paper-5 { --lp-paper: rgba(240, 192, 64, 0.22); } .lp-tape-5 { --lp-tape: rgba(240, 192, 64, 0.60); }
.lp-paper-6 { --lp-paper: rgba(244, 178, 107, 0.22); } .lp-tape-6 { --lp-tape: rgba(244, 178, 107, 0.60); }
.lp-paper-7 { --lp-paper: rgba(52, 211, 153, 0.20); } .lp-tape-7 { --lp-tape: rgba(52, 211, 153, 0.58); }
.lp-paper-8 { --lp-paper: rgba(239, 68, 68, 0.20); } .lp-tape-8 { --lp-tape: rgba(239, 68, 68, 0.58); }
.lp-paper-9 { --lp-paper: rgba(148, 163, 184, 0.22); } .lp-tape-9 { --lp-tape: rgba(148, 163, 184, 0.58); }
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
