<template>
  <section class="mvp" aria-label="经络可视化">
    <div class="hf-panel-head mvp-head">
      <span class="hf-panel-title mvp-title">🧭 经络可视化</span>
      <span class="hf-panel-sub mvp-sub">子午流注 · 热力 · 五行 · 趋势</span>
    </div>

    <!-- 标签页 -->
    <div class="mvp-tabs">
      <button v-for="t in tabs" :key="t.key" class="mvp-tab" :class="{ on: tab === t.key }" @click="tab = t.key">
        {{ t.label }}
      </button>
    </div>

    <!-- 概览 -->
    <div v-if="tab === 'overview'" class="mvp-block">
      <span class="mvp-block-label">经络健康概览</span>
      <div class="mvp-stats">
        <div class="mvp-stat">
          <span class="mvp-stat-value">{{ summary.totalRecords }}</span>
          <span class="mvp-stat-label">记录</span>
        </div>
        <div class="mvp-stat">
          <span class="mvp-stat-value">{{ summary.overallGoodRate }}%</span>
          <span class="mvp-stat-label">良好率</span>
        </div>
        <div class="mvp-stat">
          <span class="mvp-stat-value">{{ summary.coveredMeridians }}/{{ summary.totalMeridians }}</span>
          <span class="mvp-stat-label">覆盖经络</span>
        </div>
        <div class="mvp-stat">
          <span class="mvp-stat-value">{{ trendText(summary.recentTrend) }}</span>
          <span class="mvp-stat-label">近期趋势</span>
        </div>
      </div>
      <div v-if="summary.bestMeridian || summary.worstMeridian" class="mvp-best-worst">
        <span v-if="summary.bestMeridian" class="mvp-bw-chip good">
          最佳 {{ organOf(summary.bestMeridian.meridian) }} {{ summary.bestMeridian.rate }}%
        </span>
        <span v-if="summary.worstMeridian" class="mvp-bw-chip bad">
          关注 {{ organOf(summary.worstMeridian.meridian) }} {{ summary.worstMeridian.rate }}%
        </span>
      </div>
      <p v-if="summary.totalRecords === 0" class="mvp-empty">还没有经络记录，在身体层记录感受后这里会生成可视化。</p>

      <span class="mvp-block-label mvp-block-label--gap">时辰养生提醒</span>
      <div class="mvp-hour-advice">
        <div class="mvp-hour-item">
          <span class="mvp-hour-tag">上一个</span>
          <span class="mvp-hour-organ">{{ hourAdvice.previous.organ }}</span>
          <span class="mvp-hour-time">{{ hourAdvice.previous.timeRange }}</span>
        </div>
        <div class="mvp-hour-item current">
          <span class="mvp-hour-tag">当前</span>
          <span class="mvp-hour-organ">{{ hourAdvice.current.organ }}</span>
          <span class="mvp-hour-time">{{ hourAdvice.current.timeRange }}</span>
          <span class="mvp-hour-advice">{{ hourAdvice.current.advice }}</span>
        </div>
        <div class="mvp-hour-item">
          <span class="mvp-hour-tag">下一个</span>
          <span class="mvp-hour-organ">{{ hourAdvice.next.organ }}</span>
          <span class="mvp-hour-time">{{ hourAdvice.next.timeRange }}</span>
        </div>
      </div>
    </div>

    <!-- 时钟 -->
    <div v-if="tab === 'clock'" class="mvp-block">
      <span class="mvp-block-label">子午流注时钟 · 12 时辰</span>
      <div class="mvp-clock">
        <div v-for="n in clockNodes" :key="n.meridian" class="mvp-clock-node" :class="{ current: n.isCurrent }">
          <span class="mvp-clock-time">{{ n.startTime }}-{{ n.endTime }}</span>
          <span class="mvp-clock-organ">{{ n.organ }}</span>
          <span class="mvp-clock-meridian">{{ meridianName(n.meridian) }}</span>
          <div class="mvp-clock-bar"><span class="mvp-clock-fill" :style="{ width: n.healthRate + '%' }"></span></div>
          <span class="mvp-clock-rate">{{ n.healthRate }}% · {{ n.recordCount }} 条</span>
        </div>
      </div>
      <p v-if="clockNodes.length === 0" class="mvp-empty">暂无经络数据。</p>
    </div>

    <!-- 热力 -->
    <div v-if="tab === 'heatmap'" class="mvp-block">
      <span class="mvp-block-label">经络热力图 · 近 7 天</span>
      <div class="mvp-heatmap">
        <div v-for="h in heatmap" :key="h.meridian" class="mvp-heat-row">
          <span class="mvp-heat-organ">{{ h.organ }}</span>
          <div class="mvp-heat-cells">
            <span
              v-for="(d, i) in h.dailyFeelings"
              :key="i"
              class="mvp-heat-cell"
              :class="`lv-${Math.round(d.score / 25)}`"
              :title="`${d.date} ${feelingText(d.feeling)}`"
            ></span>
          </div>
          <span class="mvp-heat-score">{{ h.averageScore }}</span>
          <span class="mvp-heat-trend" :class="h.trend">{{ trendArrow(h.trend) }}</span>
        </div>
      </div>
      <p v-if="heatmap.every(h => h.averageScore === 0)" class="mvp-empty">近 7 天暂无经络感受记录。</p>
    </div>

    <!-- 五行 -->
    <div v-if="tab === 'element'" class="mvp-block">
      <span class="mvp-block-label">五脏五行生克</span>
      <div class="mvp-elements">
        <div v-for="p in elementPositions" :key="p.element" class="mvp-element" :style="{ borderColor: p.color }">
          <span class="mvp-element-name">{{ p.element }}</span>
        </div>
      </div>
      <div class="mvp-relations">
        <span v-for="r in elementRelations" :key="r.label" class="mvp-relation" :class="r.type">{{ r.label }}</span>
      </div>
    </div>

    <!-- 趋势 -->
    <div v-if="tab === 'trend'" class="mvp-block">
      <span class="mvp-block-label">经络趋势 · 近 30 天</span>
      <div class="mvp-trend-select">
        <button class="mvp-trend-chip" :class="{ on: selectedMeridian === null }" @click="selectedMeridian = null">全部</button>
        <button
          v-for="mh in MERIDIAN_HOURS"
          :key="mh.meridian"
          class="mvp-trend-chip"
          :class="{ on: selectedMeridian === mh.meridian }"
          @click="selectedMeridian = mh.meridian"
        >{{ mh.organ }}</button>
      </div>
      <div class="mvp-trend">
        <div v-for="p in trend" :key="p.date" class="mvp-trend-point">
          <span class="mvp-trend-date">{{ p.date }}</span>
          <div class="mvp-trend-bar"><span class="mvp-trend-fill" :style="{ width: p.goodRate + '%' }"></span></div>
          <span class="mvp-trend-rate">{{ p.goodRate }}%</span>
        </div>
      </div>
      <p v-if="trend.every(p => p.recordCount === 0)" class="mvp-empty">该经络近 30 天暂无记录。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMeridianVisualization, MERIDIAN_HOURS } from '../modules/body-wisdom'
