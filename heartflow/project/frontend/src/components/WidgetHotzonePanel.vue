<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed } from 'vue'
import { useWidgetHotzone } from '../modules/widget-hotzone'

const { zones, canAdd, addZone, removeZone, updateZone, moveZone, resizeZone, clearAll, reset } =
  useWidgetHotzone()

const selectedId = ref<string | null>(zones.value[0]?.id ?? null)
const selected = computed(() => zones.value.find((z) => z.id === selectedId.value) ?? null)

function select(id: string) {
  selectedId.value = id
}

function onAdd() {
  const id = addZone()
  if (id) selectedId.value = id
}

function onRemove(id: string) {
  removeZone(id)
  if (selectedId.value === id) selectedId.value = zones.value[0]?.id ?? null
}

function nudge(dx: number, dy: number) {
  if (!selected.value) return
  moveZone(selected.value.id, selected.value.x + dx, selected.value.y + dy)
}

function grow(delta: number) {
  if (!selected.value) return
  resizeZone(selected.value.id, selected.value.w + delta, selected.value.h + delta)
}

function setLabel(e: Event) {
  if (!selected.value) return
  updateZone(selected.value.id, { label: (e.target as HTMLInputElement).value })
}

function setAction(e: Event) {
  if (!selected.value) return
  updateZone(selected.value.id, { action: (e.target as HTMLInputElement).value })
}

let dragging: { id: string; rect: DOMRect } | null = null

function onZoneDown(e: PointerEvent, id: string) {
  select(id)
  const canvas = (e.currentTarget as HTMLElement).closest('.whz-canvas') as HTMLElement | null
  if (!canvas) return
  dragging = { id, rect: canvas.getBoundingClientRect() }
}

function onCanvasMove(e: PointerEvent) {
  if (!dragging) return
  const { rect } = dragging
  if (!rect.width || !rect.height) return
  const z = zones.value.find((v) => v.id === dragging!.id)
  if (!z) return
  const x = ((e.clientX - rect.left) / rect.width) * 100 - z.w / 2
  const y = ((e.clientY - rect.top) / rect.height) * 100 - z.h / 2
  moveZone(dragging.id, x, y)
}

function onCanvasUp() {
  dragging = null
}
</script>

<template>
  <section class="whz-panel">
    <header class="whz-head">
      <span class="whz-kicker">触角 · 组件交互</span>
      <h3 class="whz-title">组件自定义点击热区</h3>
      <p class="whz-sub">在组件上划定可点击区域（拖拽移动 / 方向键微调 / 缩放）</p>
    </header>

    <div
      class="whz-canvas"
      @pointermove="onCanvasMove"
      @pointerup="onCanvasUp"
      @pointerleave="onCanvasUp"
    >
      <div
        v-for="z in zones"
        :key="z.id"
        class="whz-zone"
        :class="{ selected: z.id === selectedId }"
        :style="{ left: z.x + '%', top: z.y + '%', width: z.w + '%', height: z.h + '%' }"
        @pointerdown="onZoneDown($event, z.id)"
      >
        <span class="whz-zone-label">{{ z.label }}</span>
        <span class="whz-zone-action">{{ z.action }}</span>
      </div>
      <div v-if="zones.length === 0" class="whz-empty">尚无热区，点「新增热区」</div>
    </div>

    <div class="whz-toolbar">
      <button class="whz-add" type="button" :disabled="!canAdd" @click="onAdd">新增热区</button>
      <button class="whz-clear" type="button" @click="clearAll">清空</button>
      <button class="whz-reset" type="button" @click="reset">恢复默认</button>
    </div>

    <div v-if="selected" class="whz-editor">
      <label class="whz-field">
        <span class="whz-field-label">名称</span>
        <input class="whz-label-input" :value="selected.label" maxlength="12" @input="setLabel" />
      </label>
      <label class="whz-field">
        <span class="whz-field-label">动作</span>
        <input class="whz-action-input" :value="selected.action" maxlength="20" @input="setAction" />
      </label>
      <div class="whz-nudge">
        <span class="whz-field-label">移动</span>
        <button aria-label="上移位置" class="whz-up" type="button" @click="nudge(0, -4)"><UiIcon name="up" /></button>
        <button aria-label="下移位置" class="whz-down" type="button" @click="nudge(0, 4)"><UiIcon name="down" /></button>
        <button aria-label="左移位置" class="whz-left" type="button" @click="nudge(-4, 0)"><UiIcon name="left" /></button>
        <button aria-label="右移位置" class="whz-right" type="button" @click="nudge(4, 0)"><UiIcon name="right" /></button>
      </div>
      <div class="whz-grow">
        <span class="whz-field-label">尺寸</span>
        <button class="whz-grow-btn" type="button" @click="grow(4)">放大</button>
        <button class="whz-shrink-btn" type="button" @click="grow(-4)">缩小</button>
      </div>
      <button class="whz-del" type="button" @click="onRemove(selected.id)">删除热区</button>
    </div>
  </section>
</template>

<style scoped>
.whz-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.whz-head { margin-bottom: var(--hf-s-md); }
.whz-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.whz-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.whz-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.whz-canvas {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--hf-r-lg);
  background:
    linear-gradient(rgba(var(--accent-rgb), 0.08) 1px, transparent 1px) 0 0 / 10% 10%,
    linear-gradient(90deg, rgba(var(--accent-rgb), 0.08) 1px, transparent 1px) 0 0 / 10% 10%,
    rgba(var(--hf-black-rgb), 0.22);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.12);
  overflow: hidden;
  touch-action: none;
}

.whz-zone {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  border: 1px dashed rgba(var(--accent-rgb), 0.6);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-primary);
  cursor: grab;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), border-color var(--hf-motion-sm) var(--hf-ease-base);
}

.whz-zone.selected {
  border-style: solid;
  background: rgba(var(--accent-rgb), 0.3);
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.4);
}

.whz-zone-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); }
.whz-zone-action { font-size: var(--hf-f-micro); color: var(--w2-whz-za-fg, rgba(var(--accent-text-rgb), 0.85)); }

.whz-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.whz-toolbar { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }

.whz-toolbar button {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.whz-toolbar button:disabled { opacity: 0.4; cursor: not-allowed; }

.whz-editor {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px solid rgba(var(--accent-rgb), 0.12);
}

.whz-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.whz-field-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }

.whz-label-input,
.whz-action-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.whz-label-input { width: 110px; }
.whz-action-input { width: 140px; }

.whz-nudge,
.whz-grow { display: flex; align-items: center; gap: var(--hf-s-xs); }

.whz-nudge button,
.whz-grow button {
  width: 30px;
  height: 30px;
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}

.whz-grow button { width: auto; padding: 0 var(--hf-s-sm); font-size: var(--hf-f-xs); }

.whz-del {
  margin-left: auto;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  border-radius: var(--hf-r-sm);
  background: none;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

/* 第63批：whz-zone-action 压中灰 rgb143，深底 accent α0.85 仅 2.95 ⇒ 走 accent-text；
   浅底翻深靛。whz-del 赭红压浅面 3.41 ⇒ 深赭红 */
html:not([data-bg="light"]) .whz-zone-action { --w2-whz-za-fg: rgba(var(--accent-text-rgb), 0.95); }
[data-bg="light"] .whz-zone-action { --w2-whz-za-fg: rgb(15,9,56); }
[data-bg="light"] .whz-del { color: #8a3a2a; }
</style>
