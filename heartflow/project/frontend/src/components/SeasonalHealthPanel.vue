<template>
  <section class="shp">
    <div class="hf-panel-head shp-head">
      <div class="shp-title-wrap">
        <span class="hf-panel-title shp-title">🏮 岁时气象</span>
        <span class="hf-panel-sub shp-sub">把节气的流转看成一座院子的时序：哪些时节被拾起，哪些还候着时令</span>
      </div>
      <span class="shp-tag">{{ health.label }}</span>
    </div>

    <!-- 岁时圆环 + 三轴 -->
    <div class="shp-main">
      <div class="shp-ring" :style="{ background: ringStyle }">
        <span class="shp-ring-num">{{ health.score }}<i>/100</i></span>
      </div>
      <div class="shp-axes">
        <div class="shp-axis">
          <span class="shp-axis-label">广度 · 覆盖时节</span>
          <div class="shp-bar"><i :style="{ width: health.breadth + '%' }"></i></div>
          <b>{{ health.breadth }}</b>
        </div>
        <div class="shp-axis">
          <span class="shp-axis-label">深度 · 重复拾起</span>
          <div class="shp-bar"><i :style="{ width: health.depth + '%' }"></i></div>
          <b>{{ health.depth }}</b>
        </div>
        <div class="shp-axis">
          <span class="shp-axis-label">节律 · 近日归来</span>
          <div class="shp-bar"><i :style="{ width: health.cadence + '%' }"></i></div>
          <b>{{ health.cadence }}</b>
        </div>
      </div>
    </div>

    <!-- 概览指标 -->
    <div class="shp-metrics">
      <div class="shp-metric"><b>{{ ov.total }}</b><span>仪式</span></div>
      <div class="shp-metric"><b>{{ ov.awakened }}</b><span>已拾起</span></div>
      <div class="shp-metric"><b>{{ ov.doneThisYear }}</b><span>今年完成</span></div>
      <div class="shp-metric"><b>{{ ov.coveredSeasons }}</b><span>覆盖季节</span></div>
      <div class="shp-metric"><b>{{ ov.streak }}</b><span>连续天数</span></div>
    </div>

    <!-- 季节分布 -->
    <div class="shp-seasons">
      <div v-for="row in rows" :key="row.season" class="shp-season">
        <span class="shp-season-icon">{{ row.icon }}</span>
        <span class="shp-season-label">{{ row.label }}</span>
        <div class="shp-season-bar">
          <i :style="{ width: row.doneRate + '%' }"></i>
        </div>
        <span class="shp-season-count">{{ row.completedCount }}/{{ row.ritualCount }}</span>
      </div>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="insights.length" class="shp-insights">
      <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { SeasonalRitual } from '../modules/seasonal'
import {
  seasonalOverview,
  seasonRows,
  seasonHealth,
  seasonalInsights,
} from '../modules/seasonal/seasonal-analytics'

const props = defineProps<{ rituals: SeasonalRitual[] }>()

const ov = ref(seasonalOverview([], new Date()))
const rows = ref(seasonRows([]))
const health = ref(seasonHealth([], new Date()))
const insights = ref<string[]>([])

function refresh() {
  const now = new Date()
  ov.value = seasonalOverview(props.rituals, now)
  rows.value = seasonRows(props.rituals)
  health.value = seasonHealth(props.rituals, now)
  insights.value = seasonalInsights(props.rituals, now, 4)
}

watch(
  () => props.rituals,
  () => refresh(),
  { deep: true }
)

// 岁时圆环：低→暖褐，高→青金节序
const ringStyle = computed(() => {
  const s = health.value.score
  const hue = s >= 80 ? 168 : s >= 60 ? 150 : s >= 40 ? 38 : 20
  return `conic-gradient(hsl(${hue} 55% 55%) ${s * 3.6}deg, rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.08) ${s * 3.6}deg)`
})

refresh()
</script>

<style scoped>
.shp {
  --shp-disc-rgb: 18, 14, 11;
  --shp-ring-fg: #ecd6b5;
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.shp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.shp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.shp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.shp-sub { font-size: var(--hf-f-xs); color: var(--text-bright); }
.shp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.12); color: var(--w2-shp-tag-fg, #e0b88a); white-space: nowrap; }

.shp-main { display: flex; align-items: center; gap: var(--hf-s-xl); margin-bottom: var(--hf-s-lg); }
.shp-ring {
  width: 92px; height: 92px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  position: relative; flex-shrink: 0;
}
.shp-ring::before { content: ''; position: absolute; inset: var(--hf-s-sm); border-radius: 50%; background: rgba(var(--shp-disc-rgb), 0.92); }
.shp-ring-num { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-regular); color: var(--shp-ring-fg, #ecd6b5); letter-spacing: 0.5px; }
.shp-ring-num i { font-style: normal; font-size: var(--hf-f-micro); opacity: 0.5; }

.shp-axes { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.shp-axis { display: flex; align-items: center; gap: var(--hf-s-sm); }
.shp-axis-label { width: 84px; font-size: var(--hf-f-xs); color: var(--w2-shp-axis-label-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55)); flex-shrink: 0; }
.shp-bar { flex: 1; height: 6px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.shp-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(168 55% 55%), hsl(150 50% 60%)); }
.shp-axis b { width: 26px; text-align: right; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); }

.shp-metrics { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); }
.shp-metric { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); }
.shp-metric b { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.shp-metric span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }

.shp-seasons { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.shp-season { display: flex; align-items: center; gap: var(--hf-s-sm); }
.shp-season-icon { width: 20px; text-align: center; }
.shp-season-label { width: 18px; font-size: var(--hf-f-xs); color: var(--w2-shp-season-label-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65)); }
.shp-season-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.shp-season-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(150 50% 55%), hsl(168 55% 60%)); transition: width var(--hf-motion-3xl) var(--hf-ease-spring); }
.shp-season-count { width: 44px; text-align: right; font-size: var(--hf-f-xs); color: var(--w2-shp-season-count-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6)); }

.shp-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.shp-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.shp-insights li::before { content: '· '; color: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.5); }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .shp-tag { --w2-shp-tag-fg: #875924; }
[data-bg="light"] .shp-axis-label { --w2-shp-axis-label-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .shp-season-label { --w2-shp-season-label-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .shp-season-count { --w2-shp-season-count-fg: rgba(62, 52, 40, 0.9); }


/* ==== 浅底可读性覆写（只动浅底；深底逐字节不变）==== */
[data-bg='light'] .shp-metric > span,
[data-bg='light'] .shp-insights > li {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.74);
}
</style>