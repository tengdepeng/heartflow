<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import {
  useStandbyScene,
  SCENES,
  SCENE_META,
  MIN_IDLE_SECONDS,
  MAX_IDLE_SECONDS,
} from '../modules/standby-scene'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'

import { useBodyScrollLock } from '../composables/useBodyScrollLock'
const { scene, idleSeconds, enabled, setScene, setIdleSeconds, toggleEnabled, reset } =
  useStandbyScene()

const overlay = ref(false)
const idleTicks = ref(0)
let tick: number | null = null

function stopTick() {
  if (tick !== null) {
    window.clearInterval(tick)
    tick = null
  }
}

function startTick() {
  stopTick()
  tick = window.setInterval(() => {
    if (!enabled.value) {
      idleTicks.value = 0
      return
    }
    idleTicks.value += 1
    if (idleTicks.value >= idleSeconds.value) overlay.value = true
  }, 1000)
}

function onActivity() {
  idleTicks.value = 0
  if (overlay.value) overlay.value = false
}

// Esc 关闭契约：待机场景全屏遮罩（与「轻触任意处返回」同一出口）
// 本组件挂载早于页面内弹窗 ⇒ 弹窗在栈顶，Esc 不会被待机层抢走
useEscapeDismiss(() => overlay.value, onActivity)
useBodyScrollLock(() => overlay.value)

function preview() {
  idleTicks.value = 0
  overlay.value = true
}

function onIdleRange(e: Event) {
  setIdleSeconds(Number((e.target as HTMLInputElement).value))
}

onMounted(() => {
  document.addEventListener('pointermove', onActivity)
  document.addEventListener('keydown', onActivity)
  startTick()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointermove', onActivity)
  document.removeEventListener('keydown', onActivity)
  stopTick()
})

watch([enabled, idleSeconds], () => {
  idleTicks.value = 0
  if (!enabled.value) overlay.value = false
  startTick()
})

const sceneMeta = computed(() => SCENE_META[scene.value])
const idleLabel = computed(() => `${idleSeconds.value}s`)
</script>

<template>
  <section class="sbs-panel">
    <header class="sbs-head">
      <div class="sbs-head-text">
        <span class="sbs-kicker">触角 · 空闲氛围</span>
        <h3 class="sbs-title">空闲待机氛围场景</h3>
      </div>
      <button
        class="sbs-enable"
        type="button"
        :class="{ 'is-on': enabled }"
        :aria-pressed="enabled"
        @click="toggleEnabled"
      >{{ enabled ? '已启用' : '已关闭' }}</button>
    </header>

    <div class="sbs-stage" :class="`is-${scene}`">
      <div class="sbs-scene" :class="`is-${scene}`">
        <span class="sbs-scene-icon">{{ sceneMeta.icon }}</span>
        <span class="sbs-scene-hint">{{ sceneMeta.hint }}</span>
      </div>
    </div>

    <div class="sbs-scenes">
      <button
        v-for="id in SCENES"
        :key="id"
        type="button"
        class="sbs-scene-btn"
        :class="{ 'is-active': id === scene }"
        @click="setScene(id)"
      >{{ SCENE_META[id].icon }} {{ SCENE_META[id].label }}</button>
    </div>

    <div class="sbs-idle">
      <span class="sbs-label">静置 {{ idleLabel }} 后浮现</span>
      <input
        class="sbs-range"
        type="range"
        :min="MIN_IDLE_SECONDS"
        :max="MAX_IDLE_SECONDS"
        :step="5"
        :value="idleSeconds"
        @input="onIdleRange"
      />
    </div>

    <div class="sbs-actions">
      <button class="sbs-preview" type="button" @click="preview">立即预览</button>
      <button class="sbs-reset" type="button" @click="reset">恢复默认</button>
    </div>

    <div v-if="overlay" class="sbs-overlay" :class="`is-${scene}`" @click="onActivity">
      <div class="sbs-overlay-scene" :class="`is-${scene}`">
        <span class="sbs-overlay-icon">{{ sceneMeta.icon }}</span>
        <span class="sbs-overlay-hint">{{ sceneMeta.hint }}</span>
        <span class="sbs-overlay-tip">轻触任意处返回</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sbs-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.sbs-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.sbs-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.sbs-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }

.sbs-enable {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-7);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.sbs-enable.is-on { background: rgba(var(--accent-rgb), 0.2); color: var(--text-primary); }

.sbs-stage {
  height: 168px;
  border-radius: var(--hf-r-lg);
  overflow: hidden;
  background: #0b0912;
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.12);
}

.sbs-scene {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  overflow: hidden;
}

