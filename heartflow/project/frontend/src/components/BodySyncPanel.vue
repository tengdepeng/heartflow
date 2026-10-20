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

const healthStore = useHealthStore()

// ---- 桥接：身体记录 → BodySignalRecord[] ----
const bodySignals = computed(() => {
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
    <header class="panel-header">
      <h2 class="panel-title">冥想 × 身体信号</h2>
      <p class="panel-subtitle">冥想日 vs 非冥想日 · 只呈现数值共现 · 不评价因果</p>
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
  background: var(--glass-bg, rgba(255, 255, 255, 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.4));
  border-radius: 16px;
  padding: 18px;
}

.panel-header { margin-bottom: 12px; }
.panel-title { font-size: 16px; font-weight: 500; margin: 0 0 4px; }
.panel-subtitle { font-size: 12px; color: #6b7280; margin: 0; }

.empty-hint {
  text-align: center;
  padding: 24px 16px;
  color: #9ca3af;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.empty-icon { font-size: 28px; }
.empty-stats {
  display: flex;
  gap: 16px;
  font-size: 11px;
  color: #d1d5db;
}

.metric-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 12px;
}
@media (max-width: 640px) {
  .metric-grid { grid-template-columns: 1fr; }
}

.metric-card {
  background: rgba(255, 255, 255, 0.7);
  border-radius: 10px;
  padding: 12px 14px;
  border: 1px solid rgba(0, 0, 0, 0.04);
}
.metric-icon { font-size: 16px; }
.metric-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  margin: 2px 0 8px;
}
.metric-row {
  display: flex;
  gap: 8px;
}
.metric-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.metric-sub { font-size: 10px; color: #9ca3af; }
.metric-val {
  font-size: 14px;
  font-weight: 500;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.metric-val small {
  font-size: 10px;
  color: #9ca3af;
  font-weight: 400;
  margin-left: 2px;
}
.metric-val.diff {
  color: #6366f1;
}

.facts-box {
  padding: 10px 12px;
  background: rgba(99, 102, 241, 0.06);
  border-radius: 10px;
  margin-bottom: 10px;
}
.facts-heading { font-size: 11px; color: #6366f1; margin-bottom: 6px; }
.fact-list { margin: 0; padding: 0; list-style: none; }
.fact-list li {
  font-size: 12px;
  color: #4b5563;
  padding: 2px 0;
}

.disclaimer {
  font-size: 10px;
  color: #d1d5db;
  margin: 0;
  text-align: center;
}
</style>
