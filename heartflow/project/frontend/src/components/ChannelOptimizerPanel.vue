<template>
  <section class="cop" aria-label="渠道优化">
    <div class="hf-panel-head cop-head">
      <span class="hf-panel-title cop-title">📈 渠道优化</span>
      <span class="hf-panel-sub cop-sub">概览 · 建议 · 组合 · 时段 · 历史</span>
    </div>

    <div class="cop-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="cop-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 概览 -->
    <template v-if="tab === 'overview'">
      <div class="cop-stats">
        <div class="cop-stat">
          <span class="cop-stat-value">{{ state.totalOptimizations }}</span>
          <span class="cop-stat-label">累计优化</span>
        </div>
        <div class="cop-stat">
          <span class="cop-stat-value">{{ state.cumulativeImprovement }}%</span>
          <span class="cop-stat-label">累计提升</span>
        </div>
        <div class="cop-stat">
          <span class="cop-stat-value">{{ activeSuggestions.length }}</span>
          <span class="cop-stat-label">待处理建议</span>
        </div>
      </div>
      <div class="cop-state-row">
        <span class="cop-state-label">自动优化</span>
        <button class="cop-toggle" :class="{ on: state.autoOptimizeEnabled }" @click="handleToggleAuto">
          {{ state.autoOptimizeEnabled ? '已启用' : '已停用' }}
        </button>
        <span v-if="needsOptimization" class="hf-panel-status cop-badge">需要优化</span>
      </div>
      <p v-if="state.lastOptimizedAt" class="cop-last">上次优化：{{ formatTime(state.lastOptimizedAt) }}</p>
      <div v-if="recentHistory.length" class="cop-mini-history">
        <div v-for="rec in recentHistory" :key="rec.id" class="cop-mini-item">
          <span class="cop-mini-action">{{ actionLabel(rec.action) }}</span>
          <span class="cop-mini-channel">{{ channelLabel(rec.channel) }}</span>
          <span class="cop-mini-effect" :class="`eff-${rec.effect}`">{{ effectLabel(rec.effect) }}</span>
        </div>
      </div>
      <p v-else class="cop-empty">暂无优化历史。</p>
    </template>

    <!-- 建议 -->
    <template v-else-if="tab === 'suggestions'">
      <div v-if="activeSuggestions.length" class="cop-list">
        <div v-for="s in activeSuggestions" :key="s.id" class="cop-sug" :class="`sev-${s.severity}`">
          <div class="cop-sug-head">
            <span class="cop-sug-sev">{{ severityLabel(s.severity) }}</span>
            <span class="cop-sug-title">{{ s.title }}</span>
          </div>
          <p class="cop-sug-desc">{{ s.description }}</p>
          <div class="cop-sug-metric">
            <span>{{ s.currentValue }}</span>
            <span class="cop-sug-arrow">→</span>
            <span>{{ s.suggestedValue }}</span>
            <span class="cop-sug-improve">+{{ s.expectedImprovement }}</span>
          </div>
          <div class="cop-sug-actions">
            <span class="cop-sug-conf">置信度 {{ Math.round(s.confidence * 100) }}%</span>
            <button class="hf-btn hf-btn--sm" @click="handleApply(s.id)">应用建议</button>
          </div>
        </div>
      </div>
      <p v-else class="cop-empty">暂无待处理建议。</p>
    </template>

    <!-- 组合 -->
    <template v-else-if="tab === 'combos'">
      <div v-if="recommendations.length" class="cop-list">
        <div v-for="c in recommendations" :key="c.id" class="cop-combo">
          <div class="cop-combo-head">
            <span class="cop-combo-name">{{ c.name }}</span>
            <span class="cop-combo-score">{{ c.expectedScore }} 分</span>
          </div>
          <p class="cop-combo-desc">{{ c.description }}</p>
          <div class="cop-combo-channels">
            <span v-for="ch in c.channels" :key="ch" class="cop-combo-channel">{{ channelLabel(ch) }}</span>
          </div>
          <div class="cop-combo-meta">
            <span>场景：{{ c.scenarios.join('、') }}</span>
            <span>置信度 {{ Math.round(c.confidence * 100) }}%</span>
          </div>
        </div>
      </div>
      <p v-else class="cop-empty">暂无组合推荐。</p>
    </template>

    <!-- 时段 -->
    <template v-else-if="tab === 'time'">
      <template v-if="timeSlots">
        <div class="cop-block">
          <span class="cop-block-label">最佳时段</span>
          <div class="cop-hours">
            <span v-for="h in timeSlots.bestHours" :key="h.hour" class="cop-hour cop-hour--best">{{ h.label }}</span>
          </div>
        </div>
        <div class="cop-block">
          <span class="cop-block-label">最差时段</span>
          <div class="cop-hours">
            <span v-for="h in timeSlots.worstHours" :key="h.hour" class="cop-hour cop-hour--worst">{{ h.label }}</span>
          </div>
        </div>
        <div class="cop-block">
          <span class="cop-block-label">建议推送窗口</span>
          <div v-for="w in timeSlots.recommendedWindows" :key="w.label" class="cop-window cop-window--rec">
            {{ w.label }}
          </div>
        </div>
        <div class="cop-block">
          <span class="cop-block-label">避开窗口</span>
          <div v-for="w in timeSlots.avoidWindows" :key="w.label" class="cop-window cop-window--avoid">
            {{ w.label }}
          </div>
        </div>
      </template>
      <p v-else class="cop-empty">暂无时段分析。</p>
    </template>

    <!-- 历史 -->
    <template v-else>
      <div v-if="state.history.length" class="cop-list">
        <div v-for="rec in state.history" :key="rec.id" class="cop-hist">
          <div class="cop-hist-head">
            <span class="cop-hist-action">{{ actionLabel(rec.action) }}</span>
            <span class="cop-hist-channel">{{ channelLabel(rec.channel) }}</span>
            <span class="cop-hist-effect" :class="`eff-${rec.effect}`">{{ effectLabel(rec.effect) }}</span>
          </div>
          <div class="cop-hist-meta">
            <span>{{ rec.beforeValue }} → {{ rec.afterValue }}</span>
            <span>{{ formatTime(rec.appliedAt) }}</span>
          </div>
        </div>
      </div>
      <p v-else class="cop-empty">暂无优化历史。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useChannelOptimizer } from '../modules/touchpoints/channel-optimizer'
