<template>
  <section class="mtp">
    <header class="hf-panel-head mtp-head">
      <h3 class="hf-panel-title mtp-title">📈 指标趋势档案</h3>
      <p class="hf-panel-sub mtp-sub">趋势 · 关联 · 预警 · 持续记录，让身体数据慢慢显影</p>
    </header>

    <!-- 温和洞察 -->
    <div class="mtp-insights" v-if="insights.length">
      <p v-for="(ins, i) in insights" :key="i" class="mtp-insight">{{ ins }}</p>
    </div>

    <!-- 空态 / 数据不足 -->
    <div class="mtp-empty" v-if="!analysis || analysis.metricTrends.length === 0">
      <span>🌱</span>
      <p>趋势还没生成。持续记录健康数据，趋势会在这里慢慢显影——上升、回落、起伏，皆是身体的回响。</p>
    </div>

    <template v-else>
      <!-- 整体评估 -->
      <div class="mtp-overall">
        <p class="mtp-assessment">{{ analysis.overallAssessment }}</p>
        <span class="mtp-trend-badge" :class="'dir-' + analysis.overallTrend">
          {{ DIRECTION_META[analysis.overallTrend].icon }} 整体{{ DIRECTION_META[analysis.overallTrend].label }}
        </span>
      </div>

      <!-- 最佳 / 最需关注 -->
      <div class="mtp-best-worst" v-if="analysis.bestMetric || analysis.worstMetric">
        <span class="mtp-bw best" v-if="analysis.bestMetric">🌟 最佳：{{ analysis.bestMetric.label }}（{{ analysis.bestMetric.score }} 分）</span>
        <span class="mtp-bw worst" v-if="analysis.worstMetric && analysis.worstMetric.type !== analysis.bestMetric?.type">🧡 关注：{{ analysis.worstMetric.label }}（{{ analysis.worstMetric.score }} 分）</span>
      </div>

      <!-- 指标趋势卡片 -->
      <div class="mtp-trends">
        <div v-for="t in analysis.metricTrends" :key="t.metricType" class="mtp-trend">
          <div class="mtp-trend-head">
            <span class="mtp-trend-label">{{ t.label }}</span>
            <span class="mtp-trend-dir" :class="'dir-' + t.direction">{{ DIRECTION_META[t.direction].icon }} {{ DIRECTION_META[t.direction].label }}</span>
          </div>
          <div class="mtp-trend-body">
            <span class="mtp-trend-value">{{ t.currentValue }} <small>{{ t.unit }}</small></span>
            <span class="mtp-trend-status" :class="'st-' + t.targetStatus">{{ TARGET_STATUS_META[t.targetStatus].label }}</span>
          </div>
          <div class="mtp-trend-meta">
            <span>均值 {{ t.periodAverage }} {{ t.unit }}</span>
            <span>斜率 {{ t.slope }}</span>
            <span>波动 {{ Math.round(t.volatility * 100) }}%</span>
          </div>
        </div>
      </div>

      <!-- 关联分析 -->
      <div class="mtp-corr" v-if="correlations.length">
        <h4 class="mtp-sec-title">🔗 指标关联</h4>
        <div v-for="(c, i) in correlations.slice(0, 5)" :key="i" class="mtp-corr-item">
          <span class="mtp-corr-pair">{{ c.metricALabel }} ↔ {{ c.metricBLabel }}</span>
          <span class="mtp-corr-coef" :class="{ sig: c.isSignificant }">r = {{ c.coefficient }}</span>
          <span class="mtp-corr-strength">{{ STRENGTH_LABEL[c.strength] }}</span>
        </div>
      </div>

      <!-- 趋势预警 -->
      <div class="mtp-alerts" v-if="alerts.length">
        <h4 class="mtp-sec-title">🚨 趋势预警</h4>
        <div v-for="a in alerts" :key="a.id" class="mtp-alert" :class="'sev-' + a.severity">
          <div class="mtp-alert-head">
            <span class="mtp-alert-sev">{{ SEVERITY_META[a.severity].icon }} {{ SEVERITY_META[a.severity].label }}</span>
            <span class="mtp-alert-title">{{ a.title }}</span>
            <button class="mtp-alert-ack" v-if="!a.acknowledged" @click="acknowledge(a.id)">确认</button>
          </div>
          <p class="mtp-alert-desc">{{ a.description }}</p>
          <p class="mtp-alert-sug">💡 {{ a.suggestion }}</p>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../utils/time'
import { computed, watch } from 'vue'
import { useMetricTrends, metricTrendsInsights } from '../modules/body/metric-trends'
import type { TrendDirection, MetricTrendData, TrendAlert } from '../modules/body/metric-trends'
import type { BodyMetric } from '../modules/body/types'
import type { BodyLog } from '../stores/health'

const props = defineProps<{ logs: BodyLog[] }>()

const {
  analysis,
  correlations,
  alerts,
  computeTrend,
  findCorrelations,
  generateTrendAlerts,
  acknowledgeAlert,
} = useMetricTrends()

const DIRECTION_META: Record<TrendDirection, { label: string; icon: string }> = {
  up: { label: '上升', icon: '↑' },
  down: { label: '下降', icon: '↓' },
  stable: { label: '平稳', icon: '→' },
  fluctuating: { label: '波动', icon: '↕' },
}
const TARGET_STATUS_META: Record<MetricTrendData['targetStatus'], { label: string }> = {
  on_target: { label: '达标' },
  below_target: { label: '低于目标' },
  above_target: { label: '高于目标' },
}
const SEVERITY_META: Record<TrendAlert['severity'], { label: string; icon: string }> = {
  critical: { label: '严重', icon: '🔴' },
  warning: { label: '警告', icon: '🟡' },
  info: { label: '提示', icon: '🔵' },
}
const STRENGTH_LABEL: Record<string, string> = {
  strong_positive: '强正相关', moderate_positive: '中等正相关', weak_positive: '弱正相关',
  none: '无明显相关', weak_negative: '弱负相关', moderate_negative: '中等负相关', strong_negative: '强负相关',
}

