<template>
  <section data-enter class="recovery-panel">
    <header class="hf-panel-head rp-head">
      <span class="hf-panel-title rp-title">🫀 恢复分</span>
      <span class="rp-hint">参考区间 · 非医疗</span>
    </header>
    <p class="rp-note">{{ disclaimer }} 记录仅存本机，可随时删除。</p>

    <!-- 今日打卡 -->
    <div class="rp-form">
      <div class="rp-form-row">
        <span class="rp-form-label">今日静息心率</span>
        <input
          v-model.number="bpmInput"
          class="rp-input rp-input-bpm"
          type="number"
          min="20"
          max="220"
          step="1"
          placeholder="bpm"
          aria-label="静息心率（bpm）"
        />
        <span class="rp-form-label">HRV（可选）</span>
        <input
          v-model.number="hrvInput"
          class="rp-input rp-input-hrv"
          type="number"
          min="1"
          max="300"
          step="1"
          placeholder="ms"
          aria-label="HRV（ms，可选）"
        />
        <button class="rp-submit" type="button" :disabled="!canSubmit" @click="submit">记录</button>
      </div>
      <p class="rp-form-hint">
        {{ todayHint }}
      </p>
    </div>

    <!-- 恢复分环 -->
    <div class="rp-ring-row">
      <div class="rp-ring" role="img" :aria-label="ringAriaLabel">
        <svg viewBox="0 0 80 80" class="rp-ring-svg">
          <circle class="rp-ring-track" cx="40" cy="40" r="34" />
          <circle
            v-if="result.hasData"
            class="rp-ring-fill"
            cx="40"
            cy="40"
            r="34"
            :stroke="levelColor"
            :stroke-dasharray="dashArray"
            stroke-dashoffset="0"
          />
        </svg>
        <div class="rp-ring-center">
          <span class="rp-ring-score" :style="result.hasData ? { color: levelColor } : undefined">
            {{ result.hasData ? result.score : '—' }}
          </span>
          <span class="rp-ring-sub">{{ result.hasData ? levelLabel : '暂无对照' }}</span>
        </div>
      </div>
      <div class="rp-ring-info">
        <span class="rp-level" v-if="result.hasData" :style="{ color: levelColor }">{{ levelLabel }}</span>
        <span class="rp-level rp-level-empty" v-else>今天还没有可对照的记录</span>
        <span class="rp-advice">{{ advice }}</span>
        <span class="rp-meta" v-if="result.hasData">
          参与对照 {{ result.componentCount }} 项 · 近 {{ windowDays }} 日为观察窗口
        </span>
      </div>
    </div>

    <!-- 分量分解 -->
    <div class="rp-breakdown">
      <div class="rp-block-head">
        <span class="rp-block-title">分量对照</span>
        <span class="rp-block-sub">缺失项不参与加权</span>
      </div>
      <div class="rp-comp" v-for="c in result.components" :key="c.key">
        <span class="rp-comp-label">{{ c.label }}</span>
        <span class="rp-comp-bar-wrap">
          <span
            class="rp-comp-bar"
            :style="c.score === null ? undefined : { width: c.score + '%', background: levelColor }"
          ></span>
        </span>
        <span class="rp-comp-score">{{ c.score === null ? '—' : c.score }}</span>
        <span class="rp-comp-detail">{{ c.detail }}</span>
      </div>
    </div>

    <!-- 近 14 日恢复分 -->
    <div class="rp-days">
      <div class="rp-block-head">
        <span class="rp-block-title">近 {{ windowDays }} 日</span>
        <span class="rp-block-sub">有对照 {{ recordedDays }} 天</span>
      </div>
      <div class="rp-bars" v-if="recordedDays > 0">
        <div
          v-for="d in days"
          :key="d.date"
          class="rp-bar-col"
          :title="d.hasData ? d.date + ' 恢复分 ' + d.score : d.date + ' 无对照'"
        >
          <span v-if="!d.hasData" class="rp-bar-none"></span>
          <span
            v-else
            class="rp-bar"
            :style="{ height: barHeight(d.score), background: levelColorOf(d.level) }"
          ></span>
        </div>
      </div>
      <p class="rp-empty" v-else>近 {{ windowDays }} 日还没有可对照的记录，记录后这里会出现逐日柱。</p>
    </div>

    <!-- 近期打卡记录 -->
    <div class="rp-records" v-if="recentRecords.length">
      <div class="rp-block-head">
        <span class="rp-block-title">近期打卡</span>
        <span class="rp-block-sub">{{ records.length }} 条</span>
      </div>
      <div class="rp-record" v-for="r in recentRecords" :key="r.id">
        <span class="rp-record-date">{{ r.date }}</span>
        <span class="rp-record-bpm">{{ r.bpm }} bpm</span>
        <span class="rp-record-hrv" v-if="r.hrv">{{ r.hrv }} ms</span>
        <span class="rp-record-hrv rp-record-hrv-empty" v-else>未记 HRV</span>
        <button class="rp-record-remove" type="button" @click="emit('remove-resting-hr', r.id)">删除</button>
      </div>
    </div>
    <p class="rp-empty" v-else>还没有静息心率记录，从今天的打卡开始。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RestingHrRecord } from '../modules/body/types'
