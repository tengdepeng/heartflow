<template>
  <section data-enter class="sleep-panel">
    <header class="hf-panel-head sp-head">
      <span class="hf-panel-title sp-title">😴 睡眠分期与债务</span>
      <span class="sp-hint">分期构成 · 目标对照</span>
    </header>
    <p class="sp-note">
      把夜里分成浅睡、深睡、REM 与清醒四段，看看构成；债务是「目标 − 实际」的累计对照，仅作参考，非医疗口径。
    </p>

    <!-- 分期堆叠条 -->
    <div class="sp-block" v-if="hasStages">
      <div class="sp-block-head">
        <span class="sp-block-title">最近一夜的构成</span>
        <span class="sp-block-sub">{{ latestDateLabel }} · {{ formatSleepDuration(latestTotal) }}</span>
      </div>
      <div class="sp-stack" role="img" :aria-label="stackAriaLabel">
        <span
          v-for="seg in bar.segments"
          :key="seg.key"
          class="sp-stack-seg"
          :style="{ width: seg.widthPercent + '%', background: seg.color }"
          :title="seg.label + ' ' + formatSleepDuration(seg.minutes)"
        ></span>
      </div>
      <ul class="sp-legend">
        <li v-for="s in breakdown.slices" :key="s.key" class="sp-legend-item">
          <span class="sp-dot" :style="{ background: s.color }"></span>
          <span class="sp-legend-label">{{ s.label }}</span>
          <span class="sp-legend-val">{{ formatSleepDuration(s.minutes) }}</span>
          <span class="sp-legend-pct">{{ s.percent }}%</span>
        </li>
      </ul>
    </div>
    <p class="sp-empty" v-else>
      还没有带分期的睡眠记录。下次记录睡眠时填上各段时长，就能看到夜里的构成。
    </p>

    <!-- 睡眠债务 -->
    <div class="sp-block">
      <div class="sp-block-head">
        <span class="sp-block-title">睡眠债务</span>
        <div class="sp-window-toggle">
          <button
            v-for="w in WINDOW_OPTIONS"
            :key="w"
            :class="['sp-win-btn', { on: windowDays === w }]"
            @click="windowDays = w"
          >{{ w }} 日</button>
        </div>
      </div>

      <div class="sp-goal-row">
        <span class="sp-goal-label">目标睡眠</span>
        <input
          v-model.number="goalHours"
          class="sp-goal-input"
          type="number"
          min="4"
          max="12"
          step="0.5"
          aria-label="目标睡眠小时"
          @change="commitGoal"
        />
        <span class="sp-goal-unit">小时</span>
      </div>

      <div class="sp-debt-summary" v-if="debt.hasData">
        <span class="sp-debt-num" :class="debtClass">{{ debtText }}</span>
        <span class="sp-debt-sub">近 {{ debt.windowDays }} 日 · 有记录 {{ debt.recordedDays }} 天 · 日均 {{ formatSleepDuration(debt.avgMinutes) }}</span>
      </div>
      <p class="sp-empty" v-else>近 {{ debt.windowDays }} 日还没有睡眠记录，先记一笔。</p>

      <!-- 逐日对照条（零线居中，向上=欠，向下=余） -->
      <div class="sp-debt-bars" v-if="debt.hasData">
        <div class="sp-debt-baseline"></div>
        <div
          v-for="d in debt.perDay"
          :key="d.date"
          class="sp-debt-col"
          :title="d.hasData ? d.date + ' ' + (d.delta >= 0 ? '欠 ' : '余 ') + formatSleepDuration(Math.abs(d.delta)) : d.date + ' 无记录'"
        >
          <span v-if="!d.hasData" class="sp-debt-none"></span>
          <span v-else class="sp-debt-bar" :class="d.delta >= 0 ? 'is-debt' : 'is-surplus'" :style="deltaStyle(d.delta)"></span>
        </div>
      </div>
    </div>

    <!-- 作息规律性 -->
    <div class="sp-block" v-if="regularity.hasData">
      <div class="sp-block-head">
        <span class="sp-block-title">作息规律性</span>
        <span class="sp-reg-level">{{ regularity.level }}</span>
      </div>
      <div class="sp-reg-grid">
        <div class="sp-reg-item">
          <span class="sp-reg-label">平均入睡</span>
          <span class="sp-reg-val">{{ regularity.bedtimeAvg ?? '—' }}</span>
          <span class="sp-reg-sub">波动 ±{{ regularity.bedtimeStdDev }} 分</span>
        </div>
        <div class="sp-reg-item">
          <span class="sp-reg-label">平均起床</span>
          <span class="sp-reg-val">{{ regularity.wakeTimeAvg ?? '—' }}</span>
          <span class="sp-reg-sub">波动 ±{{ regularity.wakeTimeStdDev }} 分</span>
        </div>
        <div class="sp-reg-item">
          <span class="sp-reg-label">样本</span>
          <span class="sp-reg-val">{{ regularity.sampleCount }}</span>
          <span class="sp-reg-sub">含时点记录</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  sleepStageBar,
  sleepStageBreakdown,
  computeSleepDebt,
  sleepRegularity,
  sleepSamplesFromLogs,
  formatSleepDuration,
} from '../modules/body/sleep-analysis'
import { DEFAULT_SLEEP_GOAL_MINUTES } from '../modules/body/types'

