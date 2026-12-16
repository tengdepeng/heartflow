<script setup lang="ts">
// ============================================================
// 全局 UI · 角落缩放展开转场（演示面板）
// 四个角落各一个触发按钮，点击后弹层从该按钮中心生长展开；
// 可调时长 / 起始缩放 / 原点模式（跟随触发元素或固定角落）。
// 借鉴 96 APK anim grow_from_*/shrink_from_*（8 向）转场。
// ============================================================
import { ref, computed } from 'vue'
import {
  useCornerTransition,
  CORNERS,
  MIN_DURATION,
  MAX_DURATION,
  MIN_SCALE,
  MAX_SCALE,
} from '../modules/corner-transition'
import type { Corner, CornerMode } from '../modules/corner-transition'
import CornerGrowModal from './CornerGrowModal.vue'

const { durationMs, scaleFrom, mode, setDuration, setScaleFrom, setMode, reset } = useCornerTransition()

const open = ref(false)
const activeId = ref<Corner | null>(null)
const triggerEls: Record<string, HTMLElement> = {}

function setTrigger(id: string, el: unknown): void {
  if (el instanceof HTMLElement) triggerEls[id] = el
}

const activeTrigger = computed<HTMLElement | null>(() =>
  activeId.value ? triggerEls[activeId.value] ?? null : null,
)
const activeLabel = computed(
  () => CORNERS.find((c) => c.id === activeId.value)?.label ?? '中心',
)

function openFrom(corner: Corner): void {
  activeId.value = corner
  open.value = true
}

function onDuration(e: Event): void {
  setDuration(Number((e.target as HTMLInputElement).value))
}
function onScale(e: Event): void {
  setScaleFrom(Number((e.target as HTMLInputElement).value))
}
function onMode(e: Event): void {
  setMode((e.target as HTMLSelectElement).value as CornerMode)
}
function onReset(): void {
  open.value = false
  activeId.value = null
  reset()
}
</script>

<template>
  <section class="ctp-panel">
    <header class="hf-panel-head ctp-head">
      <span class="ctp-kicker">全局 UI · 弹层转场</span>
      <h3 class="hf-panel-title ctp-title">角落缩放展开</h3>
      <p class="hf-panel-sub ctp-sub">弹层从被点元素的角落生长展开、收缩归位（8 向 grow / shrink）</p>
    </header>

    <div class="ctp-canvas">
      <button
        v-for="c in CORNERS"
        :key="c.id"
        :ref="(el) => setTrigger(c.id, el)"
        class="ctp-trigger"
        :class="'is-' + c.id"
        type="button"
        @click="openFrom(c.id)"
      >{{ c.label }}</button>
      <span class="ctp-hint">点击任一角落按钮，观察弹层生长方向</span>
    </div>

    <div class="ctp-controls">
      <label class="ctp-field">
        <span class="ctp-label">时长 {{ durationMs }}ms</span>
        <input
          class="ctp-range"
          type="range"
          :min="MIN_DURATION"
          :max="MAX_DURATION"
          :step="20"
          :value="durationMs"
          @input="onDuration"
        />
      </label>
      <label class="ctp-field">
        <span class="ctp-label">起始缩放 {{ scaleFrom.toFixed(2) }}</span>
        <input
          class="ctp-range"
          type="range"
          :min="MIN_SCALE"
          :max="MAX_SCALE"
          :step="0.01"
          :value="scaleFrom"
          @input="onScale"
        />
      </label>
      <label class="ctp-field ctp-field-row">
        <span class="ctp-label">原点</span>
        <select class="ctp-select" :value="mode" @change="onMode">
          <option value="auto">跟随触发元素</option>
          <option v-for="c in CORNERS" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
      </label>
    </div>

    <button class="ctp-reset" type="button" @click="onReset">恢复默认</button>

    <CornerGrowModal
      :open="open"
      :trigger="activeTrigger"
      :mode="mode"
      :duration-ms="durationMs"
      :scale-from="scaleFrom"
      @close="open = false"
    >
      <h4 class="ctp-modal-title">从「{{ activeLabel }}」展开</h4>
      <p class="ctp-modal-text">
        transform-origin 指向触发元素中心，弹层由 {{ scaleFrom.toFixed(2) }} 生长到 1，历时 {{ durationMs }}ms。
      </p>
    </CornerGrowModal>
  </section>
</template>

<style scoped>
.ctp-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.ctp-head { margin-bottom: var(--hf-s-md); }
.ctp-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.ctp-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.ctp-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.ctp-canvas {
  position: relative;
  height: 190px;
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-black-7);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.12);
}

.ctp-trigger {
  position: absolute;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.9);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.ctp-trigger:hover { background: rgba(var(--accent-rgb), 0.22); transform: scale(1.05); }
.ctp-trigger.is-top-left { left: 14px; top: 14px; }
.ctp-trigger.is-top-right { right: 14px; top: 14px; }
.ctp-trigger.is-bottom-left { left: 14px; bottom: 14px; }
.ctp-trigger.is-bottom-right { right: 14px; bottom: 14px; }

.ctp-hint {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
}

.ctp-controls { display: flex; flex-wrap: wrap; gap: var(--hf-s-lg); margin-top: var(--hf-s-md); }
.ctp-field { flex: 1; min-width: 140px; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.ctp-field-row { flex-direction: row; align-items: center; justify-content: space-between; }
.ctp-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.ctp-range { width: 100%; accent-color: var(--accent); }
.ctp-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  background: var(--hf-overlay-black-7);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.ctp-reset {
  display: block;
  margin: var(--hf-s-lg) auto 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ctp-reset:hover { color: var(--text-primary); }

.ctp-modal-title { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.ctp-modal-text { margin: 0; font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--accent-rgb), 0.85); }
</style>
