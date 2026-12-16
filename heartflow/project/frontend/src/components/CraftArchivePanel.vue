<template>
  <section class="cap-archive" aria-label="匠庐档案">
    <!-- 空态（无作品） -->
    <template v-if="!hasData">
      <div class="hf-panel-head cap-head">
        <span class="hf-panel-title cap-title">✨ 匠庐档案</span>
        <span class="hf-panel-status cap-badge cap-badge-neutral">匠庐未启</span>
      </div>
      <EmptyState
        icon="✨"
        title="炉火尚温"
        hint="还没有任何作品陈列于此。落一件「样作」、打磨到「细琢」，匠心的成色便会在这面墙上显影。"
        cta-label=""
      />
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head cap-head">
        <span class="hf-panel-title cap-title">✨ 匠庐档案</span>
        <span class="hf-panel-status cap-badge cap-badge-gold">{{ health?.label }}</span>
      </div>

      <!-- 匠庐概览 -->
      <div class="cap-block" v-if="overview">
        <h3 class="cap-block-title">匠心概览</h3>
        <div class="cap-g8">
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.total }}</span><span class="cap-cell-label">总作品</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.avgEvolution }}<small>/100</small></span><span class="cap-cell-label">平均进化</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.completed }}</span><span class="cap-cell-label">已完成</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.wip }}</span><span class="cap-cell-label">打磨中</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.archived }}</span><span class="cap-cell-label">归档</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ overview.totalPolishEvents }}</span><span class="cap-cell-label">打磨事件</span></div>
        </div>
        <p v-if="overview.peak || overview.latest" class="cap-hint">
          <template v-if="overview.peak">进化之最是「{{ overview.peak.name }}」（{{ overview.peak.evolution }}<template v-if="overview.peak.icon"> {{ overview.peak.icon }}</template>）。</template>
          <template v-if="overview.latest">最近落笔是「{{ overview.latest.name }}」。</template>
        </p>
      </div>

      <!-- 状态分布 -->
      <div class="cap-block" v-if="statusRows.length">
        <h3 class="cap-block-title">状态分布</h3>
        <div class="cap-rows">
          <div v-for="r in statusRows" :key="r.key" class="cap-row">
            <span class="cap-row-dot" :style="{ background: r.color }"></span>
            <span class="cap-row-label">{{ r.label }}</span>
            <div class="cap-row-bar"><div class="cap-row-fill" :style="{ width: pct(r.pct), background: r.color }"></div></div>
            <span class="cap-row-num">{{ r.count }} 件 · {{ r.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- 类型分布 -->
      <div class="cap-block" v-if="typeRows.length">
        <h3 class="cap-block-title">手艺类型</h3>
        <div class="cap-rows">
          <div v-for="r in typeRows" :key="r.key" class="cap-row">
            <span class="cap-row-icon">{{ r.icon }}</span>
            <span class="cap-row-label">{{ r.label }}</span>
            <div class="cap-row-bar"><div class="cap-row-fill" :style="{ width: pct(r.pct), background: r.color }"></div></div>
            <span class="cap-row-num">{{ r.count }} 件 · {{ r.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- 进化分档 -->
      <div class="cap-block" v-if="evoRows.length">
        <h3 class="cap-block-title">进化分档</h3>
        <div class="cap-rows">
          <div v-for="r in evoRows" :key="r.key" class="cap-row">
            <span class="cap-row-dot" :style="{ background: r.color }"></span>
            <span class="cap-row-label">{{ r.label }}</span>
            <div class="cap-row-bar"><div class="cap-row-fill" :style="{ width: pct(r.pct), background: r.color }"></div></div>
            <span class="cap-row-num">{{ r.count }} 件 · {{ r.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- 创作节律 -->
      <div class="cap-block" v-if="rhythm">
        <h3 class="cap-block-title">创作节律</h3>
        <div class="cap-g5">
          <div class="cap-cell"><span class="cap-cell-num">{{ rhythm.recent30 }}</span><span class="cap-cell-label">近30天新作</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ rhythm.recent90 }}</span><span class="cap-cell-label">近90天新作</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ rhythm.active7 }}</span><span class="cap-cell-label">近7天活跃</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ rhythm.worksPolished }}</span><span class="cap-cell-label">受打磨作品</span></div>
          <div class="cap-cell"><span class="cap-cell-num">{{ rhythm.daysSinceLastCreated ?? '—' }}<small v-if="rhythm.daysSinceLastCreated !== null">天</small></span><span class="cap-cell-label">距上次创作</span></div>
        </div>
      </div>

      <!-- 匠庐健康 -->
      <div class="cap-block" v-if="health">
        <h3 class="cap-block-title">匠庐健康</h3>
        <div class="cap-health">
          <div class="cap-health-score">
            <span class="cap-health-num">{{ health.score }}</span>
            <span class="cap-health-label">{{ health.label }}</span>
          </div>
          <div class="cap-health-bars">
            <div class="cap-hbar">
              <span class="cap-hbar-label">精进</span>
              <div class="cap-hbar-track"><div class="cap-hbar-fill"></div></div>
              <span class="cap-hbar-num">{{ health.refine }}/45</span>
            </div>
            <div class="cap-hbar">
              <span class="cap-hbar-label">完成</span>
              <div class="cap-hbar-track"><div class="cap-hbar-fill cap-hbar-fill--comp"></div></div>
              <span class="cap-hbar-num">{{ health.complete }}/30</span>
            </div>
            <div class="cap-hbar">
              <span class="cap-hbar-label">持续</span>
              <div class="cap-hbar-track"><div class="cap-hbar-fill cap-hbar-fill--sustain"></div></div>
              <span class="cap-hbar-num">{{ health.sustain }}/25</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 高频标签 -->
      <div class="cap-block" v-if="tags.length">
        <h3 class="cap-block-title">高频标签</h3>
        <div class="cap-tags">
          <span v-for="t in tags" :key="t.tag" class="cap-tag">{{ t.tag }} · {{ t.count }}</span>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="cap-insights">
        <li v-for="ins in insights" :key="ins" class="cap-insight">
          <span class="cap-insight-mark">✦</span>
          <span class="cap-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useCraftStore } from '../modules/craft'
