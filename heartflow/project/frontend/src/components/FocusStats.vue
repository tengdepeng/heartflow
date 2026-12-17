<template>
  <div class="focus-stats">
    <div class="stat-item">
      <span class="stat-icon">◌</span>
      <div class="stat-copy">
        <span class="stat-value">{{ sessions }}</span>
        <span class="stat-label">今日沉淀</span>
      </div>
    </div>
    <div class="stat-item">
      <span class="stat-icon">·</span>
      <div class="stat-copy">
        <span class="stat-value">{{ formattedDuration }}</span>
        <span class="stat-label">本轮流动</span>
      </div>
    </div>
    <div class="stat-item stat-item--progress">
      <div class="stat-copy stat-copy--progress">
        <span class="stat-value">{{ progressPercent }}%</span>
        <span class="stat-label">脉动进度</span>
      </div>
      <div
        class="mini-progress"
        role="progressbar"
        aria-label="本轮专注进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="progressPercent"
      >
        <div class="mini-bar" :style="{ width: `${clampedProgress * 100}%` }" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  sessions: number
  currentDuration: number
  progress: number
}>()

const clampedProgress = computed(() => {
  const p = Number(props.progress)
  return Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0
})

const formattedDuration = computed(() => {
  const raw = Number(props.currentDuration)
  const s = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
})

const progressPercent = computed(() => Math.round(clampedProgress.value * 100))
</script>

<style scoped>
.focus-stats {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  row-gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  max-width: 100%;
  flex-wrap: wrap;
  justify-content: center;
  background: var(--hf-overlay-white-2);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-6);
  backdrop-filter: blur(12px);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.16);
}

.stat-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  min-height: 52px;
  padding: 0 var(--hf-s-xs);
  min-width: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.56);
}

.stat-item--progress {
  min-width: clamp(120px, 34vw, 140px);
}

.stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  font-size: var(--hf-icon-micro);
  opacity: 0.72;
}

.stat-copy {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.stat-value {
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-white-rgb), 0.9);
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: var(--hf-f-xs);
  /* W2 第48批：原 opacity:0.68 × 继承色 0.56 ⇒ 有效 α≈0.38（深 3.58 / 浅 2.31）。
     去容器弱化，改元素级语义色：深底提亮、浅底深墨，浅底覆写只改本组件。 */
  color: var(--w2-fs-statlabel-fg, rgba(var(--hf-ink-white-rgb), 0.8));
}
[data-bg="light"] .stat-label { --w2-fs-statlabel-fg: rgba(31, 27, 22, 0.85); }

.stat-copy--progress {
  min-width: 56px;
}

.mini-progress {
  width: 72px;
  height: 6px;
  background: var(--hf-overlay-white-7);
  border-radius: var(--hf-r-pill);
  overflow: hidden;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.18);
}

.mini-bar {
  height: 100%;
  background: linear-gradient(90deg, rgba(134, 198, 255, 0.72), rgba(194, 185, 255, 0.92));
  border-radius: var(--hf-r-pill);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
  box-shadow: 0 0 10px rgba(194, 185, 255, 0.35);
}
</style>
