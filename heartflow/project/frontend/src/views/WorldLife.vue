<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance wl">
    <!-- 氛围背景层：世界 · 昼夜与天气 -->
    <div data-enter class="wl-ambient" aria-hidden="true">
      <div class="wl-glow wl-glow--top"></div>
      <div class="wl-glow wl-glow--bottom"></div>
      <div class="wl-orb" aria-hidden="true">
        <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.8" opacity="0.05">
            <circle cx="100" cy="100" r="60" />
            <circle cx="100" cy="100" r="80" />
            <ellipse cx="100" cy="100" rx="60" ry="20" />
            <ellipse cx="100" cy="100" rx="20" ry="60" />
            <line x1="100" y1="20" x2="100" y2="180" />
            <line x1="20" y1="100" x2="180" y2="100" />
          </g>
        </svg>
      </div>
    </div>

    <!-- Header -->
    <RoomLayout
      :title="roomData?.name"
      kicker="让世界呼吸——昼夜交替、天气流转、世代传承"
      :subtitle="roomData?.description"
      align="center"
      data-enter
    >
      <template #breadcrumb>
        <div class="breadcrumb-row">
          <button class="breadcrumb-link" @click="nav.enterRoom('home-space')">
            <RoomGlyph class="breadcrumb-home-icon" room-id="home-space" fallback="🏠" />
            <span>家</span>
          </button>
          <span class="breadcrumb-sep">›</span>
          <span class="breadcrumb-link current">
            <RoomGlyph class="breadcrumb-icon" room-id="world-life" :fallback="roomData?.icon" />
            <span>{{ roomData?.name }}</span>
          </span>
        </div>
      </template>

    <!-- 当前世界状态 -->
    <section data-enter class="wl-section">
      <div class="wl-now">
        <div class="wl-now-card">
          <span class="wl-now-icon">{{ day.phaseInfo.value.icon }}</span>
          <div class="wl-now-body">
            <span class="wl-now-label">昼夜</span>
            <span class="wl-now-value">{{ day.phaseInfo.value.label }}</span>
            <span class="wl-now-sub">{{ day.phaseInfo.value.startHour }}:00 – {{ day.phaseInfo.value.endHour }}:00</span>
          </div>
        </div>
        <div class="wl-now-card">
          <span class="wl-now-icon">{{ weather.weather.value.icon }}</span>
          <div class="wl-now-body">
            <span class="wl-now-label">天气</span>
            <span class="wl-now-value">{{ weather.weather.value.label }}</span>
            <span class="wl-now-sub">强度 {{ Math.round(weather.weatherIntensity.value * 100) }}%</span>
          </div>
        </div>
        <div class="wl-now-card">
          <span class="wl-now-icon">🌱</span>
          <div class="wl-now-body">
            <span class="wl-now-label">世代</span>
            <span class="wl-now-value">{{ legacy.currentGeneration.value ? '第' + legacy.currentGeneration.value.number + '代' : '尚未开启' }}</span>
            <span class="wl-now-sub">{{ legacy.currentGeneration.value?.carrierName ?? '等待第一位载体' }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 昼夜循环 -->
    <section data-enter class="wl-section">
      <h3 class="wl-section-title">🌗 昼夜循环</h3>
      <div class="wl-ctrl-row">
        <label class="wl-switch">
          <input type="checkbox" :checked="day.enabled.value" @change="toggleDayNight" />
          <span class="wl-switch-track"></span>
          <span class="wl-switch-label">启用昼夜循环</span>
        </label>
        <span v-if="day.overridePhase.value" class="hf-panel-status wl-badge">手动覆盖：{{ day.phaseInfo.value.label }}</span>
      </div>
      <div class="wl-phases">
        <button
          v-for="p in day.allPhases"
          :key="p.phase"
          class="wl-phase"
          :class="{ active: day.currentPhase.value === p.phase }"
          @click="overridePhase(p.phase)"
        >
          <span class="wl-phase-icon">{{ p.icon }}</span>
          <span class="wl-phase-label">{{ p.label }}</span>
        </button>
      </div>
      <div class="wl-progress">
        <div class="wl-progress-track">
          <i :style="{ width: (day.phaseProgress.value * 100) + '%' }"></i>
        </div>
        <span class="wl-progress-label">本时段进度 {{ Math.round(day.phaseProgress.value * 100) }}% · 下一时段 {{ day.nextPhase.value.icon }} {{ day.nextPhase.value.label }}</span>
      </div>
      <div class="wl-ctrl-row">
        <button v-if="day.overridePhase.value" class="hf-btn hf-btn--ghost" @click="clearOverride">恢复跟随实际时间</button>
      </div>
    </section>

    <!-- 天气系统 -->
    <section data-enter class="wl-section">
      <h3 class="wl-section-title">🌦 天气系统</h3>
      <div class="wl-ctrl-row">
        <label class="wl-switch">
          <input type="checkbox" :checked="weather.autoCycle.value" @change="toggleAutoWeather" />
          <span class="wl-switch-track"></span>
          <span class="wl-switch-label">自动循环天气</span>
        </label>
        <button class="hf-btn hf-btn--ghost" @click="randomWeather">🎲 随机天气</button>
        <button class="hf-btn hf-btn--ghost" @click="nextWeather">⏭ 下一个</button>
      </div>
      <div class="wl-weathers">
        <button
          v-for="w in weather.allWeatherTypes"
          :key="w.type"
          class="wl-weather"
          :class="{ active: weather.currentWeather.value === w.type }"
          @click="setWeather(w.type)"
        >
          <span class="wl-weather-icon">{{ w.icon }}</span>
          <span class="wl-weather-label">{{ w.label }}</span>
        </button>
      </div>
      <div class="wl-intensity">
        <span class="wl-intensity-label">强度</span>
        <input
          type="range" min="0" max="100" :value="Math.round(weather.weatherIntensity.value * 100)"
          class="wl-range" @input="setIntensity(Number(($event.target as HTMLInputElement).value) / 100)"
        aria-label="世界生命强度" />
        <span class="wl-intensity-value">{{ Math.round(weather.weatherIntensity.value * 100) }}%</span>
      </div>
      <!-- 节气气候参考：本地历法推演（非实时观测）。默认开可关；采纳须用户主动，绝不自动覆盖手动天气 -->
      <div class="wl-ctrl-row">
        <label class="wl-switch">
          <input type="checkbox" :checked="hint.enabled.value" @change="toggleSeasonalHint" />
          <span class="wl-switch-track"></span>
          <span class="wl-switch-label">节气气候参考（本地推演）</span>
        </label>
      </div>
      <div v-if="hint.enabled.value" class="wl-seasonal">
        <div class="wl-seasonal-info">
          <span class="wl-seasonal-icon">🗓</span>
          <div class="wl-seasonal-body">
            <span class="wl-seasonal-value">{{ seasonalSuggestion.label }}</span>
            <span class="wl-seasonal-note">本地历法推演 · 非实时观测 · 采纳后才生效</span>
          </div>
        </div>
        <button class="hf-btn" @click="adoptSeasonal">采纳此天气</button>
      </div>
    </section>

    <!-- 世界传承 -->
    <section data-enter class="wl-section">
      <h3 class="wl-section-title">🕊 世界传承</h3>
      <div v-if="legacy.legacy.value.totalGenerations" class="wl-legacy-stats">
        <div class="wl-legacy-stat">
          <b>{{ legacy.legacy.value.totalGenerations }}</b>
          <span>世代</span>
        </div>
        <div class="wl-legacy-stat">
          <b>{{ legacy.legacy.value.totalInheritedSeeds }}</b>
          <span>传承种子</span>
        </div>
        <div class="wl-legacy-stat">
          <b>{{ legacy.legacy.value.totalInheritedWills }}</b>
          <span>传承遗志</span>
        </div>
      </div>
      <LegacyThreads v-if="legacyNodes.length" :generations="legacyNodes" />
      <div v-if="legacy.currentGeneration.value" class="wl-gen-current">
        <span class="wl-gen-icon">🌱</span>
        <div class="wl-gen-body">
          <span class="wl-gen-name">第{{ legacy.currentGeneration.value.number }}代 · {{ legacy.currentGeneration.value.carrierName }}</span>
          <span class="wl-gen-meta">
            {{ legacy.currentGeneration.value.seedCount }} 种子 · {{ legacy.currentGeneration.value.focusMinutes }} 分钟 · {{ legacy.currentGeneration.value.flowerCount }} 花
          </span>
        </div>
      </div>
      <div v-if="legacy.pastGenerations.value.length" class="wl-gen-list">
        <div v-for="g in [...legacy.pastGenerations.value].sort((a, b) => b.number - a.number)" :key="g.id" class="wl-gen-item">
          <span class="wl-gen-icon">🪦</span>
          <div class="wl-gen-body">
            <span class="wl-gen-name">第{{ g.number }}代 · {{ g.carrierName }}</span>
            <span class="wl-gen-meta">
              {{ g.inheritedSeedCount }} 种子 → 传承 · {{ g.willIds.length }} 遗志
            </span>
          </div>
        </div>
      </div>
      <div v-if="narrative.length" class="wl-narrative">
        <p v-for="(line, i) in narrative" :key="i">{{ line }}</p>
      </div>
      <!-- 开启新世代：真实数据驱动，用户主动点击才生成（零强制） -->
      <div class="wl-newgen" data-test="wl-newgen">
        <div class="wl-newgen-title">🌱 开启新世代</div>
        <div class="wl-newgen-row">
          <select v-model="legacyCarrierId" class="wl-newgen-select" data-test="wl-newgen-carrier" aria-label="新世代继承载体" >
            <option value="">选择一位真实载体…</option>
            <option v-for="c in availableCarriers" :key="c.id" :value="c.id">{{ c.name }} · {{ c.beadCount }} 珠</option>
          </select>
          <button class="hf-btn" data-test="wl-newgen-btn" :disabled="needsCarrierGuide || !legacyCarrierId" @click="openNewGeneration">诞生新世代</button>
        </div>
        <p v-if="needsCarrierGuide" class="wl-newgen-guide">尚未有载体。请先在念珠载体页创建一位真实载体，再来开启传承。</p>
        <p v-else class="wl-newgen-note">新世代会继承当前未传承的遗志（只读引用做快照，不改原数据）。</p>
        <p v-if="legacyHint" class="wl-newgen-hint" data-test="wl-newgen-hint">{{ legacyHint }}</p>
      </div>
      <EmptyState
        v-if="!legacyNodes.length"
        icon="🌱"
        title="世界尚未开启传承"
        hint="当第一位载体退休、新载体诞生时，世代将在此记录。"
        :glow="false"
        cta-label=""
      />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import RoomGlyph from '../components/RoomGlyph.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomNavigation } from '../composables/useRoomNavigation'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import LegacyThreads from '../components/LegacyThreads.vue'
import { useDayNightCycle, useWeather, useWorldLegacy, useSeasonalWeatherHint } from '../modules/world-life'
import type { DayPhase } from '../modules/world-life'
import type { WeatherType } from '../modules/world-life'
import { useCarrier } from '../modules/carrier'
import { useWill } from '../modules/will'
import { getRoom } from '../engine/room-graph'

const { entranceClass, entranceRef } = useViewEntrance()
const nav = useRoomNavigation()
const roomData = computed(() => getRoom('world-life'))

const day = useDayNightCycle()
const weather = useWeather()
const legacy = useWorldLegacy()
const hint = useSeasonalWeatherHint()
const carrierStore = useCarrier()
const willStore = useWill()

const narrative = computed(() => legacy.generateLegacyNarrative())

/**
 * 开启新世代：补 beginNewGeneration 零 UI 调用者的孤儿。
 * 载体与遗志 id 全部来自用户真实数据；只读引用做快照，不改其他模块数据。
 * 时间种子继承是独立系统（TimeSeed ≠ 情绪种子），此处不混用、不造假，世代 seedCount 从 0 起算。
 * 用户主动点击才生成，零强制。
 */
const legacyCarrierId = ref('')
const legacyHint = ref('')
const availableCarriers = computed(() => carrierStore.carriers.value)
function openNewGeneration(): void {
  const c = availableCarriers.value.find(x => x.id === legacyCarrierId.value)
  if (!c) { legacyHint.value = '请先选择一个真实载体'; return }
  const willIds = willStore.uninheritedWills.value.map(w => w.id)
  legacy.beginNewGeneration(c, [], willIds)
  legacyHint.value = `第 ${legacy.legacy.value.totalGenerations} 代已开启 · 传承 ${willIds.length} 份遗志`
  legacyCarrierId.value = ''
}
const needsCarrierGuide = computed(() => availableCarriers.value.length === 0)
/** 传承光丝数据：从真实世代派生（推导边不落库），按代序升序 */
const legacyNodes = computed(() =>
  [...legacy.generations.value]
    .sort((a, b) => a.number - b.number)
    .map(g => ({ id: g.id, label: `第${g.number}代 · ${g.carrierName}`, endedAt: g.endedAt, seedCount: g.inheritedSeedCount, willCount: g.willIds.length })),
)
/** 节气建议随当前日期计算（只读，非实时观测） */
const seasonalSuggestion = computed(() => hint.suggestionOf())

function toggleSeasonalHint() {
  hint.setEnabled(!hint.enabled.value)
}
function adoptSeasonal() {
  const t = hint.adopt()
  if (t) setWeather(t)
}

function toggleDayNight() {
  if (day.enabled.value) day.disable()
  else day.enable()
}
function overridePhase(p: DayPhase) {
  day.setOverride(p)
}
function clearOverride() {
  day.setOverride(null)
}
function toggleAutoWeather() {
  if (weather.autoCycle.value) weather.stopAutoCycle()
  else weather.startAutoCycle()
}
function randomWeather() {
  weather.randomWeather()
}
function nextWeather() {
  weather.nextWeather()
}
function setWeather(t: WeatherType) {
  weather.setWeather(t)
}
function setIntensity(v: number) {
  weather.setIntensity(v)
}

onMounted(() => {
  day.load()
  weather.load()
  legacy.load()
  hint.load()
  carrierStore.load()
  willStore.load()
  if (day.enabled.value) day.start()
})
onUnmounted(() => {
  day.stop()
})
</script>

<style scoped>
.wl { position: relative; max-width: 860px; margin: 0 auto; padding: 0 0 var(--hf-s-6xl); }
.wl-ambient { position: fixed; inset: 0; z-index: var(--hf-z-base); pointer-events: none; overflow: hidden; }
.wl-glow { position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.14; }
.wl-glow--top { width: 420px; height: 420px; top: -120px; right: -80px; background: var(--accent-blue); }
.wl-glow--bottom { width: 380px; height: 380px; bottom: -100px; left: -80px; background: var(--accent2); }
.wl-orb { position: absolute; left: 8%; top: 16%; opacity: 0.5; }

.wl-section { position: relative; z-index: var(--hf-z-raised); margin-bottom: var(--hf-s-xl); padding: var(--hf-s-lg) var(--hf-s-xl); border-radius: var(--hf-r-lg); background: var(--card-bg, rgba(18, 14, 11, 0.6)); border: 1px solid var(--border, rgba(255, 255, 255, 0.08)); }
.wl-section-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); margin: 0 0 var(--hf-s-md); }

.wl-now { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }
.wl-now-card { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.wl-now-icon { font-size: var(--hf-icon-lg); }
.wl-now-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wl-now-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.wl-now-value { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wl-now-sub { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.wl-ctrl-row { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.wl-switch { display: flex; align-items: center; gap: var(--hf-s-sm); cursor: pointer; }
.wl-switch input { display: none; }
.wl-switch-track { width: 34px; height: 18px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); position: relative; transition: all var(--hf-motion-md); }
.wl-switch-track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); transition: all var(--hf-motion-md); }
.wl-switch input:checked + .wl-switch-track { background: rgba(var(--accent-rgb), 0.35); }
.wl-switch input:checked + .wl-switch-track::after { left: 18px; background: var(--accent, #d4a574); }
.wl-switch-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); }
.wl-badge { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: var(--warning); }

.wl-phases { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.wl-phase { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); cursor: pointer; transition: all var(--hf-motion-md); }
.wl-phase:hover { border-color: rgba(var(--accent-rgb), 0.3); }
.wl-phase.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.12); }
.wl-phase-icon { font-size: var(--hf-icon-sm); }
.wl-phase-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.wl-progress { margin-bottom: var(--hf-s-md); }
.wl-progress-track { height: 6px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); overflow: hidden; margin-bottom: var(--hf-s-xs); }
.wl-progress-track i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, var(--accent2), var(--warning)); transition: width var(--hf-motion-xl) var(--hf-ease-base); }
.wl-progress-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.wl-weathers { display: grid; grid-template-columns: repeat(8, 1fr); gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.wl-weather { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xxs); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); cursor: pointer; transition: all var(--hf-motion-md); }
.wl-weather:hover { border-color: rgba(var(--accent-rgb), 0.3); }
.wl-weather.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.12); }
.wl-weather-icon { font-size: var(--hf-icon-micro); }
.wl-weather-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.wl-intensity { display: flex; align-items: center; gap: var(--hf-s-sm); }
.wl-intensity-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.wl-range { flex: 1; accent-color: var(--warning); }
.wl-intensity-value { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); width: 36px; text-align: right; font-variant-numeric: tabular-nums; }

