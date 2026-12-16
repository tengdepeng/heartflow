<script setup lang="ts">
import { computed } from 'vue'
import {
  seasonalOverview,
  seasonRows,
  seasonHealth,
  seasonalInsights,
} from '../modules/seasonal'
import type { SeasonalRitual } from '../modules/seasonal'

const props = defineProps<{ rituals: SeasonalRitual[] }>()

const ov = computed(() => seasonalOverview(props.rituals))
const rows = computed(() => seasonRows(props.rituals))
const health = computed(() => seasonHealth(props.rituals))
const insights = computed(() => seasonalInsights(props.rituals))

const empty = computed(() => props.rituals.length === 0)

const sortedRows = computed(() => [...rows.value].sort((a, b) => b.doneRate - a.doneRate))

function formatDate(iso: string | null): string {
  if (!iso) return '从未'
  const d = new Date(iso)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}
</script>

<template>
  <section class="sap-panel" data-enter aria-label="岁时档案">
    <header class="hf-panel-head sap-head">
      <span class="hf-panel-title sap-title">🍂 岁时档案</span>
      <span class="hf-panel-sub sap-sub">档案概览 · 季节分布 · 岁时健康 · 温和洞察</span>
    </header>

    <div v-if="empty" class="sap-empty">
      <span class="sap-empty-icon">🌱</span>
      <p v-if="insights.length">{{ insights[0] }}</p>
      <p v-else>岁时阁还没有仪式。从顺应当下的季节，记下一个想反复做的小仪式开始。</p>
    </div>

    <template v-else>
      <!-- 档案概览 -->
      <div class="sap-card">
        <span class="sap-card-t">档案概览</span>
        <div class="sap-ov-grid">
          <div class="sap-ov-cell"><span>总仪式</span><b>{{ ov.total }}</b></div>
          <div class="sap-ov-cell"><span>已拾起</span><b>{{ ov.awakened }}</b></div>
          <div class="sap-ov-cell"><span>今年完成</span><b>{{ ov.doneThisYear }}</b></div>
          <div class="sap-ov-cell"><span>平均熟练</span><b>{{ ov.avgCount }}</b></div>
          <div class="sap-ov-cell"><span>连续天</span><b>{{ ov.streak }}</b></div>
          <div class="sap-ov-cell"><span>覆盖季节</span><b>{{ ov.coveredSeasons }}/4</b></div>
        </div>
        <p class="sap-ov-last">最近一次踏时：{{ formatDate(ov.lastActive) }}</p>
      </div>

      <!-- 季节分布 -->
      <div class="sap-card">
        <span class="sap-card-t">季节分布 · 完成进度</span>
        <div class="sap-season-list">
          <div v-for="row in sortedRows" :key="row.season" class="sap-season-row">
            <span class="sap-season-label">{{ row.icon }} {{ row.label }}</span>
            <div class="sap-season-track">
              <div class="sap-season-fill" :class="row.season" :style="{ width: row.doneRate + '%' }"></div>
            </div>
            <span class="sap-season-meta">
              {{ row.completedCount }}/{{ row.ritualCount }} · {{ row.doneRate }}%
            </span>
          </div>
        </div>
      </div>

      <!-- 岁时健康 -->
      <div class="sap-card">
        <span class="sap-card-t">岁时健康</span>
        <div class="sap-health-main">
          <strong class="sap-health-score">{{ health.score }}</strong>
          <span class="sap-health-label" :class="{ good: health.score >= 70 }">{{ health.label }}</span>
        </div>
        <div class="sap-health-bars">
          <div class="sap-hbar"><span>广度</span><div class="sap-hbar-track"><div class="sap-hbar-fill" :style="{ width: health.breadth + '%' }"></div></div><b>{{ health.breadth }}</b></div>
          <div class="sap-hbar"><span>深度</span><div class="sap-hbar-track"><div class="sap-hbar-fill" :style="{ width: health.depth + '%' }"></div></div><b>{{ health.depth }}</b></div>
          <div class="sap-hbar"><span>节律</span><div class="sap-hbar-track"><div class="sap-hbar-fill" :style="{ width: health.cadence + '%' }"></div></div><b>{{ health.cadence }}</b></div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <div v-if="insights.length" class="sap-card">
        <span class="sap-card-t">温和洞察</span>
        <ul class="sap-insights">
          <li v-for="(ins, i) in insights" :key="i">✦ {{ ins }}</li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.sap-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}