function logsToMetrics(logs: BodyLog[]): BodyMetric[] {
  const out: BodyMetric[] = []
  for (const l of logs) {
    const date = getLocalDateKey(new Date(l.at))
    if (l.type === 'sleep' && typeof l.value.hours === 'number') {
      out.push({ id: `m_${l.id}`, type: 'sleep', value: l.value.hours, unit: '小时', timestamp: l.at, date })
    } else if (l.type === 'exercise' && typeof l.value.minutes === 'number') {
      out.push({ id: `m_${l.id}`, type: 'exercise', value: l.value.minutes, unit: '分钟', timestamp: l.at, date })
    }
  }
  return out
}

const metrics = computed(() => logsToMetrics(props.logs))
const insights = computed(() => metricTrendsInsights(analysis.value, correlations.value, alerts.value))

watch(metrics, (m) => {
  if (m.length === 0) return
  computeTrend(m, { days: 30 })
  findCorrelations(m)
  generateTrendAlerts(m)
}, { immediate: true })

function acknowledge(id: string) { acknowledgeAlert(id) }
</script>

<style scoped>
.mtp {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: linear-gradient(160deg, rgba(90, 184, 160, 0.08), rgba(107, 159, 196, 0.05));
  border: 1px solid rgba(90, 184, 160, 0.25);
  border-radius: var(--hf-r-lg);
}
.mtp-head { margin-bottom: var(--hf-s-sm); }
.mtp-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-base); color: #1a1a2e; }
.mtp-sub { margin: 0; font-size: var(--hf-f-xs); color: #7a8a9a; }
.mtp-insights { margin: var(--hf-s-sm) 0; }
.mtp-insight {
  margin: var(--hf-s-xs) 0; padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary);
  background: var(--hf-surface); border-radius: var(--hf-r-sm); border-left: 3px solid var(--accent-cyan);
}
.mtp-empty { padding: var(--hf-s-xl); text-align: center; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); }
.mtp-empty span { display: block; font-size: var(--hf-f-3xl); margin-bottom: var(--hf-s-xs); }
.mtp-empty p { margin: 0; line-height: 1.6; }
.mtp-overall { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.mtp-assessment { margin: 0; font-size: var(--hf-f-sm); color: #1a1a2e; flex: 1; min-width: 200px;
}
.mtp-trend-badge { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(107, 159, 196, 0.12); color: #3d7ea6; }
.mtp-trend-badge.dir-up { background: rgba(90, 184, 160, 0.15); color: #2e8b6a; }
.mtp-trend-badge.dir-down { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.15); color: #b04a3a; }
.mtp-best-worst { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.mtp-bw { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); }
.mtp-bw.best { background: rgba(90, 184, 160, 0.12); color: #2e8b6a; }
.mtp-bw.worst { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.15); color: #b08a2a; }
.mtp-trends { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.mtp-trend { padding: var(--hf-s-sm); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7); border: 1px solid rgba(90, 184, 160, 0.2); border-radius: var(--hf-r-md); }
.mtp-trend-head { display: flex; justify-content: space-between; align-items: center; }
.mtp-trend-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }
.mtp-trend-dir { font-size: var(--hf-f-xs); color: #3d7ea6; }
.mtp-trend-dir.dir-up { color: #2e8b6a; }
.mtp-trend-dir.dir-down { color: #b04a3a; }
.mtp-trend-body { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin: var(--hf-s-xs) 0; }
.mtp-trend-value { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: #1a1a2e; }
.mtp-trend-value small { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-regular); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.mtp-trend-status { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.mtp-trend-status.st-on_target { background: rgba(90, 184, 160, 0.15); color: #2e8b6a; }
.mtp-trend-status.st-below_target { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.15); color: #b04a3a; }
.mtp-trend-status.st-above_target { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18); color: #b08a2a; }
.mtp-trend-meta { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.mtp-sec-title { margin: var(--hf-s-sm) 0 var(--hf-s-xs); font-size: var(--hf-f-sm); color: #1a1a2e; }
.mtp-corr-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); margin: var(--hf-s-xs) 0; background: var(--hf-surface); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); }
.mtp-corr-pair { color: #1a1a2e; font-weight: var(--hf-fw-semibold); }
.mtp-corr-coef { color: #3d7ea6; }
.mtp-corr-coef.sig { color: #2e8b6a; font-weight: var(--hf-fw-semibold); }
.mtp-corr-strength { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.mtp-alert { padding: var(--hf-s-sm) var(--hf-s-sm); margin: var(--hf-s-xs) 0; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7); border-radius: var(--hf-r-sm); border-left: 3px solid var(--accent-blue); }
.mtp-alert.sev-critical { border-left-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.mtp-alert.sev-warning { border-left-color: var(--warning); }
.mtp-alert.sev-info { border-left-color: var(--accent-blue); }
.mtp-alert-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.mtp-alert-sev { font-size: var(--hf-f-xs); }
.mtp-alert-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: #1a1a2e; flex: 1; }
.mtp-alert-ack {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(107, 159, 196, 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: #3d7ea6; cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.mtp-alert-ack:hover { background: rgba(107, 159, 196, 0.1); }
.mtp-alert-desc { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #4a5a6a; }
.mtp-alert-sug { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

/* W2 第25批：mtp-sub 浅底翻深（深底 #7a8a9a 零变化，值守恒） */
[data-bg="light"] .mtp-sub { color: #46627d; }
</style>
