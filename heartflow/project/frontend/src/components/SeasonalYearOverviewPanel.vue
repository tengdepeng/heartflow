<template>
  <section class="syo-archive" aria-label="年度俯瞰">
    <!-- 空态（无仪式） -->
    <template v-if="!hasData">
      <div class="hf-panel-head syo-head">
        <span class="hf-panel-title syo-title">🗓️ 年度俯瞰</span>
        <span class="hf-panel-status syo-badge syo-badge-neutral">岁时未启</span>
      </div>
      <p class="syo-empty">
        岁时阁还没有仪式。记下第一件想反复做的小仪式，它会落进年度俯瞰的某一格——四季轮转，仪式是锚点。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head syo-head">
        <span class="hf-panel-title syo-title">🗓️ 年度俯瞰</span>
        <span class="hf-panel-status syo-badge syo-badge-gold">{{ selectedYear }} 年</span>
      </div>

      <!-- 年度切换 -->
      <div v-if="years.length > 1" class="syo-years">
        <button
          v-for="y in years"
          :key="y"
          class="syo-year-chip"
          :class="{ active: y === selectedYear }"
          @click="selectedYear = y"
        >{{ y }}</button>
      </div>

      <!-- 年度概览 -->
      <div class="syo-overview">
        <div class="syo-ov-cell"><span>四季仪式</span><b>{{ overview.stats.totalRituals }}</b></div>
        <div class="syo-ov-cell"><span>最活跃月</span><b>{{ peakLabel }}</b></div>
        <div class="syo-ov-cell"><span>覆盖月数</span><b>{{ overview.stats.activeMonths }}/12</b></div>
        <div class="syo-ov-cell"><span>生命仪礼</span><b>{{ overview.stats.lifeRitualCount }}</b></div>
        <div class="syo-ov-cell"><span>私人仪式</span><b>{{ overview.stats.privateRitualCount }}</b></div>
      </div>

      <!-- 月度分布热力图 -->
      <div class="syo-card">
        <span class="syo-card-t">月度分布 · 仪式密度</span>
        <div class="syo-heatmap">
          <div v-for="m in overview.months" :key="m.month" class="syo-heat-cell" :title="`${m.label} · ${m.ritualCount} 次`">
            <div class="syo-heat-bar" :style="{ height: heatHeight(m), background: heatColor(m) }"></div>
            <span class="syo-heat-label">{{ m.month }}</span>
          </div>
        </div>
      </div>

      <!-- 年度对比 -->
      <div v-if="comparison && comparison.years.length >= 2" class="syo-card">
        <span class="syo-card-t">年度对比 · 四季仪式完成</span>
        <div class="syo-compare">
          <div v-for="(y, i) in comparison.years" :key="y" class="syo-cmp-row">
            <span class="syo-cmp-year">{{ y }}</span>
            <div class="syo-cmp-track">
              <div class="syo-cmp-fill" :style="{ width: cmpWidth(comparison.rituals[i], comparison.rituals) }"></div>
            </div>
            <span class="syo-cmp-count">{{ comparison.rituals[i] }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="syo-insights">
        <li v-for="ins in insights" :key="ins" class="syo-insight">
          <span class="syo-insight-mark">✦</span>
          <span class="syo-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  buildYearOverview,
  getAvailableYears,
  buildYearComparison,
  yearOverviewInsights,
} from '../modules/seasonal'
import type { SeasonalRitual, Ritual, LifeRitual } from '../modules/seasonal'

const props = defineProps<{
  rituals: SeasonalRitual[]
  lifeRituals: LifeRitual[]
  privateRituals: Ritual[]
}>()

const hasData = computed(() =>
  props.rituals.length > 0 || props.lifeRituals.length > 0 || props.privateRituals.length > 0,
)

const years = computed(() => getAvailableYears(props.rituals, props.lifeRituals, props.privateRituals))

const selectedYear = ref(new Date().getFullYear())

const overview = computed(() =>
  buildYearOverview(selectedYear.value, props.rituals, props.lifeRituals, props.privateRituals),
)

const comparison = computed(() =>
  years.value.length >= 2
    ? buildYearComparison(years.value, props.rituals, props.lifeRituals, props.privateRituals)
    : undefined,
)

const insights = computed(() => yearOverviewInsights(overview.value, comparison.value))

const peakLabel = computed(() => {
  const s = overview.value.stats
  if (s.totalRituals === 0) return '—'
  const peak = overview.value.months[s.peakMonth - 1]
  return peak ? peak.label : `${s.peakMonth}月`
})

function heatHeight(m: { ritualCount: number; density: number }): string {
  const max = Math.max(...overview.value.months.map(x => x.ritualCount), 1)
  const pct = Math.max(8, Math.round((m.ritualCount / max) * 100))
  return `${pct}%`
}

function heatColor(m: { ritualCount: number; density: number }): string {
  if (m.ritualCount === 0) return 'rgba(240, 192, 64, 0.08)'
  const alpha = 0.22 + m.density * 0.6
  return `rgba(240, 192, 64, ${Math.min(0.92, alpha)})`
}

function cmpWidth(value: number, all: number[]): string {
  const max = Math.max(...all, 1)
  return `${Math.max(4, Math.round((value / max) * 100))}%`
}
</script>

<style scoped>
.syo-archive {
  display: block;
  width: 100%;
  max-width: 900px;
}
.syo-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.syo-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.syo-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.syo-badge-gold {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.syo-badge-neutral {
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.syo-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.syo-years {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.syo-year-chip {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border-light, #3a332a);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.syo-year-chip.active {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.syo-overview {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.syo-ov-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 50%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.syo-ov-cell span {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.syo-ov-cell b {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.syo-card {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  margin-bottom: var(--hf-s-md);
}
.syo-card-t {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-sm);
}
.syo-heatmap {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: var(--hf-s-xs);
  align-items: end;
  height: 92px;
}
.syo-heat-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xs);
  height: 100%;
}
.syo-heat-bar {
  width: 100%;
  max-width: 18px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) var(--hf-r-hair) var(--hf-r-hair);
  min-height: 3px;
  transition: height var(--hf-motion-xl);
}
.syo-heat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.syo-compare {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.syo-cmp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.syo-cmp-year {
  width: 40px;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  flex-shrink: 0;
}
.syo-cmp-track {
  flex: 1;
  height: 10px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.syo-cmp-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--warning));
  transition: width var(--hf-motion-xl);
}
.syo-cmp-count {
  width: 28px;
  font-size: var(--hf-f-xs);
  color: var(--warning);
  text-align: right;
  flex-shrink: 0;
}
.syo-insights {
  margin-top: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.syo-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.syo-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>
