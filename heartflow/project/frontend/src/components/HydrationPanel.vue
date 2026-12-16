<template>
  <section data-enter class="hydration-panel">
    <header class="hf-panel-head hp-head">
      <span class="hf-panel-title hp-title">💧 补水追踪</span>
      <span class="hp-hint">今日进度 · 参考目标</span>
    </header>
    <p class="hp-note">
      参考目标是「体重 × 30ml/kg + 活动量补偿」的估算，仅作进度对照，非医疗口径。
    </p>

    <!-- 进度环 -->
    <div class="hp-ring-row">
      <div class="hp-ring" role="img" :aria-label="ringAriaLabel">
        <svg viewBox="0 0 80 80" class="hp-ring-svg">
          <circle class="hp-ring-track" cx="40" cy="40" r="34" />
          <circle
            class="hp-ring-fill"
            :class="'is-' + progress.status"
            cx="40"
            cy="40"
            r="34"
            :stroke-dasharray="dashArray"
            stroke-dashoffset="0"
          />
        </svg>
        <div class="hp-ring-center">
          <span class="hp-ring-pct">{{ progress.percent }}%</span>
          <span class="hp-ring-sub">已记录</span>
        </div>
      </div>
      <div class="hp-ring-info">
        <span class="hp-intake">{{ formatWaterVolume(progress.intakeMl) }}</span>
        <span class="hp-goal">参考目标 {{ formatWaterVolume(progress.goalMl) }}</span>
        <span class="hp-advice">{{ advice }}</span>
      </div>
    </div>

    <!-- 参考目标编辑 -->
    <div class="hp-goal-row">
      <span class="hp-goal-label">参考目标</span>
      <input
        v-model.number="goalInput"
        class="hp-goal-input"
        type="number"
        min="500"
        max="6000"
        step="50"
        aria-label="每日饮水参考目标（ml）"
        @change="commitGoal"
      />
      <span class="hp-goal-unit">ml</span>
      <button class="hp-auto-btn" v-if="isOverride" @click="resetToAuto">按体重估算</button>
      <span class="hp-auto-tag" v-else>按体重估算</span>
    </div>

    <!-- 近 7 日补水 -->
    <div class="hp-days">
      <div class="hp-days-head">
        <span class="hp-days-title">近 7 日</span>
        <span class="hp-days-sub">记录 {{ recordedDays }} 天</span>
      </div>
      <div class="hp-bars" v-if="recordedDays > 0">
        <div
          v-for="d in days"
          :key="d.date"
          class="hp-bar-col"
          :title="d.hasData ? d.date + ' ' + formatWaterVolume(d.ml) : d.date + ' 无记录'"
        >
          <span v-if="!d.hasData" class="hp-bar-none"></span>
          <span v-else class="hp-bar" :style="{ height: barHeight(d.ml) }"></span>
        </div>
      </div>
      <p class="hp-empty" v-else>近 7 日还没有补水记录，记录后这里会出现逐日柱。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BodyMetric } from '../modules/body/types'
import {
  computeWaterGoal,
  hydrationProgress,
  hydrationAdvice,
  waterIntakeByDay,
  todayWaterIntake,
  todayExerciseMinutes,
  latestWeightKg,
  formatWaterVolume,
} from '../modules/body'

const props = withDefaults(defineProps<{
  metrics: BodyMetric[]
  /** 手动覆盖的参考目标（ml），0 = 按体重/活动量自动估算 */
  goalOverrideMl?: number
}>(), {
  goalOverrideMl: 0,
})

const emit = defineEmits<{ (e: 'update:goalOverrideMl', value: number): void }>()

const RING_RADIUS = 34
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const weightKg = computed(() => latestWeightKg(props.metrics))
const exerciseMin = computed(() => todayExerciseMinutes(props.metrics))
const autoGoal = computed(() => computeWaterGoal(weightKg.value, exerciseMin.value))

const isOverride = computed(() => props.goalOverrideMl > 0)
const effectiveGoal = computed(() => (isOverride.value ? props.goalOverrideMl : autoGoal.value))

const intake = computed(() => todayWaterIntake(props.metrics))
const progress = computed(() => hydrationProgress(intake.value, effectiveGoal.value))
const advice = computed(() => hydrationAdvice(progress.value))

const days = computed(() => waterIntakeByDay(props.metrics, 7))
const recordedDays = computed(() => days.value.filter(d => d.hasData).length)

