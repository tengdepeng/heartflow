<script setup lang="ts">
import { ref, computed } from 'vue'
import { useDecisionWheel } from '../modules/decision-wheel'
import type { WheelOption } from '../modules/decision-wheel'

const { options, history, canSpin, addOption, removeOption, spin, clearHistory, resetOptions } =
  useDecisionWheel()

const SECTOR_COLORS = [
  '#c98a5a',
  '#8a9a7a',
  '#b5785f',
  '#a98a4f',
  '#7f9aa8',
  '#c46a5a',
  '#9a7fae',
  '#6f9c8c',
]

const rotation = ref(0)
const spinning = ref(false)
const result = ref<string | null>(null)
const newLabel = ref('')

const sectorAngle = computed(() => (options.value.length ? 360 / options.value.length : 360))

interface Sector {
  d: string
  fill: string
  label: string
  labelX: number
  labelY: number
  labelRot: number
}

function pointOnWheel(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180
  return { x: 100 + radius * Math.sin(rad), y: 100 - radius * Math.cos(rad) }
}

const sectors = computed<Sector[]>(() => {
  const list = options.value
  const n = list.length
  if (n < 2) return []
  const step = 360 / n
  const R = 100
  return list.map((opt, i) => {
    const a0 = i * step
    const a1 = a0 + step
    const p0 = pointOnWheel(a0, R)
    const p1 = pointOnWheel(a1, R)
    const large = step > 180 ? 1 : 0
    const mid = a0 + step / 2
    const lp = pointOnWheel(mid, 66)
    return {
      d: `M100,100 L${p0.x.toFixed(2)},${p0.y.toFixed(2)} A${R},${R} 0 ${large},1 ${p1.x.toFixed(2)},${p1.y.toFixed(2)} Z`,
      fill: SECTOR_COLORS[i % SECTOR_COLORS.length],
      label: opt.label.length > 7 ? `${opt.label.slice(0, 7)}…` : opt.label,
      labelX: lp.x,
      labelY: lp.y,
      labelRot: mid,
    }
  })
})

function doSpin() {
  if (spinning.value || !canSpin.value) return
  const res = spin()
  if (!res) return
  spinning.value = true
  result.value = null
  const step = sectorAngle.value
  const centerAngle = res.index * step + step / 2
  const desired = 360 - centerAngle
  const base = Math.floor(rotation.value / 360) * 360
  rotation.value = base + 360 * 6 + desired
  window.setTimeout(() => {
    spinning.value = false
    result.value = res.option.label
  }, 4200)
}

function onAdd() {
  if (addOption(newLabel.value)) newLabel.value = ''
}

function onRemove(opt: WheelOption) {
  if (spinning.value) return
  removeOption(opt.id)
}
</script>