import type { ChannelPerformance, HourlyPerformance } from '../modules/touchpoints/touch-analytics'
import type { ChannelConfig, PushRecord } from '../modules/touchpoints/push-channel'

const props = defineProps<{
  performances: ChannelPerformance[]
  hourlyPerformance: HourlyPerformance[]
  channels: ChannelConfig[]
  records: PushRecord[]
}>()

const {
  optimizerState,
  recommendations,
  timeSlots,
  activeSuggestions,
  recentHistory,
  needsOptimization,
  refreshSuggestions,
  refreshRecommendations,
  analyzeTimeSlots,
  applySuggestion,
  enableAutoOptimize,
  disableAutoOptimize,
} = useChannelOptimizer()

const state = computed(() => optimizerState.value)

const tab = ref<'overview' | 'suggestions' | 'combos' | 'time' | 'history'>('overview')
const tabs = [
  { key: 'overview', label: '概览' },
  { key: 'suggestions', label: '建议' },
  { key: 'combos', label: '组合' },
  { key: 'time', label: '时段' },
  { key: 'history', label: '历史' },
] as const

function regenerate() {
  if (props.performances.length && props.hourlyPerformance.length) {
    refreshSuggestions(props.performances, props.channels, props.records, props.hourlyPerformance)
    refreshRecommendations(props.performances)
    analyzeTimeSlots(props.hourlyPerformance)
  }
}

onMounted(regenerate)
watch(
  () => [props.performances, props.hourlyPerformance, props.records],
  regenerate,
)

const SEVERITY_LABELS: Record<string, string> = {
  critical: '严重',
  warning: '警告',
  info: '提示',
  positive: '正向',
}

function severityLabel(severity: string): string {
  return SEVERITY_LABELS[severity] ?? severity
}

const ACTION_LABELS: Record<string, string> = {
  increase_priority: '提升优先级',
  decrease_priority: '降低优先级',
  enable_channel: '启用渠道',
  disable_channel: '停用渠道',
  adjust_max_daily: '调整日上限',
  adjust_preferred_hours: '调整时段',
  swap_channel_order: '调整顺序',
  add_fallback: '添加降级',
  remove_fallback: '移除降级',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action
}

const EFFECT_LABELS: Record<string, string> = {
  improved: '改善',
  no_change: '无变化',
  degraded: '退化',
}

function effectLabel(effect: string): string {
  return EFFECT_LABELS[effect] ?? effect
}

const CHANNEL_LABELS: Record<string, string> = {
  browser: '浏览器',
  desktop: '桌面',
  email: '邮件',
  'in-app': '应用内',
  widget: '小组件',
}

function channelLabel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? channel
}

function handleToggleAuto(): void {
  if (state.value.autoOptimizeEnabled) {
    disableAutoOptimize()
  } else {
    enableAutoOptimize(24)
  }
}

function handleApply(id: string): void {
  applySuggestion(id, props.channels)
}

function formatTime(ts: string): string {
  return ts.slice(0, 16).replace('T', ' ')
}
</script>

<style scoped>
.cop {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.cop-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.cop-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.cop-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.cop-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.cop-tab.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.cop-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cop-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  min-width: 72px;
}
.cop-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.cop-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-state-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cop-state-label {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
}
.cop-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.cop-toggle.on {
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}
.cop-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.cop-last {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cop-sug,
.cop-combo,
.cop-hist {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.cop-sug-head,
.cop-combo-head,
.cop-hist-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cop-sug-sev {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  flex-shrink: 0;
}
.sev-critical .cop-sug-sev {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.sev-warning .cop-sug-sev {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
}
.sev-info .cop-sug-sev {
  background: rgba(107, 159, 196, 0.14);
  color: var(--accent-text);
}
.sev-positive .cop-sug-sev {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.cop-sug-title,
.cop-combo-name {
  flex: 1;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.cop-sug-desc,
.cop-combo-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  line-height: 1.5;
  margin: var(--hf-s-sm) 0;
}
.cop-sug-metric {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-sm);
}
.cop-sug-arrow {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-sug-improve {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.cop-sug-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cop-sug-conf {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-right: auto;
}
.cop-btn--small {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--warning);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: var(--warning);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.cop-combo-score {
  font-size: var(--hf-f-xs);
  color: var(--warning);
  flex-shrink: 0;
}
.cop-combo-channels {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.cop-combo-channel {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.6);
}
.cop-combo-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.cop-block-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cop-hours {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.cop-hour {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
}
.cop-hour--best {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.cop-hour--worst {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.cop-window {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  margin-bottom: var(--hf-s-xs);
}
.cop-window--rec {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.cop-window--avoid {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.cop-mini-history {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.cop-mini-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-1);
}
.cop-mini-action,
.cop-hist-action {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
}
.cop-mini-channel,
.cop-hist-channel {
  flex: 1;
  color: var(--text-primary);
}
.cop-mini-effect,
.cop-hist-effect {
  font-size: var(--hf-f-micro);
}
.eff-improved {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.eff-no_change {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.eff-degraded {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.cop-hist-meta {
  display: flex;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xs);
}
.cop-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
</style>