.sap-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.sap-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 2px;
  color: var(--sr-accent-text, var(--accent-text));
}
.sap-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}
.sap-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg) 0;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.sap-empty-icon {
  font-size: var(--hf-icon-lg);
  opacity: 0.5;
}
.sap-empty p {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  text-align: center;
  margin: 0;
  max-width: 320px;
}
.sap-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.sap-card-t {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--sr-accent-text-rgb, var(--accent-text-rgb)), 0.6);
  letter-spacing: 1px;
}
.sap-ov-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.sap-ov-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.05);
}
.sap-ov-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
}
.sap-ov-cell b {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--sr-accent-text, var(--accent-text));
  line-height: 1.1;
}
.sap-ov-last {
  font-size: var(--hf-f-xs);
  color: rgba(var(--sr-accent-text-rgb, var(--accent-text-rgb)), 0.5);
  margin: 0;
}
.sap-season-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.sap-season-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sap-season-label {
  width: 46px;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.sap-season-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  overflow: hidden;
}
.sap-season-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  min-width: 4px;
}
.sap-season-fill.spring { background: linear-gradient(90deg, rgba(var(--sr-season-spring-rgb, var(--accent-rgb)), 0.6), rgba(var(--sr-season-spring-rgb, var(--accent-rgb)), 0.35)); }
.sap-season-fill.summer { background: linear-gradient(90deg, rgba(var(--sr-season-summer-rgb, var(--danger-rgb)), 0.6), rgba(var(--sr-season-summer-rgb, var(--danger-rgb)), 0.35)); }
.sap-season-fill.autumn { background: linear-gradient(90deg, rgba(var(--sr-season-autumn-rgb, 251, 146, 60), 0.6), rgba(var(--sr-season-autumn-rgb, 251, 146, 60), 0.35)); }
.sap-season-fill.winter { background: linear-gradient(90deg, rgba(var(--sr-season-winter-rgb, 124, 184, 255), 0.6), rgba(var(--sr-season-winter-rgb, 124, 184, 255), 0.35)); }
.sap-season-meta {
  width: 74px;
  text-align: right;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.sap-health-main {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sap-health-score {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-bold);
  color: var(--sr-accent-text, var(--accent-text));
  line-height: 1;
}
.sap-health-label {
  --sap-good-rgb: 124, 184, 255;
  --sap-good-fg: #8fbeff;
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  /* W2 对比度（2026-10-30 实测）：基础态 label 真实压在 .sap-card 中灰块上（background: var(--card-bg)）。
     原 color alpha 0.7 + 红底 0.1 ⇒ 深 2.69 / 浅 2.89 双不达标。
     提前景 alpha 至 1.0；深底把自身底压暗到 rgba(0,0,0,0.18)（中灰块上暗字无解，只能翻底色），
     浅底还原红底 0.1（见下方 [data-bg='light'] .sap-health-label:not(.good)）。 */
  background: rgba(0, 0, 0, 0.18);
  color: rgba(var(--sr-accent-text-rgb, var(--accent-text-rgb)), 1);
}
.sap-health-label.good {
  background: rgba(var(--sap-good-rgb), 0.12);
  color: var(--sap-good-fg, #8fbeff);
}
.sap-health-bars {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sap-hbar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sap-hbar span {
  width: 32px;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}
.sap-hbar-track {
  flex: 1;
  height: 7px;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  overflow: hidden;
}
.sap-hbar-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.5);
}
.sap-hbar b {
  width: 26px;
  text-align: right;
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}
.sap-insights {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sap-insights li {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}


/* ==== 浅底可读性覆写（只动浅底；深底逐字节不变）==== */
[data-bg='light'] .sap-empty-icon,
[data-bg='light'] .sap-empty p {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.74);
}

/* 副标题：原 α0.5 朱砂 ⇒ 浅底 2.05:1；改实色文字通道 ⇒ 4.33:1。
   ⚠️ 仍低于 4.5：根因是 composable 的 BG_LIGHT=#f7f6f2 比本卡片实际底色
   (243,236,230) 更亮，ensureContrast 推出的文字偏浅。属四包色值级问题，另行决策。 */
[data-bg='light'] .sap-sub {
  color: var(--sr-accent-text, var(--accent-text));
}


/* 空态图标：opacity:0.5 属「用 opacity 稀释文字/图标」反模式，浅底把 emoji 洗成 1.97:1。
   弱化应交由颜色 alpha 承担 ⇒ 浅底取消 opacity 稀释。 */
[data-bg='light'] .sap-empty-icon {
  opacity: 1;
}
[data-bg='light'] .sap-health-label:not(.good) {
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}
[data-bg='light'] .sap-health-label.good {
  --sap-good-rgb: 58, 110, 165;
  --sap-good-fg: #2e5a8f;
}
</style>