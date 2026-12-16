<template>
  <section class="ss-panel" aria-label="日出日落自动启停">
    <div class="hf-panel-head ss-panel-head">
      <span class="hf-panel-title ss-panel-title">🌅 日出日落自动启停</span>
      <span class="hf-panel-sub ss-panel-sub">NOAA 太阳算法 · 本地计算</span>
      <span class="hf-panel-status ss-status" :class="{ on: autoEnabled }">{{ autoEnabled ? '自动已开' : '自动未开' }}</span>
    </div>

    <div class="ss-block">
      <span class="ss-block-label">自动启停</span>
      <div class="ss-row">
        <button class="hf-btn hf-btn--primary" @click="setAutoEnabled(!autoEnabled)">
          {{ autoEnabled ? '关闭自动启停' : '开启自动启停' }}
        </button>
        <span class="ss-hint">{{ nightNow ? '当前处于夜间，护眼应开启' : '当前处于白天，护眼应关闭' }}</span>
      </div>
    </div>

    <div class="ss-block">
      <span class="ss-block-label">位置（经纬度）</span>
      <div class="ss-row">
        <input v-model.number="latInput" type="number" step="0.01" min="-90" max="90" class="ss-input ss-num" placeholder="纬度" />
        <input v-model.number="lngInput" type="number" step="0.01" min="-180" max="180" class="ss-input ss-num" placeholder="经度" />
        <button class="hf-btn" :disabled="latInput === null || lngInput === null || !isFinite(latInput) || !isFinite(lngInput)" @click="applyLocation">定位</button>
        <button class="hf-btn" :disabled="lat === null && lng === null" @click="clearLocation()">清除</button>
      </div>
      <p v-if="lat === null || lng === null" class="ss-hint">未设置位置，将使用自定义夜间时段判断。</p>
      <div v-else class="ss-times">
        <span class="ss-time">日出 {{ fmt(sunrise) }}</span>
        <span class="ss-time">日落 {{ fmt(sunset) }}</span>
        <span v-if="nextMinutes > 0" class="ss-time">距下次切换 {{ nextMinutes }} 分钟</span>
      </div>
    </div>

    <div class="ss-block">
      <span class="ss-block-label">自定义夜间时段（无定位回退）</span>
      <div class="ss-row">
        <input :value="customNightStart ?? ''" type="time" class="ss-input" @change="onStartChange" />
        <span class="ss-sep">→</span>
        <input :value="customNightEnd ?? ''" type="time" class="ss-input" @change="onEndChange" />
      </div>
      <div class="ss-row">
        <span class="ss-block-label" style="margin:0">夜间预设</span>
        <select :value="autoPreset" class="ss-select" @change="onPresetChange">
          <option v-for="p in EYE_PRESETS" :key="p.id" :value="p.id">{{ p.icon }} {{ p.label }}</option>
        </select>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useSunSchedule } from '../modules/guard/sun-schedule'
import { EYE_PRESETS } from '../modules/guard/eye-care'

const {
  state,
  load,
  setLocation,
  clearLocation,
  setAutoEnabled,
  setAutoPreset,
  setCustomTimes,
  shouldEnableEyeCare,
  todayTimes,
  minutesToNext,
} = useSunSchedule()

onMounted(() => load())

const latInput = ref<number | null>(null)
const lngInput = ref<number | null>(null)

const autoEnabled = computed(() => state.value.autoEnabled)
const lat = computed(() => state.value.lat)
const lng = computed(() => state.value.lng)
const autoPreset = computed(() => state.value.autoPreset)
const customNightStart = computed(() => state.value.customNightStart)
const customNightEnd = computed(() => state.value.customNightEnd)

const nightNow = computed(() => shouldEnableEyeCare())
const nextMinutes = computed(() => minutesToNext())
const times = computed(() => todayTimes())
const sunrise = computed(() => times.value?.sunrise ?? null)
const sunset = computed(() => times.value?.sunset ?? null)

function fmt(d: Date | null): string {
  if (!d) return '--:--'
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function applyLocation() {
  if (latInput.value === null || lngInput.value === null) return
  if (!isFinite(latInput.value) || !isFinite(lngInput.value)) return
  setLocation(latInput.value, lngInput.value)
}

function onStartChange(e: Event) {
  const v = (e.target as HTMLInputElement).value || null
  setCustomTimes(v, state.value.customNightEnd)
}
function onEndChange(e: Event) {
  const v = (e.target as HTMLInputElement).value || null
  setCustomTimes(state.value.customNightStart, v)
}
function onPresetChange(e: Event) {
  setAutoPreset((e.target as HTMLSelectElement).value)
}
</script>

<style scoped>
.ss-panel {
  /* W2 deep: accent #7c6cf0 yields only 4.06 with pure white; local darker purple -> 6.7+ while light keeps --accent. */
  --w2-ss-primary-bg: #5a4ac8;
  margin: var(--hf-s-xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.ss-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ss-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.ss-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.ss-status {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.08);
  color: var(--text-dim);
}
.ss-status.on {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.15);
  color: var(--warning);
}
.ss-block {
  padding: var(--hf-s-md) 0;
  border-top: 1px dashed var(--border);
}
.ss-block:first-of-type {
  border-top: none;
}
.ss-block-label {
  display: inline-block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
  margin-bottom: var(--hf-s-sm);
}
.ss-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ss-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ss-btn:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.ss-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ss-btn-primary {
  background: var(--w2-ss-primary-bg);
  border-color: var(--w2-ss-primary-bg);
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  font-weight: var(--hf-fw-semibold);
}
.ss-btn-primary:hover {
  color: var(--bg);
  opacity: 0.9;
}
.ss-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-high);
  font-size: var(--hf-f-sm);
}
.ss-num {
  width: 90px;
}
.ss-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-high);
  font-size: var(--hf-f-sm);
}
.ss-sep {
  color: var(--text-dim);
  font-size: var(--hf-f-sm);
}
.ss-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.ss-times {
  display: flex;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ss-time {
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  font-variant-numeric: tabular-nums;
}

/* W2 guard 路由浅底对比度收编：浅底主按钮实为深靛底，文字须翻浅；深底 base 不动。 */
[data-bg="light"] .ss-panel { --w2-ss-primary-bg: var(--accent); }
[data-bg="light"] .ss-btn-primary { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.95); }
</style>
