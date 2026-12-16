<template>
  <section class="drm-panel">
    <header class="hf-panel-head drm-head">
      <span class="hf-panel-title drm-title">🌙 梦境档案</span>
      <span v-if="overview.total" class="drm-total">{{ overview.total }} 段</span>
    </header>

    <!-- 统计速览 -->
    <div class="drm-stats">
      <div class="drm-stat">
        <span class="drm-stat-n">{{ overview.total }}</span>
        <span class="drm-stat-l">总梦境</span>
      </div>
      <div class="drm-stat">
        <span class="drm-stat-n">{{ overview.thisMonth }}</span>
        <span class="drm-stat-l">本月</span>
      </div>
      <div class="drm-stat">
        <span class="drm-stat-n">{{ overview.thisWeek }}</span>
        <span class="drm-stat-l">近7天</span>
      </div>
      <div class="drm-stat">
        <span class="drm-stat-n">{{ overview.consecutiveDays }}</span>
        <span class="drm-stat-l">连续夜</span>
      </div>
    </div>

    <!-- 梦的情绪分布 -->
    <div v-if="moods.length" class="drm-block">
      <p class="drm-block-title">梦的情绪</p>
      <div class="drm-mood-list">
        <div v-for="m in moods" :key="m.mood" class="drm-mood-row">
          <span class="drm-mood-emoji">{{ m.emoji }}</span>
          <span class="drm-mood-track"><i :style="{ width: m.pct + '%' }"></i></span>
          <span class="drm-mood-count">{{ m.count }} · {{ m.pct }}%</span>
        </div>
      </div>
    </div>

    <!-- 高频主题 -->
    <div v-if="themes.length" class="drm-block">
      <p class="drm-block-title">高频主题</p>
      <div class="drm-themes">
        <span v-for="t in themes" :key="t.tag" class="drm-theme-chip">{{ t.tag }}<b>{{ t.count }}</b></span>
      </div>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="insights.length" class="drm-insights">
      <li v-for="(ins, i) in insights" :key="i">{{ ins }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dream } from '../stores/dreamNook'
import { dreamOverview, moodDistribution, topThemes, dreamInsights } from '../modules/dream'

const props = defineProps<{ dreams: Dream[] }>()

const overview = computed(() => dreamOverview(props.dreams, new Date()))
const moods = computed(() => moodDistribution(props.dreams))
const themes = computed(() => topThemes(props.dreams, 6))
const insights = computed(() => dreamInsights(props.dreams, new Date()))
</script>

<style scoped>
.drm-panel {
  width: 100%;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.03);
  margin-bottom: var(--hf-s-2xl);
  box-sizing: border-box;
}
.drm-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.drm-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-240-232-224-rgb), 0.9); }
.drm-total { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }

.drm-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.drm-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
}
.drm-stat-n { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.drm-stat-l { font-size: var(--hf-f-micro); color: rgba(var(--accent-text-rgb), 0.85); }

.drm-block { margin-bottom: var(--hf-s-sm); }
.drm-block-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  margin: 0 0 var(--hf-s-xs);
}
.drm-mood-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.drm-mood-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.drm-mood-emoji { width: 18px; text-align: center; flex: none; }
.drm-mood-track {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-black-7);
  overflow: hidden;
}
.drm-mood-track i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.5), var(--accent));
  transition: width var(--hf-motion-2xl);
}
.drm-mood-count { width: 64px; text-align: right; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); flex: none; }

.drm-themes { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.drm-theme-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.12);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.8);
  font-size: var(--hf-f-xs);
}
.drm-theme-chip b { color: var(--accent); font-weight: var(--hf-fw-semibold); }

.drm-insights {
  margin: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
  list-style: none;
}
.drm-insights li {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  line-height: 1.7;
}
.drm-insights li + li { border-top: 1px dashed rgba(var(--accent-rgb), 0.1); padding-top: var(--hf-s-xs); }

@media (max-width: 480px) {
  .drm-stats { grid-template-columns: repeat(2, 1fr); }
}
</style>
