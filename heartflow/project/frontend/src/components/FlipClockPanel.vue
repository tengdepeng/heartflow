<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useFlipClock, formatClock } from '../modules/flip-clock'

const { format, showSeconds, showDate, setFormat, toggleSeconds, toggleDate, reset } =
  useFlipClock()

const now = ref(new Date())
let timer: number | null = null

const parts = computed(() =>
  formatClock(now.value, {
    format: format.value,
    showSeconds: showSeconds.value,
    showDate: showDate.value,
  }),
)

const groups = computed(() => {
  const g: string[] = [parts.value.hh, parts.value.mm]
  if (showSeconds.value) g.push(parts.value.ss)
  return g
})

const dateText = computed(() => {
  const d = now.value
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`
})

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
})
</script>

<template>
  <section class="fcl-panel">
    <header class="hf-panel-head fcl-head">
      <div class="fcl-head-text">
        <span class="fcl-kicker">触角 · 时钟组件</span>
        <h3 class="hf-panel-title fcl-title">翻页数字时钟</h3>
      </div>
      <span v-if="format === '12h'" class="fcl-meridiem">{{ parts.meridiem }}</span>
    </header>

    <div class="fcl-stage">
      <div class="fcl-clock">
        <template v-for="(g, gi) in groups" :key="gi">
          <span v-if="gi > 0" class="fcl-colon" aria-hidden="true">:</span>
          <span class="fcl-card">
            <Transition name="fcl-flip" mode="out-in">
              <span :key="g" class="fcl-digits">{{ g }}</span>
            </Transition>
          </span>
        </template>
      </div>
      <div v-if="showDate" class="fcl-date">{{ dateText }}</div>
    </div>

    <div class="fcl-controls">
      <div class="fcl-field">
        <span class="fcl-label">制式</span>
        <div class="fcl-seg">
          <button type="button" :class="{ active: format === '24h' }" @click="setFormat('24h')">24 时</button>
          <button type="button" :class="{ active: format === '12h' }" @click="setFormat('12h')">12 时</button>
        </div>
      </div>
      <div class="fcl-field fcl-field-checks">
        <label class="fcl-check">
          <input type="checkbox" :checked="showSeconds" @change="toggleSeconds" />
          <span>显示秒</span>
        </label>
        <label class="fcl-check">
          <input type="checkbox" :checked="showDate" @change="toggleDate" />
          <span>显示日期</span>
        </label>
      </div>
    </div>

    <button class="fcl-reset" type="button" @click="reset">恢复默认</button>
  </section>
</template>

<style scoped>
.fcl-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.fcl-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.fcl-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.fcl-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }

.fcl-meridiem {
  flex: none;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.14);
  color: rgba(var(--accent-text-rgb), 0.9);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
}

.fcl-stage { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-md); padding: var(--hf-s-md) 0 var(--hf-s-xs); }

.fcl-clock { display: flex; align-items: center; gap: var(--hf-s-sm); }

.fcl-card {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  height: 92px;
  border-radius: var(--hf-r-lg);
  background: linear-gradient(180deg, #16121f, #0d0b14);
  box-shadow:
    0 8px 22px var(--hf-overlay-black-11),
    inset 0 0 0 1px rgba(var(--accent-rgb), 0.18);
  overflow: hidden;
  perspective: 420px;
}

.fcl-card::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: var(--hf-overlay-black-12);
}

.fcl-digits {
  font-size: var(--hf-f-7xl);
  font-weight: var(--hf-fw-bold);
  line-height: 1;
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.fcl-colon { font-size: var(--hf-f-6xl); font-weight: var(--hf-fw-bold); color: rgba(var(--accent-rgb), 0.85); }

.fcl-flip-enter-active { animation: fcl-flip-in calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth); }
.fcl-flip-leave-active { animation: fcl-flip-out calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth); }

@keyframes fcl-flip-in {
  from { transform: rotateX(-90deg); opacity: 0; }
  to { transform: rotateX(0deg); opacity: 1; }
}

@keyframes fcl-flip-out {
  from { transform: rotateX(0deg); opacity: 1; }
  to { transform: rotateX(90deg); opacity: 0; }
}

.fcl-date { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); letter-spacing: 0.04em; } /* W2: accent-rgb -> accent-text-rgb */

.fcl-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-md);
}

.fcl-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.fcl-field-checks { flex-direction: row; gap: var(--hf-s-lg); }

.fcl-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.fcl-seg { display: inline-flex; gap: var(--hf-s-xxs); padding: var(--hf-s-xxs); border-radius: var(--hf-r-sm); background: var(--hf-overlay-black-7); }

.fcl-seg button {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.fcl-seg button.active { background: var(--accent); color: var(--bg-primary); font-weight: var(--hf-fw-semibold); }

.fcl-check { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); cursor: pointer; }
.fcl-check input { accent-color: var(--accent); }

.fcl-reset {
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

.fcl-reset:hover { color: var(--text-primary); }

@media (max-width: 480px) {
  .fcl-card { width: 60px; height: 76px; }
  .fcl-digits { font-size: var(--hf-f-5xl); }
  .fcl-colon { font-size: var(--hf-f-4xl); }
}
</style>