import EmptyState from './EmptyState.vue'
import {
  craftOverview,
  craftStatusRows,
  craftTypeRows,
  craftEvolutionRows,
  craftRhythm,
  craftHealth,
  craftInsights,
  craftTopTags,
} from '../modules/craft/craft-analytics'

const store = useCraftStore()

const works = computed(() => store.works)
const now = computed(() => new Date())

const hasData = computed(() => works.value.length > 0)

const overview = computed(() => (hasData.value ? craftOverview(works.value) : null))
const statusRows = computed(() => (hasData.value ? craftStatusRows(works.value) : []))
const typeRows = computed(() => (hasData.value ? craftTypeRows(works.value) : []))
const evoRows = computed(() => (hasData.value ? craftEvolutionRows(works.value) : []))
const rhythm = computed(() => (hasData.value ? craftRhythm(works.value, now.value) : null))
const health = computed(() => (hasData.value ? craftHealth(works.value, now.value) : null))
const insights = computed(() => (hasData.value ? craftInsights(works.value, now.value) : []))
const tags = computed(() => (hasData.value ? craftTopTags(works.value) : []))

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, Math.round(v)))}%`
}
</script>

<style scoped>
.cap-archive {
  display: block;
  width: 100%;
  max-width: 640px;
}
.cap-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.cap-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.cap-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.cap-badge-gold {
  color: var(--accent-warm, #f0c040);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.cap-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.cap-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, #3a332a);
}
.cap-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.06em;
}
.cap-g8 {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--hf-s-sm);
}
.cap-g5 {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-sm);
}
.cap-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
}
.cap-cell-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.cap-cell-num small {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cap-cell-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}
.cap-hint {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cap-rows {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cap-row {
  display: grid;
  grid-template-columns: 18px 64px 1fr 74px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cap-row-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.cap-row-icon {
  font-size: var(--hf-icon-micro);
  text-align: center;
}
.cap-row-label {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  white-space: nowrap;
}
.cap-row-bar {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.cap-row-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.cap-row-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
  white-space: nowrap;
}
.cap-health {
  display: flex;
  gap: var(--hf-s-xl);
  align-items: center;
}
.cap-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  min-width: 88px;
}
.cap-health-num {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-warm, #f0c040);
  line-height: 1;
}
.cap-health-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cap-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cap-hbar {
  display: grid;
  grid-template-columns: 40px 1fr 44px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cap-hbar-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cap-hbar-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.cap-hbar-fill {
  width: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--warning);
}
.cap-hbar-fill--comp {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.cap-hbar-fill--sustain {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.cap-hbar-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
.cap-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.cap-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.cap-insights {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.cap-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.cap-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>