<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'
import {
  useLongPressSpeed,
  computeSpeed,
  computeProgress,
  MIN_BASE_SPEED,
  MAX_BASE_SPEED,
  MIN_HOLD_SPEED,
  MAX_HOLD_SPEED,
  MIN_RAMP_MS,
  MAX_RAMP_MS,
} from '../modules/long-press-speed'

const {
  enabled,
  baseSpeed,
  holdSpeed,
  rampMs,
  ripple,
  setEnabled,
  setBaseSpeed,
  setHoldSpeed,
  setRampMs,
  toggleRipple,
  reset,
} = useLongPressSpeed()

const holding = ref(false)
const elapsed = ref(0)
let startAt = 0
let timer: number | null = null

const cfg = computed(() => ({
  enabled: enabled.value,
  baseSpeed: baseSpeed.value,
  holdSpeed: holdSpeed.value,
  rampMs: rampMs.value,
  ripple: ripple.value,
}))

const liveSpeed = computed(() => (holding.value ? computeSpeed(elapsed.value, cfg.value) : baseSpeed.value))
const progress = computed(() => (holding.value ? computeProgress(elapsed.value, cfg.value) : 0))

function stop() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function tick() {
  elapsed.value = Date.now() - startAt
}

function startHold() {
  if (!enabled.value) return
  holding.value = true
  startAt = Date.now()
  elapsed.value = 0
  stop()
  timer = window.setInterval(tick, 50)
}

function endHold() {
  holding.value = false
  elapsed.value = 0
  stop()
}

onBeforeUnmount(stop)

function onBaseRange(e: Event) {
  setBaseSpeed(Number((e.target as HTMLInputElement).value))
}

function onHoldRange(e: Event) {
  setHoldSpeed(Number((e.target as HTMLInputElement).value))
}

function onRampRange(e: Event) {
  setRampMs(Number((e.target as HTMLInputElement).value))
}

function onReset() {
  endHold()
  reset()
}
</script>

<template>
  <section class="lps-panel">
    <header class="hf-panel-head lps-head">
      <span class="lps-kicker">阅览 · 交互范式</span>
      <h3 class="hf-panel-title lps-title">长按变速</h3>
      <p class="hf-panel-sub lps-sub">按住内容区，速度由基准线性爬升至按住倍速；松手回落</p>
    </header>

    <div
      class="lps-target"
      :class="{ holding }"
      @pointerdown="startHold"
      @pointerup="endHold"
      @pointerleave="endHold"
    >
      <span
        v-if="ripple"
        class="lps-ripple"
        :style="{ transform: `translate(-50%, -50%) scale(${1 + progress * 0.8})`, opacity: holding ? 0.5 - progress * 0.25 : 0 }"
      />
      <span class="lps-target-text">按住此处体验加速</span>
      <span class="hf-panel-status lps-badge" :class="{ holding }">{{ liveSpeed.toFixed(1) }}x</span>
      <span class="lps-hint" :class="{ show: holding }">长按加速中</span>
    </div>

    <div class="lps-progress">
      <span class="lps-progress-fill" :style="{ width: progress * 100 + '%' }" />
    </div>

    <div class="lps-controls">
      <label class="lps-check">
        <input type="checkbox" :checked="enabled" @change="setEnabled(!enabled)" />
        <span>启用长按变速</span>
      </label>
      <label class="lps-check">
        <input type="checkbox" :checked="ripple" @change="toggleRipple" />
        <span>涟漪反馈</span>
      </label>
    </div>

    <div class="lps-fields">
      <div class="lps-field">
        <span class="lps-label">基准 {{ baseSpeed.toFixed(1) }}x</span>
        <input
          class="lps-range"
          type="range"
          :min="MIN_BASE_SPEED"
          :max="MAX_BASE_SPEED"
          :step="0.1"
          :value="baseSpeed"
          @input="onBaseRange"
        />
      </div>
      <div class="lps-field">
        <span class="lps-label">按住 {{ holdSpeed.toFixed(1) }}x</span>
        <input
          class="lps-range"
          type="range"
          :min="MIN_HOLD_SPEED"
          :max="MAX_HOLD_SPEED"
          :step="0.5"
          :value="holdSpeed"
          @input="onHoldRange"
        />
      </div>
      <div class="lps-field">
        <span class="lps-label">爬升 {{ (rampMs / 1000).toFixed(2) }}s</span>
        <input
          class="lps-range"
          type="range"
          :min="MIN_RAMP_MS"
          :max="MAX_RAMP_MS"
          :step="50"
          :value="rampMs"
          @input="onRampRange"
        />
      </div>
    </div>

    <button class="lps-reset" type="button" @click="onReset">恢复默认</button>
  </section>
</template>

<style scoped>
.lps-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.lps-head { margin-bottom: var(--hf-s-md); }
.lps-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.lps-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.lps-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.lps-target {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 120px;
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-black-7);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.12);
  overflow: hidden;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}

.lps-target.holding { background: rgba(var(--accent-rgb), 0.14); }

.lps-target-text { font-size: var(--hf-f-sm); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.lps-ripple {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.5), transparent 70%);
  pointer-events: none;
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-linear), opacity calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-linear);
}

.lps-badge {
  position: absolute;
  right: 14px;
  top: var(--hf-s-md);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-9);
  color: var(--w2-lps-badge-fg, rgba(var(--accent-text-rgb), 0.85));
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  transition: background var(--hf-motion-md) var(--hf-ease-base), transform var(--hf-motion-md) var(--hf-ease-base);
}

.lps-badge.holding { background: var(--accent); color: var(--bg-primary); transform: scale(1.08); }

.lps-hint {
  position: absolute;
  left: 14px;
  bottom: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  opacity: 0;
  transition: opacity var(--hf-motion-md) var(--hf-ease-base);
}

.lps-hint.show { opacity: 1; }

.lps-progress {
  height: 4px;
  margin-top: var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-black-rgb), 0.24);
  overflow: hidden;
}

.lps-progress-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--accent);
  transition: width calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-linear);
}

.lps-controls { display: flex; flex-wrap: wrap; gap: var(--hf-s-lg); margin-top: var(--hf-s-md); }

.lps-check { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); cursor: pointer; }
.lps-check input { accent-color: var(--accent); }

.lps-fields { display: flex; flex-wrap: wrap; gap: var(--hf-s-lg); margin-top: var(--hf-s-md); }
.lps-field { flex: 1; min-width: 150px; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.lps-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.lps-range { width: 100%; accent-color: var(--accent); }

.lps-reset {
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

.lps-reset:hover { color: var(--text-primary); }

/* 第63批：lps-badge 压中灰 rgb137 浅底 3.51 ⇒ 翻深靛；深底 base 达标不动 */
[data-bg="light"] .lps-badge { --w2-lps-badge-fg: rgb(15,9,56); }
</style>