<template>
  <section class="dw-panel">
    <header class="hf-panel-head dw-head">
      <div class="dw-head-text">
        <span class="dw-kicker">幕僚 · 决策</span>
        <h3 class="hf-panel-title dw-title">决定转盘</h3>
      </div>
      <span class="dw-count">{{ options.length }} 个选项</span>
    </header>

    <div class="dw-stage">
      <div class="dw-pointer" aria-hidden="true"></div>

      <div class="dw-wheel-wrap">
        <div
          v-if="sectors.length"
          class="dw-disc"
          :class="{ 'is-spinning': spinning }"
          :style="{ transform: `rotate(${rotation}deg)` }"
        >
          <svg class="dw-svg" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
            <circle cx="100" cy="100" r="100" fill="#241c16" />
            <path v-for="(s, i) in sectors" :key="i" :d="s.d" :fill="s.fill" stroke="rgba(20,14,10,0.55)" stroke-width="0.8" />
            <text
              v-for="(s, i) in sectors"
              :key="'t' + i"
              class="dw-sector-label"
              :x="s.labelX"
              :y="s.labelY"
              :transform="`rotate(${s.labelRot} ${s.labelX} ${s.labelY})`"
            >{{ s.label }}</text>
            <circle cx="100" cy="100" r="15" fill="#2f241b" stroke="rgba(212,163,90,0.6)" stroke-width="1.4" />
          </svg>
        </div>
        <p v-else class="dw-need">至少保留两个选项才能转盘。</p>
      </div>

      <button class="dw-spin" type="button" :disabled="!canSpin || spinning" @click="doSpin">
        {{ spinning ? '转…' : '转一转' }}
      </button>
    </div>

    <transition name="dw-pop">
      <p v-if="result" class="dw-result">转盘决定：<strong>{{ result }}</strong></p>
    </transition>

    <div class="dw-manage">
      <div class="dw-add">
        <input
          v-model="newLabel"
          class="dw-input"
          type="text"
          maxlength="20"
          placeholder="添加一个选项…"
          @keydown.enter="onAdd"
        />
        <button class="dw-add-btn" type="button" @click="onAdd">添加</button>
      </div>
      <ul class="dw-options">
        <li v-for="opt in options" :key="opt.id" class="dw-option">
          <span class="dw-option-label">{{ opt.label }}</span>
          <button
            class="dw-option-del"
            type="button"
            :disabled="options.length <= 2 || spinning"
            aria-label="移除选项"
            @click="onRemove(opt)"
          >×</button>
        </li>
      </ul>
      <button class="dw-reset" type="button" :disabled="spinning" @click="resetOptions">恢复默认选项</button>
    </div>

    <div class="dw-history">
      <div class="dw-history-head">
        <span class="dw-history-title">转动留痕</span>
        <button v-if="history.length" class="dw-history-clear" type="button" @click="clearHistory">清空</button>
      </div>
      <ul v-if="history.length" class="dw-history-list">
        <li v-for="h in history" :key="h.id" class="dw-history-item">
          <span class="dw-history-label">{{ h.label }}</span>
        </li>
      </ul>
      <p v-else class="dw-history-empty">还没有转过，试试手气。</p>
    </div>
  </section>
</template>

<style scoped>
.dw-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(212, 163, 90, 0.28);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(52, 40, 30, 0.55), rgba(36, 28, 22, 0.5));
  box-shadow: var(--hf-shadow-md);
  color: #f2e7d6;
}

.dw-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.dw-kicker {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.12em;
  color: #d4a35a;
  opacity: 0.9;
}

.dw-title {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: #f7eddb;
}

.dw-count {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(212, 163, 90, 0.16);
  font-size: var(--hf-f-xs);
  color: #e2c290;
  font-variant-numeric: tabular-nums;
}

.dw-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-sm) 0 var(--hf-s-xs);
}

.dw-pointer {
  position: absolute;
  top: var(--hf-s-xxs);
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 11px solid transparent;
  border-right: 11px solid transparent;
  border-top: 18px solid #d4a35a;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
  z-index: calc(var(--hf-z-raised) + 2);
}

.dw-wheel-wrap {
  position: relative;
  width: 220px;
  height: 220px;
}

.dw-disc {
  width: 100%;
  height: 100%;
  transition: transform 4.2s cubic-bezier(0.17, 0.67, 0.12, 1);
  will-change: transform;
}

.dw-svg { width: 100%; height: 100%; display: block; }

.dw-sector-label {
  fill: #fbf3e6;
  font-size: var(--hf-f-xs);
  text-anchor: middle;
  dominant-baseline: middle;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.dw-need {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  margin: 0;
  text-align: center;
  font-size: var(--hf-f-sm);
  color: #cbb79a;
}

.dw-spin {
  padding: var(--hf-s-sm) var(--hf-s-3xl);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 163, 90, 0.55);
  /* W2 deep: gradient was alpha 0.9 so probe fell through to page bg; opaque keeps real gold contrast. */
  background: linear-gradient(160deg, rgb(212, 163, 90), rgb(176, 126, 60));
  color: #2a1d10;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), box-shadow var(--hf-motion-sm) var(--hf-ease-base);
}