import type { MeridianRecord, MeridianType } from '../modules/body-wisdom'

const props = defineProps<{ records: MeridianRecord[] }>()

const {
  computeClockNodes,
  computeHeatmapData,
  computeElementRelations,
  getElementPositions,
  computeTrendData,
  computeHealthSummary,
  getCurrentHourAdvice,
} = useMeridianVisualization()

const tabs = [
  { key: 'overview', label: '概览' },
  { key: 'clock', label: '时钟' },
  { key: 'heatmap', label: '热力' },
  { key: 'element', label: '五行' },
  { key: 'trend', label: '趋势' },
] as const

const tab = ref<(typeof tabs)[number]['key']>('overview')
const selectedMeridian = ref<MeridianType | null>(null)

const summary = computed(() => computeHealthSummary(props.records))
const clockNodes = computed(() => computeClockNodes(props.records))
const heatmap = computed(() => computeHeatmapData(props.records))
const elementRelations = computed(() => computeElementRelations(props.records))
const elementPositions = computed(() => getElementPositions())
const hourAdvice = computed(() => getCurrentHourAdvice())
const trend = computed(() => computeTrendData(props.records, selectedMeridian.value ?? undefined))

const MERIDIAN_NAME: Record<string, string> = {
  lung: '手太阴肺经',
  'large-intestine': '手阳明大肠经',
  stomach: '足阳明胃经',
  spleen: '足太阴脾经',
  heart: '手少阴心经',
  'small-intestine': '手太阳小肠经',
  bladder: '足太阳膀胱经',
  kidney: '足少阴肾经',
  pericardium: '手厥阴心包经',
  'triple-burner': '手少阳三焦经',
  gallbladder: '足少阳胆经',
  liver: '足厥阴肝经',
}

function meridianName(m: string): string {
  return MERIDIAN_NAME[m] ?? m
}

function organOf(m: string): string {
  return MERIDIAN_HOURS.find(h => h.meridian === m)?.organ ?? m
}