.wl-seasonal { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); flex-wrap: wrap; margin-top: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.06); border: 1px dashed rgba(var(--accent-rgb), 0.25); }
.wl-seasonal-info { display: flex; align-items: center; gap: var(--hf-s-sm); }
.wl-seasonal-icon { font-size: var(--hf-icon-sm); }
.wl-seasonal-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wl-seasonal-value { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wl-seasonal-note { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.wl-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.wl-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.wl-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.wl-btn--ghost:hover { border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent); background: rgba(var(--accent-rgb), 0.08); }

.wl-legacy-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.wl-legacy-stat { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.wl-legacy-stat b { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wl-legacy-stat span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }

.wl-gen-current, .wl-gen-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); margin-bottom: var(--hf-s-xs); }
.wl-gen-current { border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25); }
.wl-gen-icon { font-size: var(--hf-icon-sm); }
.wl-gen-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wl-gen-name { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.wl-gen-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }

.wl-narrative { margin-top: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05); border: 1px dashed rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); }
.wl-narrative p { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); margin: 0 0 var(--hf-s-xs); line-height: 1.6; }
.wl-narrative p:last-child { margin-bottom: 0; }

/* 开启新世代 */
.wl-newgen { margin-top: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--accent-rgb), 0.18); }
.wl-newgen-title { font-size: var(--hf-f-sm); color: var(--accent-text, var(--accent)); margin-bottom: var(--hf-s-sm); }
.wl-newgen-row { display: flex; gap: var(--hf-s-sm); align-items: center; flex-wrap: wrap; }
.wl-newgen-select { flex: 1; min-width: 160px; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.wl-newgen-select:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.wl-newgen-note, .wl-newgen-guide, .wl-newgen-hint { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); line-height: 1.6; }
.wl-newgen-note { color: var(--text-low, rgba(232, 221, 208, 0.4)); }
.wl-newgen-guide { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.wl-newgen-hint { color: var(--accent-text, var(--accent)); }
.wl-btn:disabled { opacity: 0.35; cursor: not-allowed; }

/* 已迁共享 EmptyState */

@media (max-width: 639px) {
  .wl { padding: 0 0 var(--hf-s-5xl); }
  .wl-now { grid-template-columns: 1fr; }
  .wl-phases { grid-template-columns: repeat(3, 1fr); }
  .wl-weathers { grid-template-columns: repeat(4, 1fr); }
  /* 面包屑行避让常驻顶左的 GlobalDropDrawer grip（fixed; left:12px; 约 104px 宽，右沿 x≈116）：
     原居中布局在窄屏左端会压到 grip，改为左对齐并右移让位。 */
  .breadcrumb-row { justify-content: flex-start; padding-left: calc(120px + env(safe-area-inset-left, 0px)); }
}

/* W2 world-life 浅底清零：暖墨 rgba(232,221,208,α0.4~0.7) 压浅底 rgb(252,251,249)/rgb(225,223,234)
   仅 1.01~1.19:1；浅底统一改深墨 rgba(62,52,40,0.9)（实测最低约 6.86:1）。
   .wl-btn 基色 var(--accent,#d4a574) 在浅底过亮 ⇒ 深金 #7a5916；「⏭ 下一个」同时带 ghost 类，
   其 α0.6 暖墨由 .wl-btn--ghost 声明，故单独覆写 ghost（本块在末尾，优先级高于 ghost 原声明）。
   深底 base 全部不动（值守恒）。scope map 把这 25 条全误挂 EmptyState.vue（159 行小组件无这些 class），
   真源在本文件：grep 类名唯一定义 + 模板原文 text 样本（昼夜/晴天/黎明/⏭ 下一个）三重确认。 */
[data-bg="light"] .wl-now-label,
[data-bg="light"] .wl-now-sub,
[data-bg="light"] .wl-switch-label,
[data-bg="light"] .wl-phase-label,
[data-bg="light"] .wl-weather-label,
[data-bg="light"] .wl-progress-label,
[data-bg="light"] .wl-intensity-label,
[data-bg="light"] .wl-intensity-value,
[data-bg="light"] .wl-seasonal-note { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .wl-seasonal-value { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.92); }
[data-bg="light"] .wl-btn { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .wl-btn--ghost { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
/* 8 条 icon（☀️🌤️☁️🌧️⛈️❄️🌫️）在 gate 探针下另报：.wl-phase/.wl-weather 是 <button>
   且无 color 声明 ⇒ 取 UA ButtonText（本机实测 rgb(255,255,255)）压浅底 1.04:1。
   注入 `*{transition:none;animation:none}` 后仍是白 ⇒ 非过渡/动画中间态，是真失败。
   浅底给按钮显式深墨，icon span 继承即达标；label 自有 color 不受影响。深底 base 不动。 */
[data-bg="light"] .wl-phase,
[data-bg="light"] .wl-weather { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>