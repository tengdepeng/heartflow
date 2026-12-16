<template>
  <section class="rap">
    <div class="hf-panel-head rap-head">
      <div class="rap-title-wrap">
        <span class="hf-panel-title rap-title">🎵 运动节奏</span>
        <span class="hf-panel-sub rap-sub">频率 · 多样性 · 强度 · 最佳时刻</span>
      </div>
      <span class="rap-tag">{{ analysis.frequencyScore }} 分</span>
    </div>

    <EmptyState v-if="!records.length" title="记录运动后，这里会分析你的运动节奏与最佳时刻。" :glow="false" cta-label="" />

    <template v-else>
      <!-- 频率 + 多样性 -->
      <div class="rap-scores">
        <div class="rap-score">
          <span class="rap-score-label">运动频率</span>
          <div class="rap-bar"><i :style="{ width: analysis.frequencyScore + '%' }"></i></div>
          <b>{{ analysis.frequencyScore }}</b>
        </div>
        <div class="rap-score">
          <span class="rap-score-label">运动多样</span>
          <div class="rap-bar"><i :style="{ width: analysis.varietyScore + '%' }"></i></div>
          <b>{{ analysis.varietyScore }}</b>
        </div>
      </div>

      <!-- 强度分布 -->
      <div class="rap-block">
        <span class="rap-block-label">强度分布</span>
        <div class="rap-intensities">
          <div v-for="i in intensityOrder" :key="i" class="rap-intensity">
            <span class="rap-intensity-dot" :style="{ background: intensityColor(i) }"></span>
            <span class="rap-intensity-label">{{ intensityLabel(i) }}</span>
            <span class="rap-intensity-count">{{ analysis.intensityDistribution[i] || 0 }} 次</span>
          </div>
        </div>
      </div>

      <!-- 类型分布 -->
      <div v-if="analysis.typeDistribution.length" class="rap-block">
        <span class="rap-block-label">类型分布</span>
        <div v-for="t in analysis.typeDistribution" :key="t.type" class="rap-type">
          <span class="rap-type-icon">{{ typeIcon(t.type) }}</span>
          <span class="rap-type-label">{{ typeLabel(t.type) }}</span>
          <div class="rap-bar"><i :style="{ width: t.percentage + '%' }"></i></div>
          <span class="rap-type-pct">{{ t.percentage }}%</span>
        </div>
      </div>

      <!-- 最佳时刻 -->
      <div class="rap-best">
        <div class="rap-best-item">
          <span class="rap-best-label">最佳运动日</span>
          <b>{{ analysis.bestDayOfWeek }}</b>
        </div>
        <div class="rap-best-item">
          <span class="rap-best-label">最佳时段</span>
          <b>{{ analysis.bestTimeOfDay }}</b>
        </div>
      </div>

      <!-- 建议 -->
      <div class="rap-advice">
        <p class="rap-advice-line">{{ analysis.recoverySuggestion }}</p>
        <p class="rap-advice-line rap-advice-next">{{ analysis.nextGoalSuggestion }}</p>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMovement, useRhythmAnalysis, movesToRecords, deriveRhythm } from '../modules/movement'
import { MOVEMENT_TYPE_META, MOVEMENT_INTENSITY_META } from '../modules/movement'
import type { RhythmAnalysis as RhythmAnalysisData } from '../modules/movement'
import EmptyState from '../components/EmptyState.vue'

const movement = useMovement()
movement.load()
const ra = useRhythmAnalysis()

const records = computed(() => movesToRecords(movement.items.value))
const rhythm = computed(() => deriveRhythm(records.value))

const analysis = ref<RhythmAnalysisData>(ra.analyzeRhythm([], rhythm.value))

watch(records, () => {
  analysis.value = ra.analyzeRhythm(records.value, rhythm.value)
}, { immediate: true, deep: true })

const intensityOrder = ['light', 'moderate', 'vigorous', 'extreme'] as const

function typeLabel(t: string) { return MOVEMENT_TYPE_META[t as keyof typeof MOVEMENT_TYPE_META]?.label ?? t }
function typeIcon(t: string) { return MOVEMENT_TYPE_META[t as keyof typeof MOVEMENT_TYPE_META]?.icon ?? '🎯' }
function intensityLabel(i: string) { return MOVEMENT_INTENSITY_META[i as keyof typeof MOVEMENT_INTENSITY_META]?.label ?? i }
function intensityColor(i: string) { return MOVEMENT_INTENSITY_META[i as keyof typeof MOVEMENT_INTENSITY_META]?.color ?? '#888' }
</script>

<style scoped>
.rap {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.rap-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.rap-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rap-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.rap-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 -> accent-text-rgb; light unchanged */
.rap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e3c08a; white-space: nowrap; }

.rap-scores { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.rap-score { display: flex; align-items: center; gap: var(--hf-s-sm); }
.rap-score-label { width: 62px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); flex-shrink: 0; }
.rap-bar { flex: 1; height: 6px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.rap-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(158 45% 52%), hsl(208 45% 55%)); }
.rap-score b { width: 26px; text-align: right; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); }

.rap-block { margin-bottom: var(--hf-s-md); }
.rap-block-label { display: block; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); letter-spacing: 1px; margin-bottom: var(--hf-s-sm); }
.rap-intensities { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.rap-intensity { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); font-size: var(--hf-f-xs); }
.rap-intensity-dot { width: 8px; height: 8px; border-radius: 50%; }
.rap-intensity-label { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.rap-intensity-count { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }

.rap-type { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; }
.rap-type-icon { width: 20px; text-align: center; }
.rap-type-label { width: 44px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); }
.rap-type-pct { width: 40px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }

.rap-best { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.rap-best-item { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.06); }
.rap-best-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.rap-best-item b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }

.rap-advice { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); }
.rap-advice-line { margin: 0; font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.rap-advice-next { color: rgba(var(--accent-rgb), 0.85); margin-top: var(--hf-s-xs); }

/* W2 movement 残留 rap-tag：深底 base 不动，浅底暖金 #e3c08a → 深金 #7a5916
   实测 bg rgb(225,223,234)：1.31 → 4.88（≥4.5） */
[data-bg="light"] .rap-tag { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>
