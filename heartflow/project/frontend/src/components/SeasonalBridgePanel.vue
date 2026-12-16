<template>
  <section class="sbp" data-test="seasonal-bridge-panel" aria-label="岁时桥·此刻">
    <header class="hf-panel-head sbp-head">
      <span class="hf-panel-title sbp-title">🍃 岁时桥 · 此刻</span>
      <span class="hf-panel-status sbp-badge" data-test="sbp-season-badge">
        {{ overview.currentSeasonIcon }} {{ overview.currentSeasonLabel }}季
      </span>
    </header>

    <!-- 季节概览 -->
    <div class="sbp-card" data-test="sbp-overview">
      <div class="sbp-season-line">
        <span class="sbp-season-name">{{ overview.currentSeasonIcon }} {{ overview.currentSeasonLabel }}季已过半程</span>
        <span class="sbp-season-progress" data-test="sbp-season-progress">{{ overview.seasonProgress }}%</span>
      </div>
      <div class="sbp-track" aria-hidden="true">
        <div class="sbp-track-fill" :style="{ width: `${overview.seasonProgress}%` }" />
      </div>
      <div v-if="overview.nextSolarTerm" class="sbp-term" data-test="sbp-next-term">
        <span class="sbp-term-name">☀️ 下个节气 · {{ overview.nextSolarTerm.name }}</span>
        <span class="sbp-term-desc">{{ overview.nextSolarTerm.desc }}</span>
      </div>
      <div v-if="overview.upcomingFestivals.length" class="sbp-festivals" data-test="sbp-festivals">
        <span
          v-for="f in overview.upcomingFestivals"
          :key="f.name"
          class="sbp-festival-chip"
          :title="`${f.name} · ${f.date}`"
        >
          🎋 {{ f.name }}
        </span>
      </div>
    </div>

    <!-- 仪式统计 -->
    <div v-if="ritualStats.total > 0" class="sbp-card" data-test="sbp-rituals">
      <span class="sbp-card-t">⏳ 仪式节律</span>
      <div class="sbp-stat-row">
        <div class="sbp-stat"><b data-test="sbp-ritual-total">{{ ritualStats.total }}</b><span>仪式总数</span></div>
        <div class="sbp-stat"><b>{{ ritualStats.completed }}</b><span>已启动</span></div>
        <div class="sbp-stat"><b>{{ ritualStats.streak }}</b><span>连续天数</span></div>
      </div>
      <div v-if="ritualStats.bySeason.length" class="sbp-season-dist">
        <div v-for="s in ritualStats.bySeason" :key="s.season" class="sbp-dist-row">
          <span class="sbp-dist-label">{{ s.label }}季</span>
          <div class="sbp-dist-track">
            <div
              class="sbp-dist-fill"
              :style="{ width: distWidth(s.count) }"
              :data-test="`sbp-dist-${s.season}`"
            />
          </div>
          <span class="sbp-dist-count">{{ s.count }}</span>
        </div>
      </div>
    </div>

    <!-- 光茧进度 -->
    <div v-if="cocoon.stats.total > 0" class="sbp-card" data-test="sbp-cocoons">
      <span class="sbp-card-t">🦋 光茧蜕变</span>
      <div class="sbp-stat-row">
        <div class="sbp-stat"><b>{{ cocoon.stats.total }}</b><span>光茧总数</span></div>
        <div class="sbp-stat"><b>{{ cocoon.stats.active }}</b><span>蜕变中</span></div>
        <div class="sbp-stat"><b>{{ cocoon.stats.completed }}</b><span>已飞翔</span></div>
      </div>
      <div class="sbp-stage-row">
        <span
          v-for="st in cocoon.stageDistribution"
          :key="st.stage"
          class="sbp-stage-chip"
        >
          {{ st.label }} {{ st.count }}
        </span>
      </div>
    </div>

    <!-- 季节情绪 -->
    <div v-if="mood" class="sbp-card" data-test="sbp-mood">
      <span class="sbp-card-t">🌊 季节情绪</span>
      <p class="sbp-mood-line">
        主导情绪 <b>{{ mood.dominantMood }}</b>
        <template v-if="mood.keywords.length">
          · 关键词
          <span v-for="k in mood.keywords.slice(0, 4)" :key="k" class="sbp-keyword">{{ k }}</span>
        </template>
      </p>
      <p v-if="mood.changeFromPrevious" class="sbp-mood-change">{{ mood.changeFromPrevious }}</p>
    </div>

    <!-- 季节转换仪式 -->
    <div v-if="transition" class="sbp-card sbp-card--transition" data-test="sbp-transition">
      <span class="sbp-card-t">🌗 季节转换仪式</span>
      <p class="sbp-transition-line">
        从 {{ seasonLabel(transition.from) }} 走向 {{ seasonLabel(transition.to) }} · {{ transitionDate(transition.timestamp) }}
      </p>
      <ul class="sbp-transition-list">
        <li v-for="(a, i) in transition.ritualActions" :key="i">{{ a }}</li>
      </ul>
      <div class="sbp-transition-two">
        <div>
          <span class="sbp-t2-label">告别</span>
          <p v-for="(t, i) in transition.farewell.things.slice(0, 2)" :key="`f${i}`">{{ t }}</p>
        </div>
        <div>
          <span class="sbp-t2-label">迎接</span>
          <p v-for="(t, i) in transition.welcome.intentions.slice(0, 2)" :key="`w${i}`">{{ t }}</p>
        </div>
      </div>
    </div>

    <!-- 季节推荐 -->
    <div v-if="recommendations.length" class="sbp-card" data-test="sbp-recommendations">
      <span class="sbp-card-t">💡 时节建议</span>
      <div v-for="r in recommendations" :key="r.id" class="sbp-rec-row" :data-test="`sbp-rec-${r.id}`">
        <span class="sbp-rec-pri" :class="`sbp-rec-pri--${r.priority}`">{{ priLabel(r.priority) }}</span>
        <div class="sbp-rec-body">
          <span class="sbp-rec-title">{{ r.title }}</span>
          <span class="sbp-rec-desc">{{ r.description }}</span>
        </div>
      </div>
    </div>

    <!-- 年度回顾 -->
    <div v-if="review" class="sbp-card" data-test="sbp-review">
      <span class="sbp-card-t">📜 年度回顾 · {{ review.year }}</span>
      <p class="sbp-review-theme">{{ review.yearTheme }}</p>
      <p v-if="review.growth.length" class="sbp-review-line">
        成长 · <span v-for="(g, i) in review.growth.slice(0, 3)" :key="i">{{ g }}{{ i < 2 ? ' / ' : '' }}</span>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSeasonalBridge } from '../modules/seasonal/seasonal-bridge'
