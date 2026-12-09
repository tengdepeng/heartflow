<template>
  <!-- 可交互贴纸墙：房间卡 + 便签自由拖拽/旋转/置顶/换色/增删。状态来自 sticker-placements 覆盖层 KV。 -->
  <div class="sb-wrap" data-test="sticker-board">
    <div class="sb-toolbar">
      <button type="button" class="sb-tool" data-test="sb-add-note" @click="onAddNote">＋ 加便签</button>
      <button type="button" class="sb-tool" data-test="sb-reset" @click="onReset">↺ 重置摆法</button>
      <span class="sb-hint">拖动摆放 · 选中后用工具条旋转/换色/置顶</span>
    </div>

    <div
      ref="canvasRef"
      class="sb-canvas"
      :style="{ aspectRatio: `${canvas.width} / ${canvas.height}` }"
      @pointerdown="onCanvasPointerDown"
    >
      <div
        v-for="item in items"
        :key="item.roomId"
        class="sb-sticker"
        :class="[
          item.kind === 'note' ? 'sb-sticker--note' : 'sb-sticker--room',
          `lp-paper-${clampSeries(item.paper)}`,
          `lp-tape-${clampSeries(item.tape)}`,
          { 'sb-sticker--selected': selectedId === item.roomId },
        ]"
        :style="stickerStyle(item)"
        :tabindex="0"
        :role="item.kind === 'room' ? 'button' : 'group'"
        :aria-label="ariaLabel(item)"
        :data-test="`sb-sticker-${item.roomId}`"
        @pointerdown.stop="onStickerDown($event, item)"
        @pointermove.stop="onStickerMove"
        @pointerup.stop="onStickerUp"
        @pointercancel.stop="onStickerUp"
        @dblclick.stop="onDoubleClick(item)"
        @keydown="onKeyDown($event, item)"
      >
        <span class="sb-tape" aria-hidden="true"></span>

        <!-- 便签编辑态 -->
        <input
          v-if="editingId === item.roomId"
          :value="item.text ?? ''"
          class="sb-note-input"
          :aria-label="'编辑便签文字'"
          @pointerdown.stop
          @keydown.enter.stop="commitEdit(item, ($event.target as HTMLInputElement).value)"
          @blur="commitEdit(item, ($event.target as HTMLInputElement).value)"
        />
        <template v-else>
          <template v-if="item.kind === 'note'">
            <span class="sb-note-text">{{ item.text ?? '便签' }}</span>
          </template>
          <template v-else>
            <span class="sb-sticker__icon">{{ iconOf(item.roomId) }}</span>
            <span class="sb-sticker__label">{{ labelOf(item.roomId) }}</span>
          </template>
        </template>

        <!-- 选中工具条 -->
        <div v-if="selectedId === item.roomId" class="sb-tools" @pointerdown.stop>
          <button type="button" class="sb-tool-btn" :aria-label="'置顶'" title="置顶" @click="placements.bringToFront(item.roomId)">↑</button>
          <button type="button" class="sb-tool-btn" :aria-label="'逆时针旋转'" title="旋转 -" @click="rotate(item, -5)">↺</button>
          <button type="button" class="sb-tool-btn" :aria-label="'顺时针旋转'" title="旋转 +" @click="rotate(item, 5)">↻</button>
          <button
            v-for="c in paperColors"
            :key="`p${c}`"
            type="button"
            class="sb-swatch"
            :class="[`lp-paper-${c}`, { 'is-on': item.paper === c }]"
            :aria-label="`纸色 ${c}`"
            @click="placements.update(item.roomId, { paper: c })"
          ></button>
          <button
            v-for="c in tapeColors"
            :key="`t${c}`"
            type="button"
            class="sb-swatch sb-swatch--tape"
            :class="[`lp-tape-${c}`, { 'is-on': item.tape === c }]"
            :aria-label="`胶带色 ${c}`"
            @click="placements.update(item.roomId, { tape: c })"
          ></button>
          <button type="button" class="sb-tool-btn sb-tool-btn--danger" :aria-label="'删除贴纸'" title="删除" @click="placements.remove(item.roomId)">×</button>
        </div>
      </div>
    </div>
    <p class="sb-caption">{{ caption }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { LAYOUT_CANVAS } from '../modules/customization/layout-geometry'
import { useStickerPlacements, type StickerPlacement } from '../modules/customization/sticker-placements'
import { navigateToRoom } from '../composables/useRoomNavigation'
import { getRoom } from '../engine/room-graph'

// 便签走原生 input，无需 XSS 风险；点击房间卡进房沿用 LayoutPreview 的旧 id 映射
const LEGACY_ROOM_ID: Record<string, string> = { relation: 'relations', emotion: 'garden', touchpoints: 'touchpoints' }
const ROOM_LABELS: Record<string, string> = {
  home: '家', garden: '花园', study: '书房', craft: '工坊', relation: '关系',
  archive: '档案', emotion: '情绪', touchpoints: '触点', career: '职业', knowledge: '知识',
  relations: '关系',
}
const ROOM_ICONS: Record<string, string> = {
  home: '⌂', garden: '❀', study: '▤', craft: '⚒', relation: '♡', relations: '♡',
  archive: '▣', emotion: '❋', touchpoints: '✧', career: '◈', knowledge: '◇',
}
const labelOf = (id: string) => ROOM_LABELS[id] ?? id
const iconOf = (id: string) => ROOM_ICONS[id] ?? '·'
function realRoomId(layoutRoomId: string): string | null {
  const id = LEGACY_ROOM_ID[layoutRoomId] ?? layoutRoomId
  return getRoom(id) ? id : null
}

const canvas = LAYOUT_CANVAS
const placements = useStickerPlacements()
const items = computed(() => placements.items.value)
const canvasRef = ref<HTMLDivElement | null>(null)
const selectedId = ref<string | null>(null)
const editingId = ref<string | null>(null)
const paperColors = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const tapeColors = [1, 2, 3, 5, 6, 8]
const caption = computed(() => `${items.value.length} 张贴纸 · 布局 ${canvas.width}×${canvas.height} · 改动自动保存`)

function clampSeries(n: number): number { return Math.min(9, Math.max(1, Math.round(n))) }

function stickerStyle(item: StickerPlacement): Record<string, string> {
  return {
    left: `${(item.x / canvas.width) * 100}%`,
    top: `${(item.y / canvas.height) * 100}%`,
    width: `${(item.width / canvas.width) * 100}%`,
    height: `${(item.height / canvas.height) * 100}%`,
    zIndex: String(item.zIndex ?? 1),
    transform: `rotate(${item.rotation}deg)`,
  }
}

function ariaLabel(item: StickerPlacement): string {
  return item.kind === 'note'
    ? `便签：${item.text ?? ''}，方向键移动，加减号旋转，回车编辑`
    : `房间卡：${labelOf(item.roomId)}，方向键移动，回车进房`
}

/** 画布实际宽度 → 逻辑坐标比例（拖拽换算的核心，缩放后不偏） */
function scale(): number {
  const w = canvasRef.value?.getBoundingClientRect().width ?? canvas.width
  return canvas.width / Math.max(1, w)
}

// —— 拖拽 ——
let drag: { id: string; startX: number; startY: number; originX: number; originY: number } | null = null
function onStickerDown(e: PointerEvent, item: StickerPlacement): void {
  selectedId.value = item.roomId
  if (editingId.value === item.roomId) return
  drag = { id: item.roomId, startX: e.clientX, startY: e.clientY, originX: item.x, originY: item.y }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}
function onCanvasPointerDown(): void {
  // 点空白处取消选中（但保留编辑提交）
  if (editingId.value) editingId.value = null
  selectedId.value = null
}
function onStickerMove(e: PointerEvent): void {
  if (!drag) return
  const s = scale()
  const nx = clampPos(drag.originX + (e.clientX - drag.startX) * s, canvas.width)
  const ny = clampPos(drag.originY + (e.clientY - drag.startY) * s, canvas.height)
  placements.update(drag.id, { x: nx, y: ny })
}
function onStickerUp(): void { drag = null }
function clampPos(v: number, bound: number): number { return Math.max(0, Math.min(bound - 40, Math.round(v))) }

// —— 旋转 ——
function rotate(item: StickerPlacement, delta: number): void {
  const next = (item.rotation + delta + 360) % 360
  placements.update(item.roomId, { rotation: next > 180 ? next - 360 : next })
}

// —— 编辑 ——
function onDoubleClick(item: StickerPlacement): void {
  if (item.kind === 'note') editingId.value = item.roomId
  else enterRoom(item)
}
function enterRoom(item: StickerPlacement): void {
  if (item.kind !== 'room') return
  const id = realRoomId(item.roomId)
  if (id) navigateToRoom(id)
}
function commitEdit(item: StickerPlacement, text: string): void {
  if (editingId.value !== item.roomId) return
  placements.update(item.roomId, { text: text.slice(0, 120) })
  editingId.value = null
}

// —— 键盘可达 ——
function onKeyDown(e: KeyboardEvent, item: StickerPlacement): void {
  const step = e.shiftKey ? 20 : 5
  switch (e.key) {
    case 'ArrowLeft': placements.update(item.roomId, { x: clampPos(item.x - step, canvas.width) }); break
    case 'ArrowRight': placements.update(item.roomId, { x: clampPos(item.x + step, canvas.width) }); break
    case 'ArrowUp': placements.update(item.roomId, { y: clampPos(item.y - step, canvas.height) }); break
    case 'ArrowDown': placements.update(item.roomId, { y: clampPos(item.y + step, canvas.height) }); break
    case '+': case '=': rotate(item, 5); break
    case '-': case '_': rotate(item, -5); break
    case 'Enter': item.kind === 'note' ? (editingId.value = item.roomId) : enterRoom(item); break
    case 'Delete': case 'Backspace': placements.remove(item.roomId); break
    default: return
  }
  e.preventDefault()
}

// —— 工具条 ——
function onAddNote(): void {
  const id = placements.addNote()
  selectedId.value = id
  editingId.value = id
}
function onReset(): void {
  placements.reset()
  selectedId.value = null
  editingId.value = null
}

// 拖拽事件挂在每张卡上（pointer capture 保证移出卡片仍收到 move/up）
</script>

<style scoped>
.sb-wrap { width: 100%; }
.sb-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: var(--hf-s-xs); }
.sb-tool {
  font-size: var(--hf-f-xs); padding: 4px 10px; cursor: pointer;
  border: 0.5px solid rgba(var(--accent-rgb), 0.35); border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text, #d4a574);
}
.sb-tool:hover { background: rgba(var(--accent-rgb), 0.2); }
.sb-tool:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sb-hint { font-size: 11px; color: var(--text-low); }
.sb-canvas {
  position: relative; width: 100%; overflow: hidden;
  border: 1px solid rgba(var(--accent-rgb), 0.22); border-radius: var(--hf-r-md);
  background:
    linear-gradient(rgba(var(--accent-rgb), 0.05) 1px, transparent 1px) 0 0 / 100% 12.5%,
    linear-gradient(90deg, rgba(var(--accent-rgb), 0.05) 1px, transparent 1px) 0 0 / 12.5% 100%,
    rgba(var(--accent-rgb), 0.03);
  touch-action: none;
}
.sb-sticker {
  position: absolute; box-sizing: border-box; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 2px; padding: 6px;
  border: 1px solid rgba(var(--accent-rgb), 0.32); border-radius: 3px;
  background: var(--lp-paper, rgba(var(--accent-rgb), 0.18));
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.18); cursor: grab; user-select: none;
  color: var(--accent-text, #d4a574); transition: box-shadow 0.15s;
}
.sb-sticker:active { cursor: grabbing; }
.sb-sticker:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sb-sticker--selected { box-shadow: 0 0 0 2px var(--accent), 0 4px 10px rgba(0, 0, 0, 0.22); }
.sb-sticker--note { align-items: stretch; padding: 10px 8px; }
.sb-sticker__icon { font-size: var(--hf-f-md); line-height: 1; }
.sb-sticker__label { font-size: 11px; line-height: 1.1; }
.sb-note-text {
  font-family: var(--hf-font-hand, 'Comic Sans MS', cursive);
  font-size: 11px; line-height: 1.35; white-space: pre-line; overflow: hidden; text-align: center;
}
.sb-note-input {
  width: 100%; height: 80%; font-family: var(--hf-font-hand, 'Comic Sans MS', cursive);
  font-size: 11px; border: 0.5px solid var(--accent); border-radius: 2px;
  background: rgba(255, 255, 255, 0.08); color: inherit; padding: 2px; resize: none;
}
.sb-tape {
  position: absolute; top: -6px; left: 50%; width: 40%; height: 13px;
  transform: translateX(-50%) rotate(-3deg);
  background: var(--lp-tape, rgba(var(--accent-rgb), 0.5)); opacity: 0.72;
  border-radius: 1px; pointer-events: none;
}
.sb-tools {
  position: absolute; left: 50%; bottom: -30px; transform: translateX(-50%);
  display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; padding: 3px 5px;
  border: 0.5px solid rgba(var(--accent-rgb), 0.4); border-radius: var(--hf-r-xs);
  background: var(--card-bg, var(--background)); z-index: 50; cursor: default;
}
.sb-tool-btn {
  width: 20px; height: 20px; font-size: 12px; line-height: 1; cursor: pointer;
  border: 0.5px solid rgba(var(--accent-rgb), 0.3); border-radius: 2px;
  background: transparent; color: var(--text-medium);
}
.sb-tool-btn:hover { background: rgba(var(--accent-rgb), 0.2); }
.sb-tool-btn--danger { color: var(--status-danger, #ef4444); }
.sb-swatch { width: 13px; height: 13px; padding: 0; cursor: pointer; border: 0.5px solid rgba(var(--accent-rgb), 0.3); background: var(--lp-paper); }
.sb-swatch--tape { background: var(--lp-tape); }
.sb-swatch.is-on { outline: 2px solid var(--accent); outline-offset: 1px; }
.lp-paper-1 { --lp-paper: rgba(108, 156, 245, 0.32); } .lp-tape-1 { --lp-tape: rgba(108, 156, 245, 0.72); }
.lp-paper-2 { --lp-paper: rgba(45, 212, 191, 0.30); } .lp-tape-2 { --lp-tape: rgba(45, 212, 191, 0.70); }
.lp-paper-3 { --lp-paper: rgba(244, 114, 182, 0.30); } .lp-tape-3 { --lp-tape: rgba(244, 114, 182, 0.70); }
.lp-paper-4 { --lp-paper: rgba(167, 139, 250, 0.32); } .lp-tape-4 { --lp-tape: rgba(167, 139, 250, 0.72); }
.lp-paper-5 { --lp-paper: rgba(240, 192, 64, 0.32); } .lp-tape-5 { --lp-tape: rgba(240, 192, 64, 0.72); }
.lp-paper-6 { --lp-paper: rgba(244, 178, 107, 0.32); } .lp-tape-6 { --lp-tape: rgba(244, 178, 107, 0.72); }
.lp-paper-7 { --lp-paper: rgba(52, 211, 153, 0.30); } .lp-tape-7 { --lp-tape: rgba(52, 211, 153, 0.70); }
.lp-paper-8 { --lp-paper: rgba(239, 68, 68, 0.30); } .lp-tape-8 { --lp-tape: rgba(239, 68, 68, 0.70); }
.lp-paper-9 { --lp-paper: rgba(148, 163, 184, 0.32); } .lp-tape-9 { --lp-tape: rgba(148, 163, 184, 0.70); }
.sb-caption { margin: var(--hf-s-xs) 0 0; font-size: 11px; color: var(--text-low); }
</style>