.dw-spin:hover:not(:disabled) { box-shadow: 0 0 16px rgba(212, 163, 90, 0.45); }
.dw-spin:active:not(:disabled) { transform: scale(0.95); }
.dw-spin:disabled { opacity: 0.45; cursor: not-allowed; }

.dw-result {
  margin: var(--hf-s-lg) 0 0;
  text-align: center;
  font-size: var(--hf-f-base);
  color: #e2c290;
}

.dw-result strong {
  color: #f7eddb;
  font-size: var(--hf-f-md);
}

.dw-pop-enter-active { transition: opacity calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base), transform calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base); }
.dw-pop-enter-from { opacity: 0; transform: translateY(6px); }

.dw-manage { margin-top: var(--hf-s-lg); }

.dw-add { display: flex; gap: var(--hf-s-sm); }

.dw-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.3);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), 0.22);
  color: #f2e7d6;
  font-size: var(--hf-f-sm);
}

.dw-input::placeholder { color: #a8937a; }

.dw-add-btn {
  flex: none;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(212, 163, 90, 0.4);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-7);
  color: #e2c290;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.dw-add-btn:hover { background: rgba(212, 163, 90, 0.18); }

.dw-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0 0;
  padding: 0;
  list-style: none;
}

.dw-option {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs) var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.26);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-5);
  font-size: var(--hf-f-xs);
  color: #e7d6bb;
}

.dw-option-del {
  width: 18px;
  height: 18px;
  line-height: 1;
  border: none;
  border-radius: 50%;
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
  color: #f0c6bb;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.dw-option-del:disabled { opacity: 0.35; cursor: not-allowed; }

.dw-reset {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: #c2ad8d;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.dw-reset:hover { color: #e2c290; }

.dw-history { margin-top: var(--hf-s-lg); border-top: 1px solid rgba(212, 163, 90, 0.16); padding-top: var(--hf-s-md); }

.dw-history-head { display: flex; align-items: center; justify-content: space-between; }

.dw-history-title { font-size: var(--hf-f-xs); letter-spacing: 0.1em; color: #d4a35a; opacity: 0.85; }

.dw-history-clear {
  border: none;
  background: none;
  color: #b39a78;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.dw-history-list { margin: var(--hf-s-sm) 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }

.dw-history-item {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(212, 163, 90, 0.12);
  font-size: var(--hf-f-xs);
  color: #dcc9a8;
}

.dw-history-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: #a8937a; }

/* W2 第九批-A：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本段仅在浅底生效（data-bg 挂在 documentElement 上，故必须用后代选择器；
   裸 [data-bg="light"] 会被 Vue scoped 编译成 [data-bg="light"][data-v-x] 而永不匹配）。
   改前/改后对比度实测值见各条尾注；口径与 probe_light_v5 一致。 */
[data-bg="light"] .dw-kicker { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 1.91→6.56（op 0.9） */
[data-bg="light"] .dw-title { color: rgb(var(--hf-ink-warm-232-221-208-rgb)); } /* 1.05→10.97 */
[data-bg="light"] .dw-count { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 1.38→7.66 */
[data-bg="light"] .dw-add-btn { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 1.04→5.32 */
[data-bg="light"] .dw-option-del { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); } /* 1.30→4.06（字形门槛 3:1） */
[data-bg="light"] .dw-option-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅底暖沙 1.12→深墨 6.02 */
[data-bg="light"] .dw-reset { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); } /* 1.96→11.18 */
[data-bg="light"] .dw-reset:hover { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* hover 同族金，避免浅底 hover 态回退 */
[data-bg="light"] .dw-history-title { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 1.84→5.75（op 0.85） */
[data-bg="light"] .dw-history-empty { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); } /* 2.66→11.18 */
</style>
