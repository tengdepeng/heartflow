<template>
  <section class="zgp" aria-label="时令元数据">
    <div class="hf-panel-head zgp-head">
      <span class="hf-panel-title zgp-title">🌤 时令元数据</span>
      <span class="hf-panel-sub zgp-sub">时辰 · 节气 · 季节 · 天气</span>
    </div>

    <!-- 当前时令 -->
    <div class="zgp-block">
      <span class="zgp-block-label">当前时令</span>
      <div class="zgp-now">
        <div class="zgp-now-item">
          <span class="zgp-now-big">{{ currentShichen.name }}</span>
          <span class="zgp-now-meta">{{ currentShichen.alias }} · {{ currentShichen.element }}时</span>
        </div>
        <div class="zgp-now-item">
          <span class="zgp-now-big">{{ currentTerm.icon }} {{ currentTerm.name }}</span>
          <span class="zgp-now-meta">{{ currentSeason }}季 · {{ currentTerm.desc }}</span>
        </div>
      </div>
      <p class="zgp-hint">{{ nowLabel }} · 十二时辰按 2 小时一段自动流转</p>
    </div>

    <!-- 十二时辰 -->
    <div class="zgp-block">
      <span class="zgp-block-label">十二时辰</span>
      <div class="zgp-ring">
        <button
          v-for="s in SHICHEN_LIST"
          :key="s.branch"
          class="zgp-ring-item"
          :class="{ on: s.branch === currentShichen.branch }"
          :title="`${s.alias}（${s.element}）`"
        >
          <span class="zgp-ring-branch">{{ s.branch }}</span>
          <span class="zgp-ring-alias">{{ s.alias }}</span>
        </button>
      </div>
    </div>

    <!-- 时令采集 -->
    <div class="zgp-block">
      <span class="zgp-block-label">时令采集</span>
      <div class="zgp-weather">
        <button
          v-for="w in WEATHER_PRESETS"
          :key="w.type"
          class="zgp-weather-item"
          :class="{ on: selectedWeather === w.type }"
          @click="selectedWeather = w.type"
        >
          <span class="zgp-weather-icon">{{ w.icon }}</span>
          <span class="zgp-weather-label">{{ w.label }}</span>
        </button>
      </div>
      <button class="zgp-collect" @click="handleCollect">采集当前时令</button>
      <template v-if="last">
        <div class="zgp-last">
          <span class="zgp-last-date">{{ last.date }} · {{ last.weekday }}</span>
          <span class="zgp-last-meta">
            {{ last.shichen }}时 · {{ last.solarTerm }} · {{ last.season }}季
            <template v-if="last.weather"> · {{ weatherPreset(last.weather).label }}</template>
          </span>
        </div>
      </template>
      <p v-else class="zgp-empty">尚未采集，点击「采集当前时令」生成今日时令快照。</p>
    </div>

    <!-- 偏好 -->
    <div class="zgp-block">
      <span class="zgp-block-label">偏好</span>
      <label class="zgp-pref">
        <input type="checkbox" :checked="pref.autoCollect" @change="toggleAutoCollect" />
        <span>新建日志时自动采集时令元数据</span>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  useZeitgeist,
  shichenForDate,
  solarTermOnDate,
  seasonForMonth,
  weatherPreset,
  SHICHEN_LIST,
  WEATHER_PRESETS,
} from '../modules/zeitgeist'
import type { WeatherType } from '../modules/zeitgeist'

const { pref, updatePref, collectNow, lastMeta } = useZeitgeist()

const now = ref(new Date())
const selectedWeather = ref<WeatherType | null>(null)

const currentShichen = computed(() => shichenForDate(now.value))
const currentTerm = computed(() => solarTermOnDate(now.value))
const currentSeason = computed(() => seasonForMonth(now.value.getMonth() + 1))
const nowLabel = computed(() => now.value.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }))
const last = computed(() => lastMeta())

function handleCollect(): void {
  collectNow(now.value, selectedWeather.value)
  selectedWeather.value = null
}

function toggleAutoCollect(e: Event): void {
  updatePref({ autoCollect: (e.target as HTMLInputElement).checked })
}
</script>

<style scoped>
.zgp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.zgp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.zgp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.zgp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.zgp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.zgp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.zgp-now {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.zgp-now-item {
  flex: 1;
  min-width: 120px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-panel, #1a1612);
}
.zgp-now-big {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.zgp-now-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.zgp-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0;
}
.zgp-ring {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--hf-s-xs);
}
.zgp-ring-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) var(--hf-s-xs);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: default;
}
.zgp-ring-item.on {
  border-color: var(--warning);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.zgp-ring-branch {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.zgp-ring-alias {
  font-size: var(--hf-f-xs);
}
.zgp-weather {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.zgp-weather-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
}
.zgp-weather-item.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.zgp-weather-icon {
  font-size: var(--hf-icon-sm);
}
.zgp-weather-label {
  font-size: var(--hf-f-xs);
}
.zgp-collect {
  align-self: flex-start;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-sm);
  background: var(--warning);
  color: #1a1a1a;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  cursor: pointer;
}
.zgp-last {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-panel, #1a1612);
}
.zgp-last-date {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.zgp-last-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.zgp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0;
}
.zgp-pref {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  cursor: pointer;
}
</style>