import type { SleepSample, RecoveryLevel } from '../modules/body'
import {
  computeRecovery,
  recoveryAdvice,
  recoveryDailySeries,
  RECOVERY_LEVEL_META,
  RECOVERY_DISCLAIMER,
  RECOVERY_WINDOW_DAYS,
} from '../modules/body'
import { getLocalDateKey } from '../utils/time'

const props = withDefaults(defineProps<{
  sleepSamples?: ReadonlyArray<SleepSample>
  restingRecords?: ReadonlyArray<RestingHrRecord>
  sleepGoalMinutes?: number
}>(), {
  sleepSamples: () => [],
  restingRecords: () => [],
  sleepGoalMinutes: 0,
})

const emit = defineEmits<{
  (e: 'log-resting-hr', payload: { bpm: number; hrv?: number }): void
  (e: 'remove-resting-hr', id: string): void
}>()

const RING_RADIUS = 34
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const disclaimer = RECOVERY_DISCLAIMER
const windowDays = RECOVERY_WINDOW_DAYS

const records = computed(() => props.restingRecords ?? [])

const result = computed(() =>
  computeRecovery({
    sleepSamples: props.sleepSamples,
    restingRecords: props.restingRecords,
    sleepGoalMinutes: props.sleepGoalMinutes > 0 ? props.sleepGoalMinutes : undefined,
  }),
)

const advice = computed(() => recoveryAdvice(result.value))
const levelMeta = computed(() =>
  result.value.level ? RECOVERY_LEVEL_META[result.value.level] : null,
)
const levelLabel = computed(() => levelMeta.value?.label ?? '暂无对照')
const levelColor = computed(() => levelMeta.value?.color ?? '#6b9fc4')

const dashArray = computed(() => {
  const pct = result.value.score ?? 0
  const filled = Math.max(0, Math.min(100, pct)) / 100
  return `${(RING_CIRCUMFERENCE * filled).toFixed(1)} ${RING_CIRCUMFERENCE.toFixed(1)}`
})

const ringAriaLabel = computed(() =>
  result.value.hasData
    ? `恢复分 ${result.value.score}，${levelLabel.value}`
    : '恢复分暂无对照记录',
)

// ---- 今日打卡表单 ----
const bpmInput = ref<number>(0)
const hrvInput = ref<number>(0)
const canSubmit = computed(() => Number(bpmInput.value) > 0)

const todayRecord = computed(() => {
  const today = getLocalDateKey()
  return records.value.find(r => r.date === today) ?? null
})
const todayHint = computed(() =>
  todayRecord.value
    ? `今天已记录 ${todayRecord.value.bpm} bpm，再次记录会更新今天的数据。`
    : '晨起安静状态下填一次今天的静息心率；HRV 没有也可以留空。',
)

function submit() {
  if (!canSubmit.value) return
  const bpm = Math.round(Number(bpmInput.value))
  const hrv = Number(hrvInput.value)
  emit('log-resting-hr', { bpm, hrv: Number.isFinite(hrv) && hrv > 0 ? Math.round(hrv) : undefined })
  bpmInput.value = 0
  hrvInput.value = 0
}

// ---- 逐日序列 ----
const days = computed(() =>
  recoveryDailySeries(
    {
      sleepSamples: props.sleepSamples,
      restingRecords: props.restingRecords,
      sleepGoalMinutes: props.sleepGoalMinutes > 0 ? props.sleepGoalMinutes : undefined,
    },
    windowDays,
  ),
)
const recordedDays = computed(() => days.value.filter(d => d.hasData).length)

function levelColorOf(level: RecoveryLevel | null): string {
  return level ? RECOVERY_LEVEL_META[level].color : '#6b9fc4'
}

function barHeight(score: number | null): string {
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score))
  return `${Math.max(6, pct)}%`
}

// ---- 近期打卡记录（按日键倒序，最多 7 条） ----
const recentRecords = computed(() =>
  [...records.value].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 7),
)
</script>

<style scoped>
.recovery-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.rp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.rp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.rp-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
.rp-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

