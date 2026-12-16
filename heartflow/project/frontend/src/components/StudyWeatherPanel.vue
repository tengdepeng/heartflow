<template>
  <section class="swp-archive" aria-label="书房气象档案">
    <!-- 空态（无笔记） -->
    <template v-if="!hasData">
      <div class="hf-panel-head swp-head">
        <span class="hf-panel-title swp-title">✨ 书房气象档案</span>
        <span class="hf-panel-status swp-badge swp-badge-neutral">书房未启</span>
      </div>
      <p class="swp-empty">
        书房还空着。落下一行字，腾出脑中一格——笔迹会在这面墙上显影成书房的气象。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head swp-head">
        <span class="hf-panel-title swp-title">✨ 书房气象档案</span>
        <span class="hf-panel-status swp-badge swp-badge-gold">{{ health?.label }}</span>
      </div>

      <!-- 藏书概览 -->
      <div class="swp-block" v-if="overview">
        <h3 class="swp-block-title">藏书概览</h3>
        <div class="swp-g8">
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.total }}</span><span class="swp-cell-label">总笔记</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.active }}</span><span class="swp-cell-label">活跃</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.archived }}</span><span class="swp-cell-label">归档</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.atomicCount }}</span><span class="swp-cell-label">速记</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.totalTags }}</span><span class="swp-cell-label">标签</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.notesThisWeek }}</span><span class="swp-cell-label">近7天</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.avgPerDay }}</span><span class="swp-cell-label">日均</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ overview.totalWords }}</span><span class="swp-cell-label">总字数</span></div>
        </div>
      </div>

      <!-- 落字节奏 -->
      <div class="swp-block" v-if="rhythm">
        <h3 class="swp-block-title">落字节奏</h3>
        <div class="swp-g4">
          <div class="swp-cell"><span class="swp-cell-num">{{ rhythm.consecutiveDays }}</span><span class="swp-cell-label">连续落字</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ rhythm.activeDays7 }}</span><span class="swp-cell-label">近7天活跃</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ rhythm.longestStreak }}</span><span class="swp-cell-label">最长连续</span></div>
          <div class="swp-cell"><span class="swp-cell-num">{{ rhythm.peakHour !== null ? rhythm.peakHour + '时' : '—' }}</span><span class="swp-cell-label">落字时段</span></div>
        </div>
        <div class="swp-tags" v-if="rhythm.topTags.length">
          <span v-for="t in rhythm.topTags" :key="t.tag" class="swp-tag">{{ t.tag }} · {{ t.count }}</span>
        </div>
      </div>

      <!-- 温故建议 -->
      <div class="swp-block" v-if="suggestion">
        <h3 class="swp-block-title">温故建议</h3>
        <div class="swp-suggest">
          <span class="swp-suggest-title">{{ suggestion.note.title || '未命名' }}</span>
          <span class="swp-suggest-reason">{{ suggestion.reason }}（{{ suggestion.days }} 天）</span>
        </div>
      </div>

      <!-- 书房健康 -->
      <div class="swp-block" v-if="health">
        <h3 class="swp-block-title">书房健康</h3>
        <div class="swp-health">
          <div class="swp-health-score">
            <span class="swp-health-num">{{ health.score }}</span>
            <span class="swp-health-label">{{ health.label }}</span>
          </div>
          <div class="swp-health-bars">
            <div class="swp-hbar">
              <span class="swp-hbar-label">节奏</span>
              <div class="swp-hbar-track"><div class="swp-hbar-fill" :style="{ width: pct(health.cadence / 40) }"></div></div>
              <span class="swp-hbar-num">{{ health.cadence }}/40</span>
            </div>
            <div class="swp-hbar">
              <span class="swp-hbar-label">广度</span>
              <div class="swp-hbar-track"><div class="swp-hbar-fill swp-hbar-fill--breadth" :style="{ width: pct(health.breadth / 30) }"></div></div>
              <span class="swp-hbar-num">{{ health.breadth }}/30</span>
            </div>
            <div class="swp-hbar">
              <span class="swp-hbar-label">深耕</span>
              <div class="swp-hbar-track"><div class="swp-hbar-fill swp-hbar-fill--depth" :style="{ width: pct(health.depth / 30) }"></div></div>
              <span class="swp-hbar-num">{{ health.depth }}/30</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="swp-insights">
        <li v-for="ins in insights" :key="ins" class="swp-insight">
          <span class="swp-insight-mark">✦</span>
          <span class="swp-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStudy } from '../modules/study'
import {
  studioOverview,
  writingRhythm,
  revisitSuggestion,
  studioHealth,
  studioInsights,
} from '../modules/study/study-analytics'

const { notes } = useStudy()

const hasData = computed(() => notes.value.length > 0)
const now = computed(() => new Date())

const overview = computed(() => (hasData.value ? studioOverview(notes.value, now.value) : null))
const rhythm = computed(() => (hasData.value ? writingRhythm(notes.value, now.value) : null))
const suggestion = computed(() => (hasData.value ? revisitSuggestion(notes.value, now.value) : null))
const health = computed(() => (hasData.value ? studioHealth(notes.value, now.value) : null))
const insights = computed(() => (hasData.value ? studioInsights(notes.value, now.value) : []))

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, Math.round(v * 100)))}%`
}
</script>

<style scoped>
.swp-archive {
  display: block;
  width: 100%;
  max-width: 640px;
}
.swp-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.swp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.swp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.swp-badge-gold {
  color: var(--accent-warm, #f0c040);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.swp-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.swp-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.swp-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, #3a332a);
}
.swp-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.06em;
}
.swp-g8 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.swp-g4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.swp-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
}
.swp-cell-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.swp-cell-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}
.swp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.swp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.swp-suggest {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.swp-suggest-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.swp-suggest-reason {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.swp-health {
  display: flex;
  gap: var(--hf-s-xl);
  align-items: center;
}
.swp-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  min-width: 88px;
}
.swp-health-num {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-warm, #f0c040);
  line-height: 1;
}
.swp-health-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.swp-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.swp-hbar {
  display: grid;
  grid-template-columns: 40px 1fr 44px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.swp-hbar-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.swp-hbar-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.swp-hbar-fill {
  width: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--warning);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.swp-hbar-fill--breadth {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.swp-hbar-fill--depth {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.swp-hbar-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
.swp-insights {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.swp-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.swp-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>
