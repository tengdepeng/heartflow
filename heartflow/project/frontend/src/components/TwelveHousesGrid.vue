<template>
  <section class="sm-panel" aria-label="十二宫格">
    <div class="hf-panel-head sm-panel-head">
      <span class="hf-panel-title sm-panel-title">🔯 十二宫格</span>
      <span class="hf-panel-sub sm-panel-sub">点按自评 0~5 星</span>
    </div>

    <div class="sm-grid">
      <div v-for="h in houses" :key="h.id" class="sm-house" :class="{ rated: h.rating > 0 }">
        <span class="sm-house-icon">{{ h.icon }}</span>
        <span class="sm-house-label">{{ h.label }}</span>
        <span class="sm-house-desc">{{ h.description }}</span>
        <div class="sm-stars">
          <button
            v-for="n in 5"
            :key="n"
            class="sm-star"
            :class="{ on: n <= h.rating }"
            @click="rate(h.id, n)"
            :aria-label="`${h.label} ${n} 星`"
          >★</button>
        </div>
      </div>
    </div>

    <div class="sm-row">
      <span class="sm-chip">已评 {{ ratedCount }}/12</span>
      <span class="sm-chip">均值 {{ avg.toFixed(1) }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getSelfMirrorHousesStore } from '../modules/self-mirror'

const store = getSelfMirrorHousesStore()
const houses = computed(() => store.houses.value)
const ratedCount = computed(() => houses.value.filter(h => h.rating > 0).length)
const avg = computed(() => {
  const rated = houses.value.filter(h => h.rating > 0)
  if (!rated.length) return 0
  return rated.reduce((s, h) => s + h.rating, 0) / rated.length
})

function rate(id: string, n: number) {
  store.setRating(id, n)
}
</script>

<style scoped>
.sm-panel {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}

.sm-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sm-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.sm-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}

.sm-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}

.sm-house {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
  text-align: center;
}

.sm-house.rated {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.06);
}

.sm-house-icon {
  font-size: var(--hf-icon-sm);
}

.sm-house-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}

.sm-house-desc {
  font-size: var(--hf-f-micro);
  line-height: 1.4;
  color: var(--text-low);
  min-height: var(--hf-ctrl-mini);
}

.sm-stars {
  display: flex;
  gap: var(--hf-s-xxs);
}

.sm-star {
  background: none;
  border: none;
  padding: 0;
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-white-rgb), 0.85);
  cursor: pointer;
  transition: color var(--hf-motion-sm);
}

.sm-star.on {
  color: var(--warning);
}

[data-bg="light"] .sm-star.on {
  color: rgb(var(--hf-ink-warm-122-89-22-rgb));
}

.sm-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.sm-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-3);
  color: var(--text-medium);
}

@media (max-width: 480px) {
  .sm-grid {
    grid-template-columns: 1fr;
  }
}

/* 第57批 A4：.sm-panel rgba(--,0.42) 浅底叠中灰 rgb(148,148,148)；sub/legend α 文字 4.26~4.41。
   浅底翻卡底浅面 + 文字提 α 0.92；深底值守恒。 */
[data-bg="light"] .sm-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.85); border-color: rgba(43, 38, 32, 0.14); }
[data-bg="light"] .sm-panel-sub { color: rgba(43, 38, 32, 0.92); }
[data-bg="light"] .sm-chip { color: rgba(43, 38, 32, 0.92); }
</style>