.sbs-scene-icon { font-size: var(--hf-f-6xl); animation: sbs-float 4s var(--hf-ease-in-out) infinite; }
.sbs-scene-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.sbs-scene.is-snow::before {
  content: '';
  position: absolute;
  inset: -50% 0;
  background-image: radial-gradient(2px 2px at 20% 30%, rgba(var(--hf-white-rgb), 0.8), transparent),
    radial-gradient(2px 2px at 70% 60%, rgba(var(--hf-white-rgb), 0.6), transparent),
    radial-gradient(1.5px 1.5px at 40% 80%, var(--hf-overlay-white-12), transparent),
    radial-gradient(1.5px 1.5px at 85% 20%, rgba(var(--hf-white-rgb), 0.5), transparent);
  background-size: 120px 120px;
}
.sbs-scene.is-snow::before,
.sbs-overlay-scene.is-snow::before {
  animation: sbs-snow 9s var(--hf-ease-linear) infinite;
}

.sbs-scene.is-aurora::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(120deg, rgba(90, 184, 160, 0.35), rgba(120, 100, 200, 0.35), rgba(90, 184, 160, 0.2));
  filter: blur(26px);
  animation: sbs-aurora 7s var(--hf-ease-in-out) infinite alternate;
}

.sbs-scene.is-pulse::before {
  content: '';
  position: absolute;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.4), transparent 70%);
  animation: sbs-pulse 3.4s var(--hf-ease-in-out) infinite;
}

.sbs-scene.is-keyboard::before {
  content: '▌';
  position: absolute;
  bottom: 26px;
  font-size: var(--hf-f-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  animation: sbs-caret 1.1s steps(1) infinite;
}

.sbs-scene.is-cat::before {
  content: '🌙';
  position: absolute;
  top: 18px;
  right: 26px;
  font-size: var(--hf-f-xl);
  opacity: 0.7;
  animation: sbs-float 6s var(--hf-ease-in-out) infinite;
}

@keyframes sbs-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}

@keyframes sbs-snow {
  from { transform: translateY(0); }
  to { transform: translateY(60px); }
}

@keyframes sbs-aurora {
  from { transform: translateX(-14px) scale(1.05); opacity: 0.7; }
  to { transform: translateX(14px) scale(1.15); opacity: 1; }
}

@keyframes sbs-pulse {
  0%, 100% { transform: scale(0.85); opacity: 0.5; }
  50% { transform: scale(1.15); opacity: 1; }
}

@keyframes sbs-caret {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}

.sbs-scenes { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }

.sbs-scene-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-6);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.sbs-scene-btn.is-active { border-color: var(--accent); color: var(--text-primary); box-shadow: 0 0 0 1px var(--accent) inset; }

.sbs-idle { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-lg); }
.sbs-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */
.sbs-range { width: 100%; accent-color: var(--accent); }

.sbs-actions { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }

.sbs-preview {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}

.sbs-reset {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}

.sbs-overlay {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-toast) - 1);
  display: flex;
  align-items: center;
  justify-content: center;
  background: #060409;
  cursor: pointer;
  animation: sbs-fade calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.sbs-overlay-scene {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  overflow: hidden;
}

.sbs-overlay-icon { font-size: 96px; animation: sbs-float 5s var(--hf-ease-in-out) infinite; }
.sbs-overlay-hint { font-size: var(--hf-f-base); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); letter-spacing: 0.08em; }
.sbs-overlay-tip { position: absolute; bottom: var(--hf-s-4xl); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }

.sbs-overlay-scene.is-snow::before {
  content: '';
  position: absolute;
  inset: -50% 0;
  background-image: radial-gradient(3px 3px at 20% 30%, rgba(var(--hf-white-rgb), 0.8), transparent),
    radial-gradient(3px 3px at 70% 60%, rgba(var(--hf-white-rgb), 0.6), transparent),
    radial-gradient(2px 2px at 40% 80%, var(--hf-overlay-white-12), transparent);
  background-size: 160px 160px;
}

.sbs-overlay-scene.is-aurora::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(120deg, rgba(90, 184, 160, 0.35), rgba(120, 100, 200, 0.35), rgba(90, 184, 160, 0.2));
  filter: blur(60px);
  animation: sbs-aurora 8s var(--hf-ease-in-out) infinite alternate;
}

.sbs-overlay-scene.is-pulse::before {
  content: '';
  position: absolute;
  width: 320px;
  height: 320px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.35), transparent 70%);
  animation: sbs-pulse 4s var(--hf-ease-in-out) infinite;
}

@keyframes sbs-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