interface BodyLogLike {
  id: string
  type: string
  value: Record<string, any>
  at: string
}

const props = withDefaults(defineProps<{
  logs: BodyLogLike[]
  goalMinutes?: number
}>(), {
  goalMinutes: DEFAULT_SLEEP_GOAL_MINUTES,
})

const emit = defineEmits<{ (e: 'update:goalMinutes', value: number): void }>()

const windowDays = ref<7 | 14>(7)
const WINDOW_OPTIONS: readonly (7 | 14)[] = [7, 14]

const sleepLogs = computed(() => props.logs.filter(l => l.type === 'sleep'))
const samples = computed(() => sleepSamplesFromLogs(sleepLogs.value))

/** 最近一条带分期的睡眠记录（logs 为最新在前） */
const latestStaged = computed(() => sleepLogs.value.find(l => l.value?.stages) ?? null)
const hasStages = computed(() => {
  const s = latestStaged.value?.value?.stages
  return !!s && sleepStageBreakdown(s).hasData
})

const bar = computed(() => sleepStageBar(latestStaged.value?.value?.stages))
const breakdown = computed(() => sleepStageBreakdown(latestStaged.value?.value?.stages))
const latestTotal = computed(() => breakdown.value.totalMinutes)
const latestDateLabel = computed(() => {
  const at = latestStaged.value?.at
  if (!at) return ''
  const d = new Date(at)
  return `${d.getMonth() + 1}/${d.getDate()}`
})

const stackAriaLabel = computed(() =>
  bar.value.segments.map(s => `${s.label} ${formatSleepDuration(s.minutes)}`).join('，'),
)

const debt = computed(() => computeSleepDebt(samples.value, props.goalMinutes, windowDays.value))
const debtClass = computed(() => (debt.value.cumulativeMinutes > 0 ? 'is-debt' : debt.value.cumulativeMinutes < 0 ? 'is-surplus' : 'is-even'))
const debtText = computed(() => {
  const r = debt.value
  if (r.cumulativeMinutes > 0) return `净欠 ${formatSleepDuration(r.debtMinutes)}`
  if (r.cumulativeMinutes < 0) return `净余 ${formatSleepDuration(r.surplusMinutes)}`
  return '持平'
})

/** 逐日对照条：以零线居中，欠向上、余向下，幅度以目标为满格参照 */
function deltaStyle(delta: number): Record<string, string> {
  const goal = props.goalMinutes > 0 ? props.goalMinutes : DEFAULT_SLEEP_GOAL_MINUTES
  const pct = Math.min(50, (Math.abs(delta) / goal) * 50)
  return delta >= 0
    ? { height: `${pct}%`, bottom: '50%' }
    : { height: `${pct}%`, top: '50%' }
}

const regularity = computed(() => sleepRegularity(samples.value))

// ---- 目标睡眠编辑（小时 ↔ 分钟） ----
const goalHours = ref(Math.round((props.goalMinutes / 60) * 10) / 10)
watch(() => props.goalMinutes, (v) => {
  goalHours.value = Math.round((v / 60) * 10) / 10
})

