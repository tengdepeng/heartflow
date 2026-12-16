<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import {
  useVerticalMarquee,
  MIN_INTERVAL_MS,
  MAX_INTERVAL_MS,
} from '../modules/vertical-marquee'

const {
  items,
  intervalMs,
  direction,
  paused,
  canAdd,
  addItem,
  removeItem,
  setIntervalMs,
  setDirection,
  togglePause,
  reset,
} = useVerticalMarquee()

const draft = ref('')
const active = ref(0)
const ROW = 44
let timer: number | null = null

function stopTimer() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function startTimer() {
  stopTimer()
  if (paused.value || items.value.length <= 1) return
  timer = window.setInterval(() => {
    const n = items.value.length
    if (n <= 1) return
    active.value = direction.value === 'up' ? (active.value + 1) % n : (active.value - 1 + n) % n
  }, intervalMs.value)
}

onMounted(startTimer)
onBeforeUnmount(stopTimer)
watch([intervalMs, paused, direction, items], startTimer, { deep: true })

const trackStyle = computed(() => ({ transform: `translateY(${-active.value * ROW}px)` }))

function submit() {
  if (addItem(draft.value)) {
    draft.value = ''
  }
}

function onRemove(index: number) {
  removeItem(index)
  if (active.value >= items.value.length) active.value = 0
}

function onRange(e: Event) {
  setIntervalMs(Number((e.target as HTMLInputElement).value))
}

function onReset() {
  reset()
  active.value = 0
}
</script>

<template>
  <section class="vmq-panel">
    <header class="hf-panel-head vmq-head">
      <div class="vmq-head-text">
        <span class="vmq-kicker">触角 · 公告轮播</span>
        <h3 class="hf-panel-title vmq-title">垂直跑马灯</h3>
      </div>
      <button
        class="vmq-pause"
        type="button"
        :class="{ 'is-paused': paused }"
        :aria-pressed="paused"
        @click="togglePause"
      >{{ paused ? '已暂停' : '播放中' }}</button>
    </header>

    <div class="vmq-viewport">
      <div class="vmq-track" :style="trackStyle">
        <div
          v-for="(it, i) in items"
          :key="i"
          class="vmq-row"
          :class="{ 'is-active': i === active }"
        >
          <span class="vmq-bullet">◆</span>
          <span class="vmq-text">{{ it }}</span>
        </div>
      </div>
      <div v-if="items.length === 0" class="vmq-empty">暂无轮播内容</div>
    </div>

    <div class="vmq-controls">
      <div class="vmq-field">
        <span class="vmq-label">方向</span>
        <div class="vmq-seg">
          <button type="button" :class="{ active: direction === 'up' }" @click="setDirection('up')">上滚</button>
          <button type="button" :class="{ active: direction === 'down' }" @click="setDirection('down')">下滚</button>
        </div>
      </div>
      <div class="vmq-field vmq-field-range">
        <span class="vmq-label">间隔 {{ (intervalMs / 1000).toFixed(1) }}s</span>
        <input
          class="vmq-range"
          type="range"
          :min="MIN_INTERVAL_MS"
          :max="MAX_INTERVAL_MS"
          :step="500"
          :value="intervalMs"
          @input="onRange"
        />
      </div>
    </div>

    <div class="vmq-add">
      <input
        v-model="draft"
        class="vmq-input"
        type="text"
        maxlength="40"
        placeholder="新增一条轮播文案"
        @keyup.enter="submit"
      />
      <button class="vmq-add-btn" type="button" :disabled="!canAdd || !draft.trim()" @click="submit">添加</button>
    </div>

    <ul class="vmq-list">
      <li v-for="(it, i) in items" :key="'l' + i" class="vmq-list-item">
        <span class="vmq-list-text">{{ it }}</span>
        <button class="vmq-del" type="button" @click="onRemove(i)">移除</button>
      </li>
    </ul>

    <button class="vmq-reset" type="button" @click="onReset">恢复默认</button>
  </section>
</template>

<style scoped>
.vmq-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.vmq-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.vmq-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-rgb), 0.85); }
.vmq-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }

.vmq-pause {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.vmq-pause.is-paused { background: rgba(var(--accent-rgb), 0.22); color: var(--text-primary); }

.vmq-viewport {
  position: relative;
  height: 132px;
  overflow: hidden;
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-6);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.1);
}

.vmq-track {
  transition: transform calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth);
  will-change: transform;
}

.vmq-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  height: 44px;
  padding: 0 var(--hf-s-lg);
  opacity: 0.42;
  transition: opacity var(--hf-motion-2xl) var(--hf-ease-base), color var(--hf-motion-2xl) var(--hf-ease-base);
}

.vmq-row.is-active { opacity: 1; }

.vmq-bullet { font-size: var(--hf-f-micro); color: var(--accent); opacity: 0.7; }

.vmq-text {
  font-size: var(--hf-f-sm);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vmq-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.vmq-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-lg);
  margin-top: var(--hf-s-md);
}

.vmq-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.vmq-field-range { flex: 1; min-width: 160px; }

.vmq-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }

.vmq-seg {
  display: inline-flex;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
}

.vmq-seg button {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.vmq-seg button.active { background: var(--accent); color: var(--bg-primary); font-weight: var(--hf-fw-semibold); }

.vmq-range { width: 100%; accent-color: var(--accent); }

.vmq-add { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }

.vmq-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}

.vmq-input::placeholder { color: rgba(var(--accent-rgb), 0.35); }

.vmq-add-btn {
  flex: none;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}

.vmq-add-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.vmq-list { list-style: none; margin: var(--hf-s-md) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }

.vmq-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-black-rgb), 0.14);
}

.vmq-list-text { font-size: var(--hf-f-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.vmq-del {
  flex: none;
  border: none;
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.vmq-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.vmq-reset {
  display: block;
  margin: var(--hf-s-md) auto 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.vmq-reset:hover { color: var(--text-primary); }
</style>
