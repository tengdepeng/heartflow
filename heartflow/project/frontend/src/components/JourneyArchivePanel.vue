<template>
  <section class="jap">
    <div class="hf-panel-head jap-head">
      <div class="jap-title-wrap">
        <span class="hf-panel-title jap-title">🧭 旅程档案</span>
        <span class="hf-panel-sub jap-sub">出发、停留、归来，皆是足迹的叙事</span>
      </div>
      <span v-if="stats.total" class="jap-tag" :style="tagStyle">{{ stats.total }} 段旅程</span>
    </div>

    <!-- 旅程分界间隔调参（并入 JourneyPanel 独有能力 INCR-395） -->
    <label class="jap-config">
      <span class="jap-config-label">旅程分界间隔</span>
      <input v-model.number="gapInput" type="range" min="1" max="120" @input="applyGap" class="jap-config-range" />
      <span class="jap-config-val"><b>{{ gapInput }}</b> 天</span>
    </label>
    <p class="jap-config-hint">相邻两次足迹相隔超过该天数，视为一段新旅程。</p>

    <!-- 空态引导 -->
    <div v-if="!stats.total" class="jap-empty">
      <p class="jap-empty-title">旅程未启</p>
      <p class="jap-empty-desc">
        足迹还空着。记下第一段行程，它会在这里串成一段旅程——出发、停留、归来，皆是足迹的叙事。
      </p>
    </div>

    <template v-else>
      <!-- 旅程概览 -->
      <div class="jap-stats">
        <div class="jap-stat"><b>{{ stats.total }}</b><span>旅程</span></div>
        <div class="jap-stat"><b>{{ stats.totalDays }}</b><span>覆盖天数</span></div>
        <div class="jap-stat"><b>{{ stats.avgDays }}</b><span>平均时长</span></div>
        <div class="jap-stat"><b>{{ stats.longestDays }}</b><span>最长旅程</span></div>
      </div>

      <!-- 旅程清单 -->
      <div class="jap-block">
        <span class="jap-block-title">旅程足迹 · {{ journeys.length }}</span>
        <div v-for="j in journeys" :key="j.id" class="jap-row">
          <div class="jap-row-head">
            <span class="jap-row-regions">{{ j.regions.join('、') }}</span>
            <span class="jap-row-days">{{ j.spanDays }} 天</span>
          </div>
          <div class="jap-row-meta">
            {{ j.startDate }} → {{ j.endDate }} · {{ j.stops }} 站
            <span class="jap-span" :style="{ color: spanColor(j) }">· 跨度 {{ journeySpanScore(j) }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="jap-insights">
        <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useJourneyEngine, journeySpanScore, journeyInsights } from '../modules/journey'
import type { Journey } from '../modules/journey'
import type { FootprintRecord } from '../modules/footprint'

const props = defineProps<{ records: FootprintRecord[] }>()

const engine = useJourneyEngine()

const gapInput = ref(engine.config.value.maxGapDays)
function applyGap(): void {
  engine.setMaxGapDays(gapInput.value)
}

const journeys = computed(() => engine.journeysFrom(props.records))
const stats = computed(() => engine.computeJourneyStats(journeys.value))
const insights = computed(() => journeyInsights(journeys.value))

const tagStyle = computed(() => ({
  background: 'rgba(240, 192, 64, 0.12)',
  color: '#f0c040',
}))

function spanColor(j: Journey): string {
  const s = journeySpanScore(j)
  if (s >= 70) return '#f0c040'
  if (s >= 40) return '#8a9a7a'
  return '#c46a5a'
}
</script>

<style scoped>
.jap {
  margin: var(--hf-s-sm) auto 0;
  max-width: 560px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(15, 13, 20, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.jap-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.jap-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.jap-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.jap-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 -> accent-text-rgb; light unchanged */
.jap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); white-space: nowrap; }

.jap-config { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.5); margin: 0 var(--hf-s-xs) var(--hf-s-xs); }
.jap-config-label { color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.85); }
.jap-config-range { flex: 1; accent-color: var(--warning); }
.jap-config-val { color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.7); white-space: nowrap; }
.jap-config-val b { color: var(--warning); font-weight: var(--hf-fw-medium); }
.jap-config-hint { margin: 0 var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.85); }

.jap-empty { padding: var(--hf-s-sm) 0 var(--hf-s-xs); }
.jap-empty-title { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.7); margin: 0 0 var(--hf-s-xs); }
.jap-empty-desc { font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.85); margin: 0; }

.jap-stats { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.jap-stat {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface));
}
.jap-stat b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--warning); }
.jap-stat span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.4); }

.jap-block { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.jap-block-title { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.5); margin-bottom: var(--hf-s-xxs); }
.jap-row {
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-card, var(--bg-surface));
}
.jap-row-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.jap-row-regions { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.jap-row-days { font-size: var(--hf-f-xs); color: var(--warning); flex-shrink: 0; }
.jap-row-meta { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.45); }
.jap-span { font-size: var(--hf-f-xs); }

.jap-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.jap-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.6); }
.jap-insights li::before { content: '· '; color: rgba(var(--accent-rgb), 0.85); }
</style>
