<template>
  <section class="wt-panel" data-testid="wt-panel" data-enter>
    <header class="hf-panel-head wt-head">
      <h2 class="hf-panel-title wt-title">长期趋势 · 三条曲线</h2>
      <span class="hf-panel-status wt-badge">默认关 · 本地私有</span>
    </header>

    <!-- 沉默默认：不预读、不渲染曲线 -->
    <div v-if="!enabled" class="wt-off">
      <p class="wt-desc">
        把情绪强度、运动分钟、活动分钟按同一时间窗口并排回望。只读呈现，不做目标评判；
        数据仅存本机，不联网、不上报。
      </p>
      <button class="hf-btn" data-testid="wt-enable" @click="setEnabled(true)">开启长期趋势</button>
    </div>

    <template v-else>
      <div class="wt-bar">
        <div class="wt-windows" role="group" aria-label="时间窗口">
          <button
            v-for="d in windows"
            :key="d"
            type="button"
            class="wt-window"
            :class="{ 'wt-window--on': windowDays === d }"
            :aria-pressed="windowDays === d"
            :data-testid="`wt-window-${d}`"
            @click="setWindowDays(d)"
          >{{ d }} 天</button>
        </div>
        <button class="hf-btn hf-btn--ghost" data-testid="wt-disable" @click="setEnabled(false)">关闭</button>
      </div>

      <div class="wt-grid">
        <article v-for="line in lines" :key="line.key" class="wt-card" :data-testid="`wt-line-${line.key}`">
          <div class="wt-card-head">
            <span class="wt-card-name">{{ line.name }}</span>
            <span class="wt-card-metric">峰值 {{ line.peak }} · 均值 {{ line.avg }}</span>
          </div>
          <svg class="wt-svg" viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="line.points" fill="none" :stroke="line.color" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" />
          </svg>
          <div class="wt-card-axis">
            <span>{{ line.from }}</span>
            <span>{{ line.to }}</span>
          </div>
        </article>
      </div>

      <p class="wt-note">来源：本机情绪记录 / 运动手记 / 身体三环日志。仅作状态呈现，不构成建议。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  aggregateByDate,
  useWellnessTrends,
  type TrendPoint,
} from '../modules/wellness/wellness-trends'
import { useEmotionGarden } from '../modules/emotion/emotion-store'
import { useExerciseTracker } from '../modules/body/exercise-tracker'
import { getBodyRingLogs } from '../modules/body/rings'
import { getLocalDateKey } from '../utils/time'

const { enabled, windowDays, setEnabled, setWindowDays, windows } = useWellnessTrends()
const todayKey = getLocalDateKey()

// 模块级单例句柄：提到 setup 顶部，避免 computed 每次重读磁盘
const emotionGarden = useEmotionGarden()
const exercise = useExerciseTracker()

interface Line {
  key: 'emotion' | 'exercise' | 'activity'
  name: string
  color: string
  points: string
  peak: number
  avg: number
  from: string
  to: string
}

function pointsOf(series: TrendPoint[]): string {
  if (!series.length) return ''
  const max = Math.max(...series.map(p => p.value), 1)
  return series.map((p, i) => {
    const x = series.length === 1 ? 150 : 2 + (i / (series.length - 1)) * 296
    const y = 46 - Math.min(1, p.value / max) * 42
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
}

function metricOf(series: TrendPoint[], mode: 'sum' | 'avg'): { peak: number; avg: number } {
  if (!series.length) return { peak: 0, avg: 0 }
  const peak = Math.max(...series.map(p => p.value))
  const avg = series.reduce((s, p) => s + p.value, 0) / series.length
  const digits = mode === 'avg' ? 1 : 0
  return { peak: Number(peak.toFixed(digits)), avg: Number(avg.toFixed(digits)) }
}

function buildLine(
  key: Line['key'],
  name: string,
  color: string,
  series: TrendPoint[],
  mode: 'sum' | 'avg',
): Line {
  return {
    key,
    name,
    color,
    points: pointsOf(series),
    ...metricOf(series, mode),
    from: series[0]?.date ?? '',
    to: series[series.length - 1]?.date ?? '',
  }
}

const lines = computed<Line[]>(() => {
  const days = windowDays.value
  const emotion = aggregateByDate(
    emotionGarden.records.value,
    days,
    todayKey,
    r => getLocalDateKey(new Date(r.createdAt)),
    r => r.intensity ?? 3,
    'avg',
  )
  const exerciseSeries = aggregateByDate(
    exercise.records.value,
    days,
    todayKey,
    r => r.date,
    r => r.duration,
  )
  const activity = aggregateByDate(
    getBodyRingLogs(),
    days,
    todayKey,
    h => h.date,
    h => h.activityMinutes,
  )
  return [
    buildLine('emotion', '情绪强度', 'var(--hf-accent, rgb(240,192,64))', emotion, 'avg'),
    buildLine('exercise', '运动分钟', 'var(--hf-success, #8fe0b0)', exerciseSeries, 'sum'),
    buildLine('activity', '活动分钟', 'var(--hf-info, #93b8e0)', activity, 'sum'),
  ]
})
</script>

<style scoped>
.wt-panel {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-overlay-white-10);
  background: var(--hf-surface-1, var(--card));
}
.wt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.wt-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: 600;
}
.wt-badge {
  font-size: var(--hf-f-xs);
  opacity: 0.72;
}
.wt-off,
.wt-desc {
  margin: var(--hf-s-sm) 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.84;
}
.wt-btn {
  appearance: none;
  border: 1px solid var(--hf-overlay-white-14);
  border-radius: var(--hf-r-pill, 8px);
  background: var(--hf-accent, rgb(240, 192, 64));
  color: var(--hf-ink-on-accent, #1a140c);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.wt-btn--ghost {
  background: transparent;
  color: var(--foreground);
}
.wt-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-sm) 0;
  flex-wrap: wrap;
}
.wt-windows {
  display: inline-flex;
  gap: var(--hf-s-xs);
}
.wt-window {
  appearance: none;
  border: 1px solid var(--hf-overlay-white-10);
  border-radius: var(--hf-r-pill, 8px);
  background: transparent;
  color: var(--foreground);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.wt-window--on {
  border-color: var(--hf-accent, rgb(240, 192, 64));
  color: var(--hf-accent, rgb(240, 192, 64));
}
.wt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--hf-s-sm);
}
.wt-card {
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  min-width: 0;
}
.wt-card-head {
  display: flex;
  justify-content: space-between;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
}
.wt-card-name { font-weight: 600; }
.wt-card-metric { opacity: 0.72; }
.wt-svg {
  display: block;
  width: 100%;
  height: 48px;
  margin: var(--hf-s-xs) 0 2px;
}
.wt-card-axis {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-micro);
  opacity: 0.6;
}
.wt-note {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-micro);
  opacity: 0.62;
  line-height: 1.5;
}
</style>