const maxDayMl = computed(() => {
  const peak = days.value.reduce((m, d) => Math.max(m, d.ml), 0)
  return Math.max(effectiveGoal.value, peak, 1)
})

const dashArray = computed(() => {
  const len = (progress.value.percent / 100) * RING_CIRCUMFERENCE
  return `${len} ${RING_CIRCUMFERENCE}`
})

const ringAriaLabel = computed(() =>
  `今日已记录 ${formatWaterVolume(progress.value.intakeMl)}，参考目标 ${formatWaterVolume(progress.value.goalMl)}`,
)

function barHeight(ml: number): string {
  const pct = Math.min(100, (ml / maxDayMl.value) * 100)
  return `${Math.max(2, pct)}%`
}

// ---- 参考目标编辑（ml） ----
const goalInput = ref(effectiveGoal.value)
watch(effectiveGoal, (v) => { goalInput.value = v })

function commitGoal() {
  const v = Number(goalInput.value)
  const ml = Number.isFinite(v) && v > 0 ? Math.round(Math.max(500, Math.min(6000, v))) : 0
  goalInput.value = ml > 0 ? ml : autoGoal.value
  if (ml !== props.goalOverrideMl) emit('update:goalOverrideMl', ml)
}

function resetToAuto() {
  goalInput.value = autoGoal.value
  if (props.goalOverrideMl !== 0) emit('update:goalOverrideMl', 0)
}
</script>

<style scoped>
.hydration-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.hp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.hp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.hp-hint { font-size: var(--hf-f-xs); color: var(--accent-text); } /* 浅底 accent-blue 紫 3.22 → 主题感知 accent-text 深靛 ~14:1 */
.hp-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

/* 进度环 */
.hp-ring-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-md);
}
.hp-ring {
  position: relative;
  width: 92px;
  height: 92px;
  flex-shrink: 0;
}
.hp-ring-svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.hp-ring-track {
  fill: none;
  stroke: var(--hf-overlay-white-6);
  stroke-width: 7;
}
.hp-ring-fill {
  fill: none;
  stroke: #5ab8c4;
  stroke-width: 7;
  stroke-linecap: round;
  transition: stroke-dasharray calc(var(--hf-motion-2xl) + 100ms);
}
.hp-ring-fill.is-near { stroke: var(--accent-blue); }
.hp-ring-fill.is-reached { stroke: var(--accent-cyan); }
.hp-ring-fill.is-over { stroke: #c8a24a; }
.hp-ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.hp-ring-pct { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.hp-ring-sub { font-size: var(--hf-f-micro); opacity: 0.75; } /* 浅底 op0.55→0.75：3.69→~6.8:1 */
.hp-ring-info { display: flex; flex-direction: column; gap: var(--hf-s-xs); min-width: 0; }
.hp-intake { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); }
.hp-goal { font-size: var(--hf-f-xs); opacity: 0.7; }
.hp-advice { font-size: var(--hf-f-xs); line-height: 1.6; opacity: 0.62; }

/* 目标编辑 */
.hp-goal-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  font-size: var(--hf-f-xs);
}
.hp-goal-label { opacity: 0.7; }
.hp-goal-input {
  width: 72px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.hp-goal-unit { opacity: 0.75; } /* 浅底 op0.55→0.75：3.69→~6.8:1 */
.hp-auto-btn {
  margin-left: auto;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(107, 159, 196, 0.4);
  background: rgba(107, 159, 196, 0.16);
  color: #cfe0ff;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.hp-auto-tag { margin-left: auto; font-size: var(--hf-f-xs); opacity: 0.75; } /* 浅底 op0.45→0.75：2.78→~6.8:1 */

/* 近 7 日 */
.hp-days {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.hp-days-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.hp-days-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.hp-days-sub { font-size: var(--hf-f-xs); opacity: 0.75; } /* 浅底 op0.55→0.75：3.74→~6.8:1 */
.hp-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 64px;
}
.hp-bar-col {
  position: relative;
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.hp-bar {
  width: 60%;
  max-width: 22px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  background: linear-gradient(180deg, rgba(90, 184, 196, 0.75), rgba(90, 184, 196, 0.3));
  transition: height var(--hf-motion-2xl);
}
.hp-bar-none {
  width: 60%;
  max-width: 22px;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-9);
}
.hp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

@media (max-width: 639px) {
  .hp-ring-row { gap: var(--hf-s-md); }
  .hp-ring { width: 78px; height: 78px; }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .hp-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释 3.18→6.45 */
</style>