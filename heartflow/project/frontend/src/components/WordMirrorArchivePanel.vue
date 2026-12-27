<template>
  <section class="wmap-archive hf-paper" aria-label="字镜档案">
    <!-- 空态（无词汇且无分析历史） -->
    <template v-if="!hasData">
      <div class="wmap-head">
        <span class="wmap-title">✨ 字镜档案</span>
        <span class="wmap-badge wmap-badge-neutral">字镜未启</span>
      </div>
      <p class="wmap-empty">
        字镜还是空的。记下第一个词，或映照第一段文字——字里行间会在这面墙上显影成习得的余温。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="wmap-head">
        <span class="wmap-title">✨ 字镜档案</span>
        <span class="wmap-badge wmap-badge-gold">{{ health?.label }}</span>
      </div>

      <!-- 字镜概览 -->
      <div class="wmap-block" v-if="overview">
        <h3 class="wmap-block-title">字镜概览</h3>
        <div class="wmap-g8">
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.total }}</span><span class="wmap-cell-label">总词汇</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.mastered }}</span><span class="wmap-cell-label">精通</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.favorites }}</span><span class="wmap-cell-label">收藏</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.staleCount }}</span><span class="wmap-cell-label">生疏</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.avgProficiency }}</span><span class="wmap-cell-label">平均熟练</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.reviewedOnce }}</span><span class="wmap-cell-label">已复习</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.reviewed7 }}</span><span class="wmap-cell-label">近7天复习</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ overview.totalAnalyses }}</span><span class="wmap-cell-label">文字分析</span></div>
        </div>
      </div>

      <!-- 熟练度分布 -->
      <div class="wmap-block" v-if="profRows.length">
        <h3 class="wmap-block-title">熟练度分布</h3>
        <div class="wmap-rows">
          <div v-for="r in profRows" :key="r.key" class="wmap-row">
            <span class="wmap-dot" :style="{ background: r.color }"></span>
            <span class="wmap-row-label">{{ r.label }}</span>
            <div class="wmap-row-track"><div class="wmap-row-fill" :style="{ width: pct(r.pct / 100), background: r.color }"></div></div>
            <span class="wmap-row-num">{{ r.count }} · {{ r.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- 词条状态分布 -->
      <div class="wmap-block" v-if="statusRows.length">
        <h3 class="wmap-block-title">词条状态</h3>
        <div class="wmap-rows">
          <div v-for="r in statusRows" :key="r.key" class="wmap-row">
            <span class="wmap-dot" :style="{ background: r.color }"></span>
            <span class="wmap-row-label">{{ r.label }}</span>
            <div class="wmap-row-track"><div class="wmap-row-fill" :style="{ width: pct(r.pct / 100), background: r.color }"></div></div>
            <span class="wmap-row-num">{{ r.count }} · {{ r.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- 复习节律 -->
      <div class="wmap-block" v-if="rhythm">
        <h3 class="wmap-block-title">复习节律</h3>
        <div class="wmap-g5">
          <div class="wmap-cell"><span class="wmap-cell-num">{{ rhythm.reviewed7 }}</span><span class="wmap-cell-label">近7天</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ rhythm.reviewed30 }}</span><span class="wmap-cell-label">近30天</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ rhythm.reviewCoverage }}%</span><span class="wmap-cell-label">复习覆盖</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ rhythm.staleDays !== null ? rhythm.staleDays + '天' : '—' }}</span><span class="wmap-cell-label">最久未复习</span></div>
          <div class="wmap-cell"><span class="wmap-cell-num">{{ rhythm.staleCount }}</span><span class="wmap-cell-label">生疏词</span></div>
        </div>
      </div>

      <!-- 近期打磨词 -->
      <div class="wmap-block" v-if="recent.length">
        <h3 class="wmap-block-title">近期打磨词</h3>
        <div class="wmap-tags">
          <span v-for="w in recent" :key="w.word" class="wmap-tag">{{ w.word }}</span>
        </div>
      </div>

      <!-- 字镜健康 -->
      <div class="wmap-block" v-if="health">
        <h3 class="wmap-block-title">字镜健康</h3>
        <div class="wmap-health">
          <div class="wmap-health-score">
            <span class="wmap-health-num">{{ health.score }}</span>
            <span class="wmap-health-label">{{ health.label }}</span>
          </div>
          <div class="wmap-health-bars">
            <div class="wmap-hbar">
              <span class="wmap-hbar-label">广度</span>
              <div class="wmap-hbar-track"><div class="wmap-hbar-fill" :style="{ width: pct(health.breadth / 100) }"></div></div>
              <span class="wmap-hbar-num">{{ health.breadth }}</span>
            </div>
            <div class="wmap-hbar">
              <span class="wmap-hbar-label">厚度</span>
              <div class="wmap-hbar-track"><div class="wmap-hbar-fill wmap-hbar-fill--depth" :style="{ width: pct(health.depth / 100) }"></div></div>
              <span class="wmap-hbar-num">{{ health.depth }}</span>
            </div>
            <div class="wmap-hbar">
              <span class="wmap-hbar-label">延续</span>
              <div class="wmap-hbar-track"><div class="wmap-hbar-fill wmap-hbar-fill--continuity" :style="{ width: pct(health.continuity / 100) }"></div></div>
              <span class="wmap-hbar-num">{{ health.continuity }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 温和回看建议 -->
      <ul v-if="insights.length" class="wmap-insights">
        <li v-for="ins in insights" :key="ins" class="wmap-insight">
          <span class="wmap-insight-mark">✦</span>
          <span class="wmap-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useWordMirror } from '../modules/word-mirror/word-mirror-store'
import {
  wordMirrorOverview,
  wordProficiencyRows,
  wordStatusRows,
  wordMirrorRhythm,
  wordRecentlyPracticed,
  wordMirrorHealth,
  wordMirrorInsights,
} from '../modules/word-mirror/word-mirror-analytics'

const { words, history } = useWordMirror()

const hasData = computed(() => words.value.length > 0 || history.value.length > 0)
const now = computed(() => new Date())

const overview = computed(() => (hasData.value ? wordMirrorOverview(words.value, history.value, now.value) : null))
const profRows = computed(() => (hasData.value ? wordProficiencyRows(words.value) : []))
const statusRows = computed(() => (hasData.value ? wordStatusRows(words.value, now.value) : []))
const rhythm = computed(() => (hasData.value ? wordMirrorRhythm(words.value, now.value) : null))
const recent = computed(() => (hasData.value ? wordRecentlyPracticed(words.value, 5) : []))
const health = computed(() => (hasData.value ? wordMirrorHealth(words.value, history.value, now.value) : null))
const insights = computed(() => (hasData.value ? wordMirrorInsights(words.value, history.value, now.value) : []))

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, Math.round(v * 100)))}%`
}
</script>

<style scoped>
.wmap-archive {
  display: block;
  width: 100%;
  max-width: 640px;
  box-sizing: border-box;
  padding: 18px 20px;
  border-radius: 20px;
  border: 1px solid rgba(47, 42, 36, 0.1);
  background: rgba(250, 247, 240, 0.97);
  box-shadow: 0 10px 30px rgba(47, 42, 36, 0.16), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  color: #2f2a24;
}
.wmap-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.wmap-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.wmap-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.wmap-badge-gold {
  color: var(--accent-warm, #f0c040);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.wmap-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.wmap-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wmap-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, #3a332a);
}
.wmap-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.06em;
}
.wmap-g8 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.wmap-g5 {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-sm);
}
.wmap-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
}
.wmap-cell-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.wmap-cell-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}
.wmap-rows {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.wmap-row {
  display: grid;
  grid-template-columns: 12px 64px 1fr 72px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.wmap-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.wmap-row-label {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
}
.wmap-row-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.wmap-row-fill {
  width: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.wmap-row-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
.wmap-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.wmap-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.wmap-health {
  display: flex;
  gap: var(--hf-s-xl);
  align-items: center;
}
.wmap-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  min-width: 88px;
}
.wmap-health-num {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-warm, #f0c040);
  line-height: 1;
}
.wmap-health-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wmap-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.wmap-hbar {
  display: grid;
  grid-template-columns: 40px 1fr 40px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.wmap-hbar-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wmap-hbar-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.wmap-hbar-fill {
  width: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--warning);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.wmap-hbar-fill--depth {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.wmap-hbar-fill--continuity {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.wmap-hbar-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
.wmap-insights {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.wmap-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.wmap-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>
