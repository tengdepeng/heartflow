<template>
  <section class="ctp" aria-label="体质趋势">
    <div class="hf-panel-head ctp-head">
      <span class="hf-panel-title ctp-title">🧬 体质趋势</span>
      <span class="hf-panel-sub ctp-sub">体质稳定性 · 趋势方向 · 养生评分 · 转变记录</span>
    </div>

    <!-- 体质稳定性 -->
    <div class="ctp-block">
      <span class="ctp-block-label">体质稳定性</span>
      <template v-if="stability">
        <div class="ctp-stability-row">
          <span class="ctp-stability-badge" :class="{ stable: stability.stable }">
            {{ stability.stable ? '稳定' : '波动' }}
          </span>
          <span class="ctp-stability-text">{{ stability.analysis }}</span>
        </div>
        <div class="ctp-bar"><span class="ctp-bar-fill" :style="{ width: Math.round(stability.stability * 100) + '%' }"></span></div>
        <span class="ctp-stability-meta">
          稳定度 {{ Math.round(stability.stability * 100) }}% · 主导体质 {{ metaOf(stability.dominantType) }} · 近 10 次出现 {{ stability.uniqueTypes }} 种
        </span>
      </template>
      <EmptyState v-else icon="🌿" title="暂无体质记录" hint="完成体质分析后，自动生成趋势。" />
    </div>

    <!-- 最近趋势 -->
    <div class="ctp-block">
      <span class="ctp-block-label">最近趋势</span>
      <template v-if="recent">
        <div class="ctp-trend-row">
          <span class="ctp-trend-badge" :class="recent.direction">
            {{ recent.direction === 'improving' ? '↑ 改善' : recent.direction === 'declining' ? '↓ 波动' : '→ 平稳' }}
          </span>
          <span class="ctp-trend-change">近 5 次主分变化 {{ recent.change > 0 ? '+' : '' }}{{ recent.change }}</span>
        </div>
        <div class="ctp-trend-list">
          <div v-for="p in recent.trend" :key="p.date" class="ctp-trend-point">
            <span class="ctp-trend-date">{{ fmtDate(p.date) }}</span>
            <span class="ctp-trend-label">{{ metaOf(p.type) }}</span>
            <div class="ctp-trend-bar"><span class="ctp-trend-fill" :style="{ width: Math.round(p.primaryScore * 100) + '%' }"></span></div>
            <span class="ctp-trend-score">{{ Math.round(p.primaryScore * 100) }}</span>
          </div>
        </div>
      </template>
      <EmptyState v-else icon="🌿" title="至少需要 2 次体质记录" hint="才能生成趋势曲线。" />
    </div>

    <!-- 养生评分 -->
    <div class="ctp-block">
      <span class="ctp-block-label">养生评分</span>
      <template v-if="latestScore">
        <div class="ctp-score-head">
          <span class="ctp-score-overall">{{ latestScore.overall }}</span>
          <span class="ctp-score-trend" :class="latestScore.trend">
            {{ latestScore.trend === 'improving' ? '↑' : latestScore.trend === 'declining' ? '↓' : '→' }}
            {{ latestScore.change > 0 ? '+' : '' }}{{ latestScore.change }}
          </span>
        </div>
        <div class="ctp-score-dims">
          <div v-for="(val, key) in latestScore.dimensions" :key="key" class="ctp-score-dim">
            <span class="ctp-score-dim-label">{{ latestScore.labels[key] }}</span>
            <div class="ctp-score-dim-bar"><span class="ctp-score-dim-fill" :style="{ width: val + '%' }"></span></div>
            <span class="ctp-score-dim-val">{{ val }}</span>
          </div>
        </div>
      </template>
      <EmptyState v-else icon="🌿" title="暂无养生评分" hint="完成体质分析后自动计算养生评分。" />
    </div>

    <!-- 体质转变记录 -->
    <div class="ctp-block">
      <span class="ctp-block-label">体质转变记录 · {{ changeLog.length }}</span>
      <div v-if="changeLog.length" class="ctp-changelog">
        <div v-for="c in changeLog.slice(0, 6)" :key="c.detectedAt" class="ctp-change">
          <span class="ctp-change-badge" :class="c.direction">
            {{ c.direction === 'improved' ? '改善' : c.direction === 'worsened' ? '恶化' : '转变' }}
          </span>
          <span class="ctp-change-text">
            {{ c.hasChanged ? metaOf(c.previousType) + ' → ' : '' }}{{ metaOf(c.currentType) }}
            <span v-if="c.changeType === 'sudden'" class="ctp-change-tag">突变</span>
          </span>
          <span class="ctp-change-date">{{ fmtDate(c.detectedAt) }}</span>
        </div>
      </div>
      <EmptyState v-else icon="🌿" title="暂无体质转变记录" hint="体质发生转变时，会记录在这里。" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EmptyState from './EmptyState.vue'