import type { SeasonalRecommendation } from '../modules/seasonal/seasonal-bridge'

const bridge = useSeasonalBridge()

const overview = computed(() => bridge.seasonalOverview.value)
const ritualStats = computed(() => bridge.ritualStats.value)
const cocoon = computed(() => bridge.cocoonProgress.value)
const mood = computed(() => bridge.moodAnalysis.value)
const transition = computed(() => bridge.seasonTransition.value)
/** 引擎的 Season 是英文 key（autumn/winter），界面统一显示中文 */
function seasonLabel(s: string): string {
  const labels: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' }
  return labels[s] ?? s
}
/** 引擎给的是 ISO UTC 字符串，直接渲染会暴露 `2026-11-27T08:36:22.214Z`；此处转本地可读日期 */
function transitionDate(ts: string): string {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
const recommendations = computed(() => bridge.recommendations.value)
const review = computed(() => bridge.yearReview.value)

function distWidth(count: number): string {
  const total = ritualStats.value.total
  return total ? `${Math.round((count / total) * 100)}%` : '0%'
}

function priLabel(p: SeasonalRecommendation['priority']): string {
  const m: Record<SeasonalRecommendation['priority'], string> = {
    high: '优先',
    medium: '建议',
    low: '留意',
  }
  return m[p]
}
</script>

<style scoped>
.sbp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  background: linear-gradient(160deg, rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06), rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02));
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
}
.sbp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.sbp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-bold);
  letter-spacing: 0.04em;
  color: var(--text-strong, #e8e6e1);
}
.sbp-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  color: var(--text-soft, #c9c5bc);
}
.sbp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
}
.sbp-card--transition {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
}
.sbp-card-t {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  letter-spacing: 0.06em;
  opacity: 0.75;
}
.sbp-season-line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: var(--hf-f-sm);
}
.sbp-season-progress {
  font-weight: var(--hf-fw-bold);
  font-size: var(--hf-f-base);
}
.sbp-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  overflow: hidden;
}
.sbp-track-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--warning));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.sbp-term {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
}
.sbp-term-name {
  font-weight: var(--hf-fw-semibold);
}
.sbp-term-desc {
  opacity: 0.65;
}
.sbp-festivals {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.sbp-festival-chip,
.sbp-stage-chip,
.sbp-keyword {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
}
.sbp-stat-row {
  display: flex;
  gap: var(--hf-s-lg);
}
.sbp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.sbp-stat b {
  font-size: var(--hf-f-md);
}
.sbp-stat span {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}
.sbp-season-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sbp-dist-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.sbp-dist-label {
  width: 34px;
  opacity: 0.8;
}
.sbp-dist-track {
  flex: 1;
  height: 5px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  overflow: hidden;
}
.sbp-dist-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.sbp-dist-count {
  width: 18px;
  text-align: right;
  opacity: 0.8;
}
.sbp-stage-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.sbp-mood-line {
  font-size: var(--hf-f-sm);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.sbp-mood-change {
  font-size: var(--hf-f-xs);
  opacity: 0.7;
}
.sbp-transition-line {
  font-size: var(--hf-f-sm);
}
.sbp-transition-list {
  margin: 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  opacity: 0.85;
}
.sbp-transition-two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.sbp-t2-label {
  font-weight: var(--hf-fw-bold);
  opacity: 0.7;
}
.sbp-rec-row {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
}
.sbp-rec-pri {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  margin-top: var(--hf-s-xxs);  color: var(--w2-sbp-rec-pri-fg, rgb(196, 106, 90));
}
.sbp-rec-pri--high {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25);
  color: var(--w2-sbp-rec-pri-fg, #e88a76);
}
.sbp-rec-pri--medium {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
  color: var(--w2-sbp-rec-pri-fg, var(--warning));
}
.sbp-rec-pri--low {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: var(--w2-sbp-rec-pri-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
}
.sbp-rec-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
}
.sbp-rec-title {
  font-weight: var(--hf-fw-semibold);
}
.sbp-rec-desc {
  opacity: 0.7;
}
.sbp-review-theme {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
}
.sbp-review-line {
  font-size: var(--hf-f-xs);
  opacity: 0.8;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .sbp-rec-pri { --w2-sbp-rec-pri-fg: rgb(101,55,46); }
</style>
