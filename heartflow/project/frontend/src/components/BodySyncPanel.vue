<!--
  INCR-657 · 冥想 × 身体信号 关联面板

  温和呈现原则：
    - 只报数值（冥想日平均 HRV 42ms，非冥想日 36ms）
    - 严禁因果断言（"冥想降低了心率"是医疗声明）
    - 空数据温和降级（"还需要更多冥想+身体记录"）
    - 被动显示，不过 checkTouchGuard（ADR-5）
-->
<script setup lang="ts">
import { computed } from 'vue'
import { correlateBodySignals, formatDiffArrow } from '../modules/light/light-body-sync'
import type { MeditationRecord } from '../modules/light/types'
import { useHealthStore } from '../stores/health'

const props = defineProps<{
  records: MeditationRecord[]
}>()

// ---- 桥接：身体记录 → BodySignalRecord[] ----
// ⚠️ Pinia store 必须惰性访问（不能在顶层，getActivePinia 会在 mount 前调用失败）
const bodySignals = computed(() => {
  const healthStore = useHealthStore()
  const resting = (healthStore.restingHrRecords ?? []) as { date: string; bpm: number; hrv?: number }[]
  return resting.map(r => ({
    date: r.date,
    bpm: r.bpm,
    hrv: r.hrv,
  }))
})

// ---- 引擎层一次调用拿全部 ----
const correlation = computed(() =>
  correlateBodySignals(props.records, bodySignals.value),
)
</script>

<template>
  <section data-enter class="panel body-sync-panel">
    <header class="hf-panel-head panel-header">
      <h2 class="hf-panel-title panel-title">冥想 × 身体信号</h2>
      <p class="hf-panel-sub panel-subtitle">冥想日 vs 非冥想日 · 只呈现数值共现 · 不评价因果</p>
    </header>

    <!-- 空数据降级 -->
    <div v-if="!correlation.hasAnyData" class="empty-hint">
      <span class="empty-icon">🕊️</span>
      <span>还需要更多冥想记录和静息心率记录才能呈现关联</span>
      <div class="empty-stats">
        <span>冥想日 {{ correlation.meditationDays }}</span>
        <span>身体记录 {{ bodySignals.length }}</span>
      </div>
    </div>

    <!-- 有关联数据 -->
    <template v-else>
      <!-- 指标对比卡 -->
      <div class="metric-grid">
        <div class="metric-card">
          <span class="metric-icon">❤</span>
          <span class="metric-label">静息心率</span>
          <div class="metric-row">
            <span class="metric-cell">
              <span class="metric-sub">冥想日</span>
              <span class="metric-val">{{ correlation.bpm.withMeditation ?? '—' }}<small v-if="correlation.bpm.withMeditation !== null">bpm</small></span>
            </span>
            <span class="metric-cell">
              <span class="metric-sub">非冥想日</span>
              <span class="metric-val">{{ correlation.bpm.withoutMeditation ?? '—' }}<small v-if="correlation.bpm.withoutMeditation !== null">bpm</small></span>
            </span>
            <span class="metric-cell">
              <span class="metric-sub">差值</span>
              <span class="metric-val diff">{{ formatDiffArrow(correlation.bpm.diff, 'bpm') }}</span>
            </span>
          </div>
        </div>

        <div class="metric-card">
          <span class="metric-icon">◈</span>
          <span class="metric-label">HRV</span>
          <div class="metric-row">
            <span class="metric-cell">
              <span class="metric-sub">冥想日</span>
              <span class="metric-val">{{ correlation.hrv.withMeditation ?? '—' }}<small v-if="correlation.hrv.withMeditation !== null">ms</small></span>
            </span>
            <span class="metric-cell">
              <span class="metric-sub">非冥想日</span>
              <span class="metric-val">{{ correlation.hrv.withoutMeditation ?? '—' }}<small v-if="correlation.hrv.withoutMeditation !== null">ms</small></span>
            </span>
            <span class="metric-cell">
              <span class="metric-sub">差值</span>
              <span class="metric-val diff">{{ formatDiffArrow(correlation.hrv.diff, 'ms') }}</span>
            </span>
          </div>
        </div>
      </div>

      <!-- gentleFacts -->
      <div v-if="correlation.gentleFacts.length > 0" class="facts-box">
        <div class="facts-heading">温和数值关联</div>
        <ul class="fact-list">
          <li v-for="(f, i) in correlation.gentleFacts" :key="i">{{ f }}</li>
        </ul>
      </div>

      <p class="disclaimer">
        以上仅为数值共现记录，不代表冥想导致身体变化。
      </p>
    </template>
  </section>
</template>

<style scoped>
.body-sync-panel {
  background: var(--glass-bg, rgba(var(--hf-white-rgb), 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, var(--hf-overlay-white-10));
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
}

.panel-header { margin-bottom: var(--hf-s-md); }
.panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); color: rgba(var(--hf-white-rgb), 0.92); }
.panel-subtitle { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); margin: 0; }

.empty-hint {
  text-align: center;
  padding: var(--hf-s-2xl) var(--hf-s-lg);
  color: rgba(var(--hf-white-rgb), 0.72);
  font-size: var(--hf-f-sm);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
}
.empty-icon { font-size: var(--hf-icon-xl); }
.empty-stats {
  display: flex;
  gap: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: #d1d5db;
}

.metric-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
@media (max-width: 640px) {
  .metric-grid { grid-template-columns: 1fr; }
}

.metric-card {
  background: var(--hf-overlay-white-12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-black-rgb), 0.04);
}
.metric-icon { font-size: var(--hf-icon-sm); }
.metric-label {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: #4b5563;
  margin: var(--hf-s-xxs) 0 var(--hf-s-sm);
}
.metric-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.metric-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.metric-sub { font-size: var(--hf-f-micro); color: #9ca3af; }
.metric-val {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.metric-val small {
  font-size: var(--hf-f-micro);
  color: #9ca3af;
  font-weight: var(--hf-fw-regular);
  margin-left: var(--hf-s-xxs);
}
.metric-val.diff {
  color: #6366f1;
}

.facts-box {
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(99, 102, 241, 0.06);
  border-radius: var(--hf-r-md);
  margin-bottom: var(--hf-s-sm);
}
.facts-heading { font-size: var(--hf-f-xs); color: #6366f1; margin-bottom: var(--hf-s-xs); }
.fact-list { margin: 0; padding: 0; list-style: none; }
.fact-list li {
  font-size: var(--hf-f-xs);
  color: #4b5563;
  padding: var(--hf-s-xxs) 0;
}

.disclaimer {
  font-size: var(--hf-f-micro);
  color: #d1d5db;
  margin: 0;
  text-align: center;
}
</style>