function commitGoal() {
  const h = Number(goalHours.value)
  const minutes = Number.isFinite(h) && h >= 4 && h <= 12 ? Math.round(h * 60) : DEFAULT_SLEEP_GOAL_MINUTES
  goalHours.value = Math.round((minutes / 60) * 10) / 10
  if (minutes !== props.goalMinutes) emit('update:goalMinutes', minutes)
}
</script>

<style scoped>
.sleep-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.sp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.sp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.sp-hint { font-size: var(--hf-f-xs); color: var(--accent-text); }
.sp-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}
.sp-block {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.sp-block:last-child { margin-bottom: 0; }
.sp-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.sp-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.sp-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

/* 堆叠条 */
.sp-stack {
  display: flex;
  height: 18px;
  border-radius: var(--hf-r-xs);
  overflow: hidden;
  background: var(--hf-overlay-white-4);
}
.sp-stack-seg { height: 100%; transition: width var(--hf-motion-2xl); }

.sp-legend {
  list-style: none;
  margin: var(--hf-s-md) 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-xs) var(--hf-s-md);
}
.sp-legend-item { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); }
.sp-dot { width: 10px; height: 10px; border-radius: var(--hf-r-hair); flex-shrink: 0; }
.sp-legend-label { opacity: 0.85; }
.sp-legend-val { margin-left: auto; opacity: 0.7; }
.sp-legend-pct { width: 44px; text-align: right; opacity: 0.5; }

.sp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 债务 */
.sp-window-toggle { display: flex; gap: var(--hf-s-xs); }
.sp-win-btn {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-8);
  background: transparent;
  color: var(--w2-sp-win-btn-fg, inherit);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.sp-win-btn.on {
  background: rgba(107, 159, 196, 0.22);
  border-color: rgba(107, 159, 196, 0.45);
  color: #cfe0ff;
}
.sp-goal-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.sp-goal-label { opacity: 0.7; }
.sp-goal-input {
  width: 64px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.sp-goal-unit { opacity: 0.55; }

.sp-debt-summary { display: flex; flex-direction: column; gap: var(--hf-s-xxs); margin-bottom: var(--hf-s-sm); }
.sp-debt-num { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.sp-debt-num.is-debt { color: #d9a441; }
.sp-debt-num.is-surplus { color: var(--accent-cyan); }
.sp-debt-num.is-even { opacity: 0.75; }
.sp-debt-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

.sp-debt-bars {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: var(--hf-s-xxs);
  height: 72px;
}
.sp-debt-baseline {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  border-top: 1px dashed rgba(var(--hf-white-rgb), 0.16);
}
.sp-debt-col {
  position: relative;
  flex: 1;
  height: 100%;
}
.sp-debt-bar {
  position: absolute;
  left: 12%;
  right: 12%;
  border-radius: var(--hf-r-hair);
}
.sp-debt-bar.is-debt { background: rgba(217, 164, 65, 0.7); }
.sp-debt-bar.is-surplus { background: rgba(90, 184, 160, 0.7); }
.sp-debt-none {
  position: absolute;
  left: 40%;
  right: 40%;
  top: calc(50% - 1px);
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-9);
}

/* 规律性 */
.sp-reg-level {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(107, 159, 196, 0.18);
  color: #cfe0ff;
}
.sp-reg-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.sp-reg-item { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.sp-reg-label { font-size: var(--hf-f-xs); opacity: 0.55; }
.sp-reg-val { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.sp-reg-sub { font-size: var(--hf-f-micro); opacity: 0.5; }

@media (max-width: 639px) {
  .sp-legend { grid-template-columns: 1fr; }
  .sp-reg-grid { grid-template-columns: 1fr; gap: var(--hf-s-sm); }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .sp-win-btn { --w2-sp-win-btn-fg: #2f5fc0; }
[data-bg="light"] .sp-win-btn.on { color: #2f5fc0; } /* .on 硬编码 #cfe0ff 压变量，1.01→5.46 */
[data-bg="light"] .sp-goal-unit { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释，3.18→6.45 */
[data-bg="light"] .sp-empty { opacity: 0.8; } /* 0.55 稀释，3.69→8.1 */
[data-bg="light"] .sp-hint { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 2.51→7.88 与 rp-hint 同通道 */
</style>