<template>
  <section class="sp-panel" aria-label="空间格局">
    <div class="hf-panel-head sp-panel-head">
      <span class="hf-panel-title sp-panel-title">🧿 空间格局</span>
      <span class="hf-panel-sub sp-panel-sub">四象方位 · 探索版图</span>
    </div>

    <div class="sp-block">
      <span class="sp-block-label">
        方位覆盖 {{ pattern.coverage }}/4<template v-if="pattern.dominant"> · 主聚 {{ dominantLabel }}</template>
      </span>
      <div class="sp-grid">
        <div
          v-for="q in pattern.quadrants"
          :key="q.key"
          class="sp-quad"
          :class="{ dominant: q.key === pattern.dominant, empty: q.count === 0 }"
          :style="{ borderColor: q.color }"
        >
          <span class="sp-quad-icon" :style="{ color: q.color }">{{ q.icon }}</span>
          <span class="sp-quad-name">{{ q.animal }} · {{ q.label }}方</span>
          <span class="sp-quad-count">{{ q.count }}</span>
          <div class="sp-quad-bar"><div class="sp-quad-fill" :style="{ width: q.pct + '%', background: q.color }" /></div>
          <span class="sp-quad-places">{{ q.places.slice(0, 3).join('、') }}<template v-if="q.places.length > 3">…</template></span>
        </div>
      </div>
      <div v-if="pattern.nsSpread || pattern.ewSpread" class="sp-span">
        空间跨度 南北 {{ pattern.nsSpread }}° × 东西 {{ pattern.ewSpread }}°
      </div>
    </div>

    <div class="sp-block" v-if="insights.length">
      <span class="sp-block-label">格局洞察</span>
      <p v-for="(ins, i) in insights" :key="i" class="sp-insight">{{ ins }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Place } from '../modules/map/map'
import {
  spatialPatternOverview,
  spatialInsights,
  QUADRANT_MAP,
} from '../modules/map/spatial-pattern'

const props = defineProps<{ places: Place[] }>()

const pattern = computed(() => spatialPatternOverview(props.places))
const insights = computed(() => spatialInsights(props.places))
const dominantLabel = computed(() =>
  pattern.value.dominant ? QUADRANT_MAP[pattern.value.dominant].animal : '',
)
</script>

<style scoped>
.sp-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.sp-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.sp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.sp-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.sp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.sp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.sp-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}
.sp-quad {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid;
  border-left: 3px solid;
}
.sp-quad.empty {
  opacity: 0.7;
}
.sp-quad-icon {
  font-size: var(--hf-icon-sm);
}
.sp-quad-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
}
.sp-quad-count {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.sp-quad-bar {
  width: 100%;
  height: 5px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.sp-quad-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
}
.sp-quad-places {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  text-align: center;
  line-height: 1.4;
  min-height: 14px;
}
.sp-span {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.sp-insight {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.7);
  padding-left: var(--hf-s-sm);
  border-left: 2px solid rgba(224, 122, 95, 0.4);
}
/* W2 map E�.sp-quad.empty op0.7 �}W��[�� � ��z�a	 */
[data-bg="light"] .sp-quad.empty .sp-quad-name,
[data-bg="light"] .sp-quad.empty .sp-quad-count { color: rgba(31, 36, 71, 1); }
</style>