import { getConstitutionTrendStore } from '../modules/body-wisdom/constitution-trend'
import { CONSTITUTION_META } from '../modules/body-wisdom/types'
import type { ConstitutionType } from '../modules/body-wisdom/types'

const store = getConstitutionTrendStore()

const stability = computed(() => store.stabilityAnalysis.value)
const recent = computed(() => store.recentTrend.value)
const latestScore = computed(() => store.latestWellnessScore.value)
const changeLog = computed(() => store.changeLog.value)

function metaOf(type: ConstitutionType | null | undefined): string {
  if (!type) return '—'
  return CONSTITUTION_META[type]?.label ?? type
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
.ctp {
  --text: #e8ece4;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border, rgba(120, 140, 120, 0.25));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.ctp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.ctp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.ctp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.ctp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.ctp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.ctp-stability-row,
.ctp-trend-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ctp-stability-badge,
.ctp-trend-badge,
.ctp-change-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
}
.ctp-stability-badge.stable,
.ctp-trend-badge.improving,
.ctp-change-badge.improved {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.ctp-stability-badge:not(.stable),
.ctp-trend-badge.declining,
.ctp-change-badge.worsened {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ctp-trend-badge.stable,
.ctp-change-badge.shifted {
  background: rgba(160, 124, 140, 0.2);
  color: var(--accent-purple);
}
.ctp-stability-text,
.ctp-trend-change {
  font-size: var(--hf-f-xs);
  color: var(--text, #e8ece4);
}
.ctp-stability-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.ctp-bar,
.ctp-trend-bar,
.ctp-score-dim-bar {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.ctp-bar-fill,
.ctp-trend-fill,
.ctp-score-dim-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--accent, #d4a574);
}
.ctp-trend-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ctp-trend-point {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.ctp-trend-date {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 44px;
}
.ctp-trend-label {
  color: var(--text, #e8ece4);
  min-width: 56px;
}
.ctp-trend-bar {
  flex: 1;
}
.ctp-trend-score {
  color: var(--accent-text, var(--accent));
  min-width: 28px;
  text-align: right;
}
.ctp-score-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.ctp-score-overall {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-bold);
  color: var(--text, #e8ece4);
}
.ctp-score-trend {
  font-size: var(--hf-f-xs);
}
.ctp-score-trend.improving {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.ctp-score-trend.declining {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ctp-score-trend.stable {
  color: var(--accent-purple);
}
.ctp-score-dims {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ctp-score-dim {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.ctp-score-dim-label {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  min-width: 56px;
}
.ctp-score-dim-bar {
  flex: 1;
}
.ctp-score-dim-val {
  color: var(--accent-text, var(--accent));
  min-width: 24px;
  text-align: right;
}
.ctp-changelog {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ctp-change {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.ctp-change-text {
  color: var(--text, #e8ece4);
  flex: 1;
}
.ctp-change-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ctp-change-date {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

/* W2 第24批：--text 令牌此前从未定义 ⇒ var(--text, #e8ece4) fallback 恒生效、浅底不翻转。
   根类补定义（深底值与 fallback 一致，值守恒），浅底翻深墨。 */
[data-bg="light"] .ctp {
  --text: #2b2723;
}
</style>