/* 今日打卡 */
.rp-form {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.rp-form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.rp-form-label { font-size: var(--hf-f-xs); opacity: 0.75; }
.rp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.rp-input:focus { border-color: rgba(200, 162, 74, 0.45); }
.rp-input-bpm { width: 84px; }
.rp-input-hrv { width: 84px; }
.rp-submit {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(200, 162, 74, 0.45);
  background: rgba(200, 162, 74, 0.16);
  color: #e6c878;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.rp-submit:disabled { opacity: 0.4; cursor: not-allowed; }
.rp-form-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}

/* 恢复分环 */
.rp-ring-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
  flex-wrap: wrap;
}
.rp-ring {
  position: relative;
  width: 96px;
  height: 96px;
  flex: 0 0 auto;
}
.rp-ring-svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.rp-ring-track {
  fill: none;
  stroke: var(--hf-overlay-white-7);
  stroke-width: 7;
}
.rp-ring-fill {
  fill: none;
  stroke-width: 7;
  stroke-linecap: round;
  transition: stroke-dasharray calc(var(--hf-motion-2xl) + 100ms);
}
.rp-ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
}
.rp-ring-score { font-size: var(--hf-f-2xl); font-weight: var(--hf-fw-semibold); }
.rp-ring-sub { font-size: var(--hf-f-xs); opacity: 0.65; }
.rp-ring-info {
  flex: 1;
  min-width: 180px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.rp-level { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.rp-level-empty { opacity: 0.6; font-weight: var(--hf-fw-regular); }
.rp-advice { font-size: var(--hf-f-xs); line-height: 1.6; opacity: 0.75; }
.rp-meta { font-size: var(--hf-f-xs); opacity: 0.5; }

/* 通用块头 */
.rp-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.rp-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.rp-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

/* 分量对照 */
.rp-breakdown {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.rp-comp {
  display: grid;
  grid-template-columns: 64px 1fr 30px;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
}
.rp-comp-label { font-size: var(--hf-f-xs); opacity: 0.8; }
.rp-comp-bar-wrap {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-6);
  overflow: hidden;
}
.rp-comp-bar {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: var(--accent-blue);
  transition: width var(--hf-motion-2xl);
}
.rp-comp-score { font-size: var(--hf-f-xs); text-align: right; opacity: 0.85; }
.rp-comp-detail {
  grid-column: 2 / 4;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  opacity: 0.6;
}

/* 逐日柱 */
.rp-days,
.rp-records {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.rp-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 56px;
}
.rp-bar-col {
  position: relative;
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.rp-bar {
  width: 62%;
  max-width: 18px;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  transition: height var(--hf-motion-2xl);
}
.rp-bar-none {
  width: 62%;
  max-width: 18px;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-9);
}

/* 近期打卡 */
.rp-record {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  border-bottom: 1px solid var(--hf-overlay-white-4);
}
.rp-record:last-of-type { border-bottom: none; }
.rp-record-date { min-width: 84px; opacity: 0.75; }
.rp-record-bpm { min-width: 64px; }
.rp-record-hrv { opacity: 0.7; }
.rp-record-hrv-empty { opacity: 0.4; }
.rp-record-remove {
  margin-left: auto;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(224, 108, 138, 0.3);
  background: transparent;
  color: #e06c8a;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.rp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 移动端适配 */
@media (max-width: 560px) {
  .rp-ring-row { gap: var(--hf-s-md); }
  .rp-ring { width: 80px; height: 80px; }
  .rp-ring-score { font-size: var(--hf-f-xl); }
  .rp-ring-info { min-width: 100%; }
  .rp-comp { grid-template-columns: 56px 1fr 28px; }
  .rp-record { flex-wrap: wrap; gap: var(--hf-s-xs); }
  .rp-record-remove { margin-left: 0; }
}

/* W2 第九批-A：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本段仅在浅底生效（data-bg 挂在 documentElement 上，故必须用后代选择器；
   裸 [data-bg="light"] 会被 Vue scoped 编译成 [data-bg="light"][data-v-x] 而永不匹配）。
   改前/改后对比度实测值见各条尾注；口径与 probe_light_v5 一致。 */
[data-bg="light"] .rp-hint { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 2.01→7.88 */
[data-bg="light"] .rp-form-hint { opacity: 0.75; } /* 3.23→7.11 */
[data-bg="light"] .rp-level-empty { opacity: 0.75; } /* 4.35→7.11（元素 class="rp-level rp-level-empty"） */
[data-bg="light"] .rp-block-sub { opacity: 0.75; } /* 3.74→7.11 */
[data-bg="light"] .rp-comp-detail { opacity: 0.75; } /* 3.23→7.11 */
[data-bg="light"] .rp-empty { opacity: 0.75; } /* 3.69→6.94 */
</style>