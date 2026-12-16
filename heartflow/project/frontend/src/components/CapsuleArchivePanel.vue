<template>
  <section class="caparch">
    <div class="hf-panel-head caparch-head">
      <div class="caparch-title-wrap">
        <span class="hf-panel-title caparch-title">⏳ 胶囊档案</span>
        <span class="hf-panel-sub caparch-sub">一封封封存与开启，拢成一册安放</span>
      </div>
      <span class="caparch-tag">{{ health.label }}</span>
    </div>

    <!-- 健康圆环 + 三轴 -->
    <div class="caparch-main">
      <div class="caparch-ring" :style="{ background: ringStyle }">
        <span class="caparch-ring-num">{{ health.score }}<i>/100</i></span>
      </div>
      <div class="caparch-axes">
        <div class="caparch-axis">
          <span class="caparch-axis-label">封存活力</span>
          <div class="caparch-bar"><i :style="{ width: health.seal + '%' }"></i></div>
          <b>{{ health.seal }}</b>
        </div>
        <div class="caparch-axis">
          <span class="caparch-axis-label">回望浓度</span>
          <div class="caparch-bar"><i :style="{ width: health.recall + '%' }"></i></div>
          <b>{{ health.recall }}</b>
        </div>
        <div class="caparch-axis">
          <span class="caparch-axis-label">期待浓度</span>
          <div class="caparch-bar"><i :style="{ width: health.anticipation + '%' }"></i></div>
          <b>{{ health.anticipation }}</b>
        </div>
      </div>
    </div>

    <!-- 概览指标 -->
    <div class="caparch-metrics">
      <div class="caparch-metric"><b>{{ ov.sealedCount }}</b><span>封存中</span></div>
      <div class="caparch-metric"><b>{{ ov.openedCount }}</b><span>已开启</span></div>
      <div class="caparch-metric"><b>{{ ov.itemCount }}</b><span>封存内容</span></div>
      <div class="caparch-metric"><b>{{ ov.nextOpenDays ?? '—' }}</b><span>最近开启（日）</span></div>
      <div class="caparch-metric"><b>{{ ov.avgSealDays }}</b><span>平均封存（日）</span></div>
    </div>

    <!-- 封存内容类型分布 -->
    <div v-if="typeRows.length" class="caparch-types">
      <div v-for="t in typeRows" :key="t.type" class="caparch-type">
        <span class="caparch-type-icon">{{ t.icon }}</span>
        <span class="caparch-type-label">{{ t.label }}</span>
        <div class="caparch-type-bar"><i :style="{ width: t.percentage + '%' }"></i></div>
        <span class="caparch-type-count">{{ t.count }}条</span>
      </div>
    </div>

    <!-- 每封装载分布 -->
    <div v-if="countRows.length" class="caparch-load">
      <span class="caparch-load-title">每封装载</span>
      <div v-for="r in countRows" :key="r.count" class="caparch-load-row">
        <span class="caparch-load-bucket">{{ r.count }} 条</span>
        <div class="caparch-load-bar"><i :style="{ width: loadWidth(r.capsules) + '%' }"></i></div>
        <span class="caparch-load-count">{{ r.capsules }} 封</span>
      </div>
    </div>

    <!-- 等待分布 -->
    <div v-if="waitRows.length" class="caparch-wait">
      <span class="caparch-wait-title">待开启的远近</span>
      <div v-for="w in waitRows" :key="w.bucket" class="caparch-wait-row">
        <span class="caparch-wait-bucket">{{ w.bucket }}</span>
        <div class="caparch-wait-bar"><i :style="{ width: waitWidth(w.count) + '%' }"></i></div>
        <span class="caparch-wait-count">{{ w.count }}</span>
      </div>
    </div>

    <!-- 节律概要 -->
    <div v-if="ov.totalCount" class="caparch-summary">
      <span v-if="rhy.openRate > 0">· 开启率 {{ rhy.openRate }}%</span>
      <span v-if="rhy.currentStreak >= 2">· 连续 {{ rhy.currentStreak }} 天与封存箱碰面</span>
      <span v-if="ov.openableToday > 0">· {{ ov.openableToday }} 封今日可开启</span>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="insights.length" class="caparch-insights">
      <li v-for="(s, i) in insights" :key="i">{{ s.text }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TimeCapsule } from '../modules/capsule'
import {
  capsuleArchiveOverview,
  capsuleItemTypeRows,
  capsuleItemCountRows,
  capsuleWaitRows,
  capsuleRhythm,
  capsuleArchiveHealth,
  capsuleInsights,
} from '../modules/capsule/capsule-archive-analytics'

const props = defineProps<{ capsules: TimeCapsule[] }>()

const ov = ref(capsuleArchiveOverview([], new Date()))
const typeRows = ref(capsuleItemTypeRows([]))
const countRows = ref(capsuleItemCountRows([]))
const waitRows = ref(capsuleWaitRows([], new Date()))
const rhy = ref(capsuleRhythm([], new Date()))
const health = ref(capsuleArchiveHealth([], new Date()))
const insights = ref(capsuleInsights([], new Date()))

const maxWait = ref(1)
const maxCapsules = ref(1)

function refresh(now = new Date()) {
  ov.value = capsuleArchiveOverview(props.capsules, now)
  typeRows.value = capsuleItemTypeRows(props.capsules)
  countRows.value = capsuleItemCountRows(props.capsules)
  waitRows.value = capsuleWaitRows(props.capsules, now)
  rhy.value = capsuleRhythm(props.capsules, now)
  health.value = capsuleArchiveHealth(props.capsules, now)
  insights.value = capsuleInsights(props.capsules, now)
  maxWait.value = Math.max(1, ...waitRows.value.map(w => w.count))
  maxCapsules.value = Math.max(1, ...countRows.value.map(r => r.capsules))
}

watch(() => props.capsules, () => refresh(), { deep: true })

// 圆环：低→沉静的靛紫，高→清透的暖金
const ringStyle = computed(() => {
  const s = health.value.score
  const hue = s >= 80 ? 40 : s >= 60 ? 272 : s >= 40 ? 252 : 232
  return `conic-gradient(hsl(${hue} 46% 58%) ${s * 3.6}deg, rgba(var(--accent-rgb), 0.08) ${s * 3.6}deg)`
})

function waitWidth(count: number): number {
  return maxWait.value > 0 ? Math.round((count / maxWait.value) * 100) : 0
}

function loadWidth(capsules: number): number {
  return maxCapsules.value > 0 ? Math.round((capsules / maxCapsules.value) * 100) : 0
}

refresh()
</script>

<style scoped>
.caparch {
  margin: var(--hf-s-sm) auto 0;
  max-width: 640px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(15, 13, 20, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.caparch-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.caparch-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.caparch-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.caparch-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.caparch-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #b9b0e8; white-space: nowrap; }

.caparch-main { display: flex; align-items: center; gap: var(--hf-s-xl); margin-bottom: var(--hf-s-lg); }
.caparch-ring {
  width: 92px; height: 92px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  position: relative; flex-shrink: 0;
}
.caparch-ring::before { content: ''; position: absolute; inset: var(--hf-s-sm); border-radius: 50%; background: rgba(15, 13, 20, 0.92); }
.caparch-ring-num { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-regular); color: #e0d9f5; letter-spacing: 0.5px; }
.caparch-ring-num i { font-style: normal; font-size: var(--hf-f-micro); opacity: 0.5; }

.caparch-axes { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.caparch-axis { display: flex; align-items: center; gap: var(--hf-s-sm); }
.caparch-axis-label { width: 62px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.55); flex-shrink: 0; }
.caparch-bar { flex: 1; height: 6px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.caparch-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(272 46% 58%), hsl(40 46% 55%)); }
.caparch-axis b { width: 26px; text-align: right; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.7); }

.caparch-metrics { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.caparch-metric { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); }
.caparch-metric b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.caparch-metric span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.6); }

.caparch-types { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.caparch-type { display: flex; align-items: center; gap: var(--hf-s-sm); }
.caparch-type-icon { width: 20px; text-align: center; }
.caparch-type-label { width: 64px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.65); }
.caparch-type-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.caparch-type-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); transition: width var(--hf-motion-3xl) var(--hf-ease-spring); background: linear-gradient(90deg, hsl(272 46% 58%), hsl(252 46% 55%)); }
.caparch-type-count { width: 44px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); }

.caparch-load { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.caparch-load-title { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); margin-bottom: var(--hf-s-xxs); }
.caparch-load-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.caparch-load-bucket { width: 64px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.55); flex-shrink: 0; }
.caparch-load-bar { flex: 1; height: 5px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.caparch-load-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(272 46% 58%), hsl(40 46% 55%)); }
.caparch-load-count { width: 34px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); }

.caparch-wait { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.caparch-wait-title { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); margin-bottom: var(--hf-s-xxs); }
.caparch-wait-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.caparch-wait-bucket { width: 64px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.55); flex-shrink: 0; }
.caparch-wait-bar { flex: 1; height: 5px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.caparch-wait-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: rgba(226, 220, 240, 0.35); }
.caparch-wait-count { width: 24px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); }

.caparch-summary { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.45); margin-bottom: var(--hf-s-md); }
.caparch-summary span { border-left: 2px solid rgba(var(--accent-rgb), 0.25); padding-left: var(--hf-s-sm); }

.caparch-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.caparch-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.6); }
.caparch-insights li::before { content: '· '; color: rgba(var(--accent-rgb), 0.85); }

/* W2: light-surface metric label 0.4 -> 0.7 (deep base untouched) */
[data-bg="light"] .caparch-metric span { color: rgba(46, 38, 64, 0.7); }
</style>