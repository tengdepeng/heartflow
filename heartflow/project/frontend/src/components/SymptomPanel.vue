<template>
  <section data-enter class="symptom-panel">
    <header class="hf-panel-head sp-head">
      <span class="hf-panel-title sp-title">🩺 症状追踪</span>
      <span class="sp-hint">结构化记录 · 只呈现不评判</span>
    </header>
    <p class="sp-note">{{ disclaimer }} 记录仅存本机，可随时清空。</p>

    <!-- 记录表单 -->
    <div class="sp-form">
      <div class="sp-chips">
        <BaseBadge
          v-for="p in presets"
          :key="p"
          variant="pill"
          tone="accent"
          :active="selected.includes(p)"
          @click="togglePreset(p)"
        >{{ p }}</BaseBadge>
      </div>
      <div class="sp-custom-row">
        <input
          v-model="custom"
          class="sp-input"
          placeholder="自定义症状…"
          aria-label="自定义症状名"
          @keydown.enter.prevent="addCustom"
        />
        <button class="sp-add-btn" type="button" @click="addCustom">加入</button>
      </div>

      <div class="sp-sev-row">
        <span class="sp-sev-label">严重度</span>
        <div class="sp-sev-group" role="group" aria-label="严重度 0-3">
          <button
            v-for="s in SEVERITY_KEYS"
            :key="s"
            class="sp-sev"
            :class="{ 'is-on': severity === s }"
            :style="severity === s ? { borderColor: sevMeta[s].color, '--sev-src': sevMeta[s].color } : undefined"
            type="button"
            @click="severity = s"
          >{{ sevMeta[s].label }}</button>
        </div>
      </div>

      <div class="sp-submit-row">
        <span class="sp-selected" v-if="selected.length">已选 {{ selected.length }} 项：{{ selected.join('、') }}</span>
        <span class="sp-selected sp-selected-empty" v-else>请选择或输入症状</span>
        <button class="sp-submit" type="button" :disabled="!canSubmit" @click="submit">记录</button>
      </div>
    </div>

    <!-- 频次统计 -->
    <div class="sp-stats" v-if="stats.length">
      <div class="sp-block-head">
        <span class="sp-block-title">高频症状</span>
        <span class="sp-block-sub">近 {{ corrWindow }} 天 · {{ stats.length }} 类</span>
      </div>
      <div class="sp-stat-list">
        <div v-for="s in stats.slice(0, 8)" :key="s.name" class="sp-stat-item">
          <span class="sp-stat-dot" :style="{ background: sevMeta[s.maxSeverity].color }"></span>
          <span class="sp-stat-name">{{ s.name }}</span>
          <span class="sp-stat-count">{{ s.count }} 次</span>
          <span class="sp-stat-avg">均 {{ s.avgSeverity }}</span>
        </div>
      </div>
    </div>

    <!-- 逐日分布 -->
    <div class="sp-days">
      <div class="sp-block-head">
        <span class="sp-block-title">近 {{ seriesWindow }} 日</span>
        <span class="sp-block-sub">记录 {{ recordedDays }} 天</span>
      </div>
      <div class="sp-bars" v-if="recordedDays > 0">
        <div
          v-for="d in days"
          :key="d.date"
          class="sp-bar-col"
          :title="d.hasData ? d.date + ' ' + d.count + ' 条' : d.date + ' 无记录'"
        >
          <span v-if="!d.hasData" class="sp-bar-none"></span>
          <span v-else class="sp-bar" :style="{ height: barHeight(d.count), background: sevMeta[d.maxSeverity].color }"></span>
        </div>
      </div>
      <p class="sp-empty" v-else>近 {{ seriesWindow }} 日还没有症状记录，记录后这里会出现逐日柱。</p>
    </div>

    <!-- 关联对照 -->
    <div class="sp-corr">
      <div class="sp-block-head">
        <span class="sp-block-title">事实对照</span>
        <span class="sp-block-sub">有症状日 vs 无症状日</span>
      </div>
      <div class="sp-corr-list">
        <div v-for="c in correlations" :key="c.key" class="sp-corr-item">
          <span class="sp-corr-label">{{ c.label }}</span>
          <template v-if="c.hasSignal">
            <span class="sp-corr-val">有 {{ c.withSymptomAvg }}{{ c.unit }}</span>
            <span class="sp-corr-vs">vs</span>
            <span class="sp-corr-val">无 {{ c.withoutSymptomAvg }}{{ c.unit }}</span>
            <span
              class="sp-corr-delta"
              v-if="c.delta !== null"
              :class="c.delta > 0 ? 'is-up' : c.delta < 0 ? 'is-down' : ''"
            >{{ c.delta > 0 ? '+' : '' }}{{ c.delta }}{{ c.unit }}</span>
          </template>
          <span class="sp-corr-insufficient" v-else>样本不足，暂不呈现</span>
        </div>
      </div>
      <p class="sp-corr-hint">仅为记录之间的事实对照，不代表因果，也不构成医疗判断。</p>
    </div>

    <!-- 周期阶段分布 -->
    <div class="sp-phase" v-if="phaseCounts.length">
      <div class="sp-block-head">
        <span class="sp-block-title">周期阶段分布</span>
        <span class="sp-block-sub">按阶段归入</span>
      </div>
      <div class="sp-phase-list">
        <div v-for="p in phaseCounts" :key="p.phase" class="sp-phase-item">
          <span class="sp-phase-tag" :style="{ borderColor: p.color, color: p.color }">{{ p.label }}</span>
          <span class="sp-phase-count">{{ p.count }} 条</span>
        </div>
      </div>
      <p class="sp-phase-insight">{{ phaseInsight }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseBadge from './ui/BaseBadge.vue'
import type { CycleSample } from '../modules/body'
import {
  SYMPTOM_PRESETS,
  SYMPTOM_SEVERITY_META,
  SYMPTOM_DISCLAIMER,
  SYMPTOM_CORRELATION_WINDOW_DAYS,
  SYMPTOM_SERIES_WINDOW_DAYS,
  symptomsFromLogs,
  symptomStats,
  symptomDailySeries,
  symptomCorrelations,
  symptomPhaseBreakdown,
  symptomPhaseInsight,
  type SymptomLogLike,
} from '../modules/body'

const props = withDefaults(defineProps<{
  logs: ReadonlyArray<SymptomLogLike>
  cycleHistory?: ReadonlyArray<CycleSample>
}>(), {
  cycleHistory: () => [],
})

const emit = defineEmits<{ (e: 'add', payload: { names: string[]; severity: number }): void }>()

const presets = SYMPTOM_PRESETS
const sevMeta = SYMPTOM_SEVERITY_META
const SEVERITY_KEYS = [0, 1, 2, 3] as const
const disclaimer = SYMPTOM_DISCLAIMER
const corrWindow = SYMPTOM_CORRELATION_WINDOW_DAYS
const seriesWindow = SYMPTOM_SERIES_WINDOW_DAYS

const selected = ref<string[]>([])
const custom = ref('')
const severity = ref<number>(1)

const records = computed(() => symptomsFromLogs(props.logs, SYMPTOM_CORRELATION_WINDOW_DAYS))
const stats = computed(() => symptomStats(records.value, 0))
const days = computed(() => symptomDailySeries(records.value, SYMPTOM_SERIES_WINDOW_DAYS))
const recordedDays = computed(() => days.value.filter(d => d.hasData).length)
const correlations = computed(() => symptomCorrelations(records.value, props.logs, SYMPTOM_CORRELATION_WINDOW_DAYS))
const phaseCounts = computed(() => symptomPhaseBreakdown(records.value, props.cycleHistory))
const phaseInsight = computed(() => symptomPhaseInsight(phaseCounts.value))

const canSubmit = computed(() => selected.value.length > 0)
const maxDayCount = computed(() => days.value.reduce((m, d) => Math.max(m, d.count), 1))

function barHeight(count: number): string {
  const pct = Math.min(100, (count / maxDayCount.value) * 100)
  return `${Math.max(6, pct)}%`
}

function togglePreset(name: string) {
  const i = selected.value.indexOf(name)
  if (i >= 0) selected.value.splice(i, 1)
  else selected.value.push(name)
}

function addCustom() {
  const v = custom.value.trim()
  if (!v) return
  if (!selected.value.includes(v)) selected.value.push(v)
  custom.value = ''
}

function submit() {
  if (!canSubmit.value) return
  emit('add', { names: [...selected.value], severity: severity.value })
  selected.value = []
}
</script>

<style scoped>
.symptom-panel {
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
.sp-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
.sp-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

/* 记录表单 */
.sp-form {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.sp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
/* .sp-chip 旧手写样式已迁移到 BaseBadge 组件 */
.sp-custom-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.sp-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.sp-input:focus { border-color: rgba(200, 162, 74, 0.45); }
.sp-add-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.sp-sev-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.sp-sev-label { font-size: var(--hf-f-xs); opacity: 0.7; }
.sp-sev-group { display: flex; gap: var(--hf-s-xs); }
.sp-sev {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: transparent;
  color: var(--w2-sp-sev-fg, var(--sev-src, inherit));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--hf-motion-md), color var(--hf-motion-md);
}
.sp-sev.is-on { background: var(--hf-overlay-white-4); font-weight: var(--hf-fw-semibold); }
.sp-submit-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sp-selected {
  flex: 1;
  min-width: 0;
  font-size: var(--hf-f-xs);
  opacity: 0.72;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sp-selected-empty { opacity: 0.85; }
.sp-submit {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(200, 162, 74, 0.45);
  background: rgba(200, 162, 74, 0.16);
  color: #e6c878;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.sp-submit:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 通用块头 */
.sp-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.sp-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.sp-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

/* 频次统计 */
.sp-stats {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.sp-stat-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.sp-stat-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.sp-stat-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.sp-stat-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp-stat-count { opacity: 0.7; }
.sp-stat-avg { opacity: 0.5; font-size: var(--hf-f-xs); }

/* 逐日分布 */
.sp-days {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.sp-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 56px;
}
.sp-bar-col {
  position: relative;
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.sp-bar {
  width: 62%;
  max-width: 18px;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  transition: height var(--hf-motion-2xl);
}
.sp-bar-none {
  width: 62%;
  max-width: 18px;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-9);
}
.sp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 关联对照 */
.sp-corr {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.sp-corr-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.sp-corr-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
}
.sp-corr-label { min-width: 40px; opacity: 0.75; }
.sp-corr-val { opacity: 0.85; }
.sp-corr-vs { opacity: 0.4; font-size: var(--hf-f-xs); }
.sp-corr-delta { font-size: var(--hf-f-xs); opacity: 0.7; }
.sp-corr-delta.is-up { color: #e06c8a; }
.sp-corr-delta.is-down { color: var(--accent-text); }
.sp-corr-insufficient { opacity: 0.85; font-size: var(--hf-f-xs); }
.sp-corr-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}

/* 周期阶段分布 */
.sp-phase {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.sp-phase-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.sp-phase-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.sp-phase-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid currentColor;
  font-size: var(--hf-f-xs);
}
.sp-phase-count { opacity: 0.6; }
.sp-phase-insight {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.6;
}

@media (max-width: 639px) {
  .sp-selected { white-space: normal; }
  .sp-bars { gap: var(--hf-s-xxs); }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .sp-sev { --w2-sp-sev-fg: #1f6b42; } /* #1f8f63=3.72 → #1f6b42=5.93 */
[data-bg="light"] .sp-selected { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); }
[data-bg="light"] .sp-corr-insufficient { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); }
[data-bg="light"] .sp-corr-hint { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.5 稀释 2.8→6.45 */
[data-bg="light"] .sp-empty { opacity: 0.8; } /* 0.55 稀释 3.74→8.46 */
[data-bg="light"] .sp-block-sub { opacity: 0.8; } /* 0.55 稀释 3.74→6.02 */
[data-bg="light"] .sp-hint { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); } /* 2.01→7.88 与 rp-hint 同通道 */
</style>
