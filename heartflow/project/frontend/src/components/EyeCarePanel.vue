<template>
  <section class="ec-panel" aria-label="护眼模式">
    <div class="ec-panel-head">
      <span class="ec-panel-title">👁 护眼模式</span>
      <span class="ec-panel-sub">蓝光过滤 · 灰度 · 亮度遮罩</span>
      <span class="ec-status" :class="{ on: enabled }">{{ enabled ? '已开启' : '已关闭' }}</span>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">预设组合</span>
      <div class="ec-row ec-wrap">
        <button
          v-for="p in EYE_PRESETS"
          :key="p.id"
          class="ec-chip"
          @click="applyPreset(p.id)"
        >
          <span class="ec-chip-icon">{{ p.icon }}</span>{{ p.label }}
        </button>
      </div>
      <div class="ec-row">
        <button class="ec-btn ec-btn-primary" @click="toggleEnabled()">
          {{ enabled ? '关闭护眼' : '开启护眼' }}
        </button>
        <button class="ec-btn" @click="reset()">重置</button>
      </div>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">微调</span>
      <div class="ec-slider-row">
        <span class="ec-slider-label">蓝光过滤</span>
        <input type="range" min="0" max="100" :value="blueLight" @input="onBlueLight" />
        <span class="ec-slider-val">{{ blueLight }}</span>
      </div>
      <div class="ec-slider-row">
        <span class="ec-slider-label">灰度</span>
        <input type="range" min="0" max="100" :value="grayscale" @input="onGrayscale" />
        <span class="ec-slider-val">{{ grayscale }}</span>
      </div>
      <div class="ec-slider-row">
        <span class="ec-slider-label">亮度遮罩</span>
        <input type="range" min="0" max="80" :value="brightness" @input="onBrightness" />
        <span class="ec-slider-val">{{ brightness }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useEyeCare, EYE_PRESETS } from '../modules/guard/eye-care'

const {
  enabled,
  blueLight,
  grayscale,
  brightness,
  load,
  toggleEnabled,
  setBlueLight,
  setGrayscale,
  setBrightness,
  applyPreset,
  reset,
} = useEyeCare()

onMounted(() => load())

function onBlueLight(e: Event) {
  setBlueLight(Number((e.target as HTMLInputElement).value))
}
function onGrayscale(e: Event) {
  setGrayscale(Number((e.target as HTMLInputElement).value))
}
function onBrightness(e: Event) {
  setBrightness(Number((e.target as HTMLInputElement).value))
}
</script>

<style scoped>
.ec-panel {
  margin: var(--hf-s-xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.ec-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ec-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.ec-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.ec-status {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.08);
  color: var(--text-dim);
}
.ec-status.on {
  background: rgba(var(--success-rgb), 0.15);
  color: var(--success);
}
.ec-block {
  padding: var(--hf-s-md) 0;
  border-top: 1px dashed var(--border);
}
.ec-block:first-of-type {
  border-top: none;
}
.ec-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
  margin-bottom: var(--hf-s-sm);
}
.ec-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ec-wrap {
  flex-wrap: wrap;
}
.ec-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ec-chip:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.ec-chip-icon {
  margin-right: var(--hf-s-xs);
}
.ec-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ec-btn:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.ec-btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--bg);
  font-weight: var(--hf-fw-semibold);
}
.ec-btn-primary:hover {
  color: var(--bg);
  opacity: 0.9;
}
.ec-slider-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-xs) 0;
}
.ec-slider-label {
  flex: 0 0 88px;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.ec-slider-row input[type='range'] {
  flex: 1;
  accent-color: var(--accent);
}
.ec-slider-val {
  flex: 0 0 34px;
  text-align: right;
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  font-variant-numeric: tabular-nums;
}
</style>
