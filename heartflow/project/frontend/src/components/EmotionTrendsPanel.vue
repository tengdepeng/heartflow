<template>
  <section class="etp" data-enter>
    <div class="hf-panel-head etp-head">
      <span class="hf-panel-title etp-title">📈 情绪趋势</span>
      <span v-if="summary" class="etp-trend" :class="`etp-trend--${summary.overallTrend}`">
        {{ trendLabel(summary.overallTrend) }}
      </span>
    </div>

    <!-- 时间窗口：与身体温室长期趋势共享，默认 30 天零行为变化 -->
    <div class="etp-window-bar" role="group" aria-label="情绪趋势时间窗口">
      <button
        v-for="d in windows"
        :key="d"
        type="button"
        class="etp-window"
        :class="{ 'etp-window--on': windowDays === d }"
        :aria-pressed="windowDays === d"
        :data-testid="`etp-window-${d}`"
        @click="setWindowDays(d)"
      >{{ d }} 天</button>
    </div>

    <!-- 概览指标 -->
    <div v-if="summary" class="etp-metrics">
      <div class="etp-metric">
        <b>{{ summary.totalRecords }}</b><span>近 {{ windowDays }} 天记录</span>
      </div>
      <div class="etp-metric">
        <b :style="{ color: emotionColor(summary.dominantEmotion) }">{{ emotionLabel(summary.dominantEmotion) }}</b><span>主导情绪</span>
      </div>
      <div class="etp-metric">
        <b>{{ summary.stabilityScore }}</b><span>稳定度</span>
      </div>
      <div class="etp-metric">
        <b>{{ pct(summary.positiveRatio) }}</b><span>积极占比</span>
      </div>
      <div class="etp-metric">
        <b>{{ pct(summary.negativeRatio) }}</b><span>消极占比</span>
      </div>
      <div class="etp-metric">
        <b>{{ Math.round(summary.diversityIndex * 100) }}%</b><span>情绪多样</span>
      </div>
    </div>

    <!-- 趋势折线 -->
    <div v-if="trendPoints.length > 1" class="etp-chart">
      <svg :viewBox="`0 0 ${W} ${H}`" class="etp-svg" preserveAspectRatio="none">
        <defs>
          <linearGradient id="etp-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(240,192,64,0.28)" />
            <stop offset="100%" stop-color="rgba(240,192,64,0)" />
          </linearGradient>
        </defs>
        <polygon :points="areaPoints" fill="url(#etp-fill)" />
        <polyline :points="linePoints" fill="none" stroke="rgba(240,192,64,0.7)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
      <div class="etp-chart-labels">
        <span>{{ trendPoints[0].label }}</span>
        <span>{{ trendPoints[trendPoints.length - 1].label }}</span>
      </div>
    </div>

    <!-- 情绪分布 -->
    <div v-if="distribution.length" class="etp-dist">
      <div v-for="d in distribution" :key="d.type" class="etp-dist-row">
        <span class="etp-dist-dot" :style="{ background: d.color }"></span>
        <span class="etp-dist-label">{{ d.label }}</span>
        <div class="etp-dist-bar"><i :style="{ width: d.pct + '%', background: d.color }"></i></div>
        <span class="etp-dist-count">{{ d.count }}</span>
      </div>
    </div>

    <!-- 情绪模式 -->
    <div v-if="patterns.length" class="etp-block">
      <div class="etp-block-title">识别到的情绪模式</div>
      <div v-for="p in patterns.slice(0, 4)" :key="p.id" class="etp-pattern">
        <span class="etp-pattern-name">{{ p.name }}</span>
        <span class="etp-pattern-conf">{{ Math.round(p.confidence * 100) }}%</span>
        <span class="etp-pattern-desc">{{ p.description }}</span>
      </div>
    </div>

    <!-- 未来预测 -->
    <div v-if="predictions.length" class="etp-block">
      <div class="etp-block-title">未来情绪预测</div>
      <div class="etp-pred-row">
        <div v-for="pred in predictions.slice(0, 5)" :key="pred.date" class="etp-pred">
          <span class="etp-pred-date">{{ pred.date.slice(5) }}</span>
          <span class="etp-pred-icon">{{ emotionIcon(pred.predictedDominant) }}</span>
          <span class="etp-pred-label">{{ emotionLabel(pred.predictedDominant) }}</span>
        </div>
      </div>
    </div>

    <p v-if="!summary || summary.totalRecords === 0" class="etp-empty">
      记录第一朵情绪之花，趋势分析会在这里展开。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useEmotionTrends } from '../modules/emotion/emotion-trends'
import { useWellnessTrends } from '../modules/wellness/wellness-trends'
import { EMOTION_FLOWERS } from '../modules/emotion/types'
import type { EmotionRecord, EmotionType } from '../modules/emotion/types'

const props = defineProps<{ records: EmotionRecord[] }>()

const { analyzeAll } = useEmotionTrends()
// 与身体温室「长期趋势」共享同一窗口 KV：默认 30 天，与既有口径一致
const { windowDays, windows, setWindowDays } = useWellnessTrends()

const analysis = computed(() => analyzeAll(props.records, windowDays.value))
const summary = computed(() => analysis.value.summary)
const patterns = computed(() => analysis.value.patterns)
const predictions = computed(() => analysis.value.predictions)

const W = 320
const H = 72

const trendPoints = computed(() => {
  const trends = analysis.value.trends
  if (trends.length <= 1) return []
  // 按统一窗口取点，避免过密；默认 30 天与既有口径一致
  return trends.slice(-windowDays.value)
})

const linePoints = computed(() => {
  const pts = trendPoints.value
  if (pts.length < 2) return ''
  const max = Math.max(...pts.map(p => p.total), 1)
  return pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * W
      const y = H - (p.total / max) * (H - 8) - 4
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})

const areaPoints = computed(() => {
  const pts = trendPoints.value
  if (pts.length < 2) return ''
  const max = Math.max(...pts.map(p => p.total), 1)
  const line = pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * W
      const y = H - (p.total / max) * (H - 8) - 4
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return `${line} ${W},${H} 0,${H}`
})

const distribution = computed(() => {
  const counts: Record<string, number> = {}
  for (const r of props.records) {
    counts[r.type] = (counts[r.type] ?? 0) + 1
  }
  const total = Math.max(1, props.records.length)
  return Object.entries(counts)
    .map(([type, count]) => ({
      type,
      label: emotionLabel(type),
      color: emotionColor(type),
      count,
      pct: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count)
})

function emotionLabel(type: string): string {
  return EMOTION_FLOWERS[type as EmotionType]?.label ?? type
}

function emotionColor(type: string): string {
  return EMOTION_FLOWERS[type as EmotionType]?.color ?? '#8a9a7a'
}

function emotionIcon(type: string): string {
  const map: Record<string, string> = {
    happy: '🌼', calm: '🌿', sad: '🌧️', anxious: '⚡', angry: '🔥',
  }
  return map[type] ?? '🌸'
}

function trendLabel(t: string): string {
  const map: Record<string, string> = {
    improving: '回暖中', declining: '走低中', stable: '平稳', volatile: '波动',
  }
  return map[t] ?? t
}

function pct(r: number): string {
  return Math.round(r * 100) + '%'
}
</script>

<style scoped>
.etp {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  backdrop-filter: blur(6px);
}

.etp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.etp-window-bar {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.etp-window {
  appearance: none;
  border: 1px solid var(--hf-overlay-white-10);
  border-radius: var(--hf-r-pill, 8px);
  background: transparent;
  color: var(--foreground);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.etp-window--on {
  border-color: var(--hf-accent, rgb(240, 192, 64));
  color: var(--hf-accent, rgb(240, 192, 64));
}

.etp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
  color: rgba(var(--hf-ink-white-rgb), 0.92);
}

.etp-trend {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  border: 1px solid var(--hf-overlay-white-7);
}

.etp-trend--improving { color: #8fe0b0; }
.etp-trend--declining { color: #e08a8a; }
/* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
   ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
.etp-trend--stable { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); }
.etp-trend--volatile { color: #e0a0c0; }

.etp-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.etp-metric {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}

.etp-metric b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: rgba(var(--hf-ink-white-rgb), 0.95);
  line-height: 1.2;
}

.etp-metric span {
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-2);
}

.etp-chart {
  margin-bottom: var(--hf-s-md);
}

.etp-svg {
  width: 100%;
  height: 72px;
  display: block;
}

.etp-chart-labels {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-1);
  margin-top: var(--hf-s-xs);
}

.etp-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}

.etp-dist-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-ink-strong-3);
}

.etp-dist-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.etp-dist-label { flex: 0 0 44px; }
.etp-dist-bar { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: var(--hf-overlay-white-6); overflow: hidden; }
.etp-dist-bar i { display: block; height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl); }
.etp-dist-count { flex: 0 0 24px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-white-rgb), 0.5); }

.etp-block { margin-bottom: var(--hf-s-md); }

.etp-block-title {
  font-size: var(--hf-f-xs);
  color: var(--hf-ink-strong-2);
  letter-spacing: 0.04em;
  margin-bottom: var(--hf-s-sm);
}

.etp-pattern {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-xs);
  flex-wrap: wrap;
}

.etp-pattern-name { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-white-rgb), 0.9); font-weight: var(--hf-fw-medium); }
.etp-pattern-conf { font-size: var(--hf-f-xs); color: var(--warning); }
.etp-pattern-desc { flex: 1 1 100%; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-white-rgb), 0.5); line-height: 1.5; }

.etp-pred-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-xs);
}

.etp-pred {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}

.etp-pred-date { font-size: var(--hf-f-micro); color: var(--hf-ink-strong-1); }
.etp-pred-icon { font-size: var(--hf-icon-sm); }
.etp-pred-label { font-size: var(--hf-f-micro); color: var(--hf-ink-strong-3); }

.etp-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-etp-empty-fg, rgba(255, 255, 255, 0.6));
  margin: 0;
  line-height: 1.6;
}
[data-bg="light"] .etp-empty { --w2-etp-empty-fg: rgba(62, 52, 40, 0.9); } /* 原 var(--hf-ink-strong-1)=0.61α 仅 4.37，深墨 0.9→8.6 */

@media (max-width: 639px) {
  .etp-metrics { grid-template-columns: repeat(2, 1fr); }
  .etp-pred-row { grid-template-columns: repeat(5, 1fr); }
}
</style>