function feelingText(f: string | null): string {
  if (f === 'good') return '好'
  if (f === 'ok') return '一般'
  if (f === 'bad') return '不适'
  return '未记录'
}

function trendText(t: string): string {
  if (t === 'up') return '↑ 上升'
  if (t === 'down') return '↓ 下降'
  return '→ 平稳'
}

function trendArrow(t: string): string {
  if (t === 'improving') return '↑'
  if (t === 'declining') return '↓'
  return '→'
}
</script>

<style scoped>
.mvp {
  --text: #e8ece4;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border, rgba(120, 140, 120, 0.25));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.mvp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.mvp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.mvp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mvp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.mvp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-4);
  background: transparent;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);
}
.mvp-tab:hover {
  color: var(--text, #e8ece4);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}
.mvp-tab.on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.mvp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.mvp-block-label--gap {
  margin-top: var(--hf-s-xs);
}
.mvp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.mvp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.mvp-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
  font-variant-numeric: tabular-nums;
}
.mvp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.mvp-best-worst {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.mvp-bw-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
}
.mvp-bw-chip.good {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-bw-chip.bad {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.mvp-hour-advice {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mvp-hour-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-1);
}
.mvp-hour-item.current {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
}
.mvp-hour-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  white-space: nowrap;
}
.mvp-hour-item.current .mvp-hour-tag {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-hour-organ {
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
  min-width: 24px;
}
.mvp-hour-time {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-variant-numeric: tabular-nums;
}
.mvp-hour-advice {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  flex: 1;
  text-align: right;
}
.mvp-clock {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mvp-clock-node {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
}
.mvp-clock-node.current {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}
.mvp-clock-time {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 96px;
  font-variant-numeric: tabular-nums;
}
.mvp-clock-organ {
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
  min-width: 24px;
}
.mvp-clock-meridian {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 96px;
}
.mvp-clock-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.mvp-clock-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--accent, #d4a574);
}
.mvp-clock-rate {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 56px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.mvp-heatmap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mvp-heat-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mvp-heat-organ {
  color: var(--text, #e8ece4);
  min-width: 24px;
  font-weight: var(--hf-fw-semibold);
}
.mvp-heat-cells {
  display: flex;
  gap: var(--hf-s-xxs);
  flex: 1;
}
.mvp-heat-cell {
  width: 18px;
  height: 18px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-2);
}
.mvp-heat-cell.lv-0 {
  background: var(--hf-overlay-white-2);
}
.mvp-heat-cell.lv-1 {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
}
.mvp-heat-cell.lv-2 {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.65);
}
.mvp-heat-cell.lv-3 {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.7);
}
.mvp-heat-cell.lv-4 {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-heat-score {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 24px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.mvp-heat-trend {
  min-width: 16px;
  text-align: center;
}
.mvp-heat-trend.improving {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-heat-trend.declining {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.mvp-heat-trend.stable {
  color: var(--accent-purple);
}
.mvp-elements {
  display: flex;
  justify-content: space-around;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) 0;
}
.mvp-element {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface);
}
.mvp-element-name {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.mvp-relations {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.mvp-relation {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
}
.mvp-relation.generating {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-relation.controlling {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.mvp-trend-select {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.mvp-trend-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-4);
  background: transparent;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.mvp-trend-chip:hover {
  color: var(--text, #e8ece4);
}
.mvp-trend-chip.on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.mvp-trend {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  max-height: 220px;
  overflow-y: auto;
}
.mvp-trend-point {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.mvp-trend-date {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 44px;
  font-variant-numeric: tabular-nums;
}
.mvp-trend-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.mvp-trend-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--accent, #d4a574);
}
.mvp-trend-rate {
  color: var(--accent-text, var(--accent));
  min-width: 36px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.mvp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}

/* W2 第24批：--text 令牌此前从未定义 ⇒ var(--text, #e8ece4) fallback 恒生效、浅底不翻转。
   根类补定义（深底值与 fallback 一致，值守恒），浅底翻深墨。 */
[data-bg="light"] .mvp {
  --text: #2b2723;
}
/* W2 第24批：实色绿 #8a9a7a 双主题均不达标（深 3.61 / 浅 2.16）；
   深底提亮 #9fb38c、浅底加深 #5e6b40。 */
.mvp-hour-item.current .mvp-hour-tag,
.mvp-tab.on {
  color: #9fb38c;
}
[data-bg="light"] .mvp-hour-item.current .mvp-hour-tag,
[data-bg="light"] .mvp-tab.on {
  color: #3e4a28;
}
</style>
