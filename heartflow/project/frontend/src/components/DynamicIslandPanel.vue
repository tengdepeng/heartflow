<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useDynamicIsland, ISLAND_MODES, ISLAND_MODE_META } from '../modules/dynamic-island'
import type { IslandMode } from '../modules/dynamic-island'

const { mode, autoCycle, setMode, nextMode, toggleAutoCycle, reset } = useDynamicIsland()

const now = ref(new Date())
let clockTimer: number | null = null
let cycleTimer: number | null = null

const timeText = computed(() => {
  const d = now.value
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
})

const dateText = computed(() => {
  const d = now.value
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}月${p(d.getDate())}日`
})

function startClock() {
  stopClock()
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
}

function stopClock() {
  if (clockTimer !== null) {
    window.clearInterval(clockTimer)
    clockTimer = null
  }
}

function startCycle() {
  stopCycle()
  if (autoCycle.value) {
    cycleTimer = window.setInterval(() => nextMode(), 4000)
  }
}

function stopCycle() {
  if (cycleTimer !== null) {
    window.clearInterval(cycleTimer)
    cycleTimer = null
  }
}

onMounted(() => {
  startClock()
  startCycle()
})

onBeforeUnmount(() => {
  stopClock()
  stopCycle()
})

watch(autoCycle, startCycle)

function onPick(m: IslandMode) {
  setMode(m)
}
</script>

<template>
  <section class="dyl-panel">
    <header class="hf-panel-head dyl-head">
      <div class="dyl-head-text">
        <span class="dyl-kicker">触角 · 状态展示</span>
        <h3 class="hf-panel-title dyl-title">动态岛 · 状态胶囊</h3>
      </div>
      <button
        class="dyl-cycle"
        type="button"
        :class="{ 'is-on': autoCycle }"
        :aria-pressed="autoCycle"
        @click="toggleAutoCycle"
      >
        {{ autoCycle ? '自动轮播 · 开' : '自动轮播 · 关' }}
      </button>
    </header>

    <div class="dyl-stage">
      <div class="dyl-island" :class="`is-${mode}`">
        <span class="dyl-island-icon">{{ ISLAND_MODE_META[mode].icon }}</span>
        <div class="dyl-island-body">
          <template v-if="mode === 'clock'">
            <span class="dyl-island-main">{{ timeText }}</span>
            <span class="dyl-island-sub">{{ dateText }}</span>
          </template>
          <template v-else-if="mode === 'focus'">
            <span class="dyl-island-main">专注中 · 25:00</span>
            <span class="dyl-island-sub">保持节奏</span>
          </template>
          <template v-else-if="mode === 'notification'">
            <span class="dyl-island-main">3 条新通知</span>
            <span class="dyl-island-sub">点击查看</span>
          </template>
          <template v-else-if="mode === 'battery'">
            <span class="dyl-island-main">78%</span>
            <span class="dyl-island-sub">电量充足</span>
          </template>
          <template v-else>
            <span class="dyl-island-main">心流电台</span>
            <span class="dyl-island-sub">正在播放</span>
          </template>
        </div>
        <span v-if="mode === 'music'" class="dyl-bars" aria-hidden="true"><i /><i /><i /></span>
      </div>
    </div>

    <div class="dyl-modes">
      <button
        v-for="m in ISLAND_MODES"
        :key="m"
        type="button"
        class="dyl-mode"
        :class="{ 'is-active': m === mode }"
        @click="onPick(m)"
      >
        {{ ISLAND_MODE_META[m].icon }} {{ ISLAND_MODE_META[m].label }}
      </button>
    </div>

    <button class="dyl-reset" type="button" @click="reset">复位为默认</button>
  </section>
</template>

<style scoped>
.dyl-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(150, 130, 200, 0.28);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(38, 32, 54, 0.55), rgba(26, 22, 38, 0.5));
  box-shadow: var(--hf-shadow-md);
  color: #e6e0f4;
}

.dyl-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.dyl-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: #a892d8; opacity: 0.9; }
.dyl-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: #f0ecfa; }

.dyl-cycle {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(150, 130, 200, 0.4);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-7);
  color: #b8a8e0;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.dyl-cycle.is-on { background: rgba(150, 130, 200, 0.22); color: #ece6ff; }

.dyl-stage {
  display: flex;
  justify-content: center;
  padding: var(--hf-s-md) 0 var(--hf-s-xs);
}

.dyl-island {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-md);
  min-width: 128px;
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-badge);
  background: #0d0b14;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(150, 130, 200, 0.25);
  transition: min-width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth), padding calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base), border-radius calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.dyl-island.is-focus { min-width: 200px; border-radius: var(--hf-r-device); }
.dyl-island.is-notification { min-width: 176px; }
.dyl-island.is-music { min-width: 190px; border-radius: var(--hf-r-device); }

.dyl-island-icon { font-size: var(--hf-icon-md); line-height: 1; }

.dyl-island-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }

.dyl-island-main {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #f0ecfa;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dyl-island-sub { font-size: var(--hf-f-micro); letter-spacing: 0.06em; color: #8d82ad; white-space: nowrap; }

.dyl-bars { display: inline-flex; align-items: flex-end; gap: var(--hf-s-xxs); height: 16px; }
.dyl-bars i { width: 3px; height: 100%; border-radius: var(--hf-r-hair); background: #a892d8; animation: dyl-bar 0.9s var(--hf-ease-in-out) infinite; }
.dyl-bars i:nth-child(2) { animation-delay: var(--hf-motion-md); }
.dyl-bars i:nth-child(3) { animation-delay: var(--hf-motion-2xl); }

@keyframes dyl-bar {
  0%, 100% { transform: scaleY(0.4); }
  50% { transform: scaleY(1); }
}

.dyl-modes { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-lg); }

.dyl-mode {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(150, 130, 200, 0.3);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-6);
  color: #b8a8e0;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: border-color var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.dyl-mode.is-active { border-color: #a892d8; color: #f0ecfa; box-shadow: 0 0 0 1px #a892d8 inset; }

.dyl-reset {
  display: block;
  margin: var(--hf-s-md) auto 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(150, 130, 200, 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: #9c8fc4;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.dyl-reset:hover { color: #d8cff0; }
</style>
