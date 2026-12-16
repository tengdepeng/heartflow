<template>
  <section class="sgs-panel">
    <header class="hf-panel-head sgs-head">
      <div>
        <h4 class="hf-panel-title sgs-title">🌠 观星地点库</h4>
        <p class="sgs-hint">精选国内暗夜/观星/天文台，设为观测地即驱动上方星图投影</p>
      </div>
      <span class="sgs-count">{{ CURATED_SPOTS.length }} 处</span>
    </header>

    <div class="sgs-controls">
      <input
        class="sgs-search"
        type="search"
        v-model="query"
        placeholder="搜索地名 / 省份 / 特色"
        aria-label="搜索观星地点"
      />
      <select class="sgs-prov" v-model="province" aria-label="按省份筛选">
        <option value="">全部省份</option>
        <option v-for="p in provinces" :key="p" :value="p">{{ p }}</option>
      </select>
    </div>

    <p class="sgs-current" v-if="selectedSpot">
      <span>📌 当前观测地：<b>{{ selectedSpot.name }}</b>
        （{{ selectedSpot.lat }}°N · {{ selectedSpot.lng }}°E · {{ selectedSpot.altitude }}m）</span>
      <button class="sgs-clear" type="button" @click="clearSpot">清除</button>
    </p>

    <ul class="sgs-list">
      <li
        v-for="s in displayList"
        :key="s.id"
        class="sgs-item"
        :class="{ active: s.id === selectedId }"
      >
        <div class="sgs-row">
          <span class="sgs-name">{{ s.name }}</span>
          <span class="sgs-prov">{{ s.province }}</span>
          <span class="sgs-bortle" :data-b="s.bortle">{{ bortleLabel(s.bortle) }}</span>
        </div>
        <p class="sgs-desc">{{ s.desc }}</p>
        <p class="sgs-meta">📍 {{ s.lat }}°N · {{ s.lng }}°E · ⛰ {{ s.altitude }} m</p>
        <button
          class="sgs-pick"
          type="button"
          :disabled="s.id === selectedId"
          @click="setSpot(s.id)"
        >{{ s.id === selectedId ? '✓ 已设为观测地' : '设为观测地' }}</button>
      </li>
      <li v-if="displayList.length === 0" class="sgs-empty">未找到匹配的观星地点。</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  CURATED_SPOTS,
  bortleLabel,
  filterByProvince,
  searchSpots,
  sortByDarkness,
  useStargazingSpots,
} from '../modules/sky'

const { selectedId, selectedSpot, provinces, setSpot, clearSpot } = useStargazingSpots()

const query = ref('')
const province = ref('')

const displayList = computed<typeof CURATED_SPOTS>(() =>
  sortByDarkness(filterByProvince(searchSpots(CURATED_SPOTS, query.value), province.value), true),
)
</script>

<style scoped>
.sgs-panel {
  margin-top: var(--hf-s-lg); padding-top: var(--hf-s-md); border-top: 1px dashed rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
}
.sgs-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.sgs-title { margin: 0; }
.sgs-hint { margin: var(--hf-s-xs) 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.62; }
.sgs-count { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); opacity: 0.9; white-space: nowrap; }
.sgs-controls { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); flex-wrap: wrap; }
.sgs-search {
  flex: 1 1 200px; min-width: 160px; padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-sm);
  border: 1px solid rgba(148, 163, 184, 0.28); border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: inherit;
}
.sgs-prov {
  padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-xs);
  border: 1px solid rgba(148, 163, 184, 0.28); border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--w2-sgs-prov-fg, inherit);
}
.sgs-current {
  margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); opacity: 0.92;
  display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap;
}
.sgs-clear {
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(138, 180, 255, 0.4);
  border-radius: var(--hf-r-pill); background: rgba(138, 180, 255, 0.1); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); cursor: pointer;
}
.sgs-list {
  list-style: none; margin: 0; padding: 0;
  max-height: 360px; overflow-y: auto; display: grid; gap: var(--hf-s-sm);
}
.sgs-item {
  padding: var(--hf-s-md) var(--hf-s-md); border: 1px solid rgba(148, 163, 184, 0.22); border-radius: var(--hf-r-md);
  background: var(--bg-surface); transition: border-color calc(var(--hf-motion-sm) + 10ms), background calc(var(--hf-motion-sm) + 10ms);
}
.sgs-item.active { border-color: rgb(var(--hf-ink-azure-138-180-255-rgb)); background: rgba(138, 180, 255, 0.12); }
.sgs-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.sgs-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.sgs-prov { font-size: var(--hf-f-xs); opacity: 0.6; }
.sgs-bortle {
  margin-left: auto; font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(148, 163, 184, 0.3); opacity: 1; white-space: nowrap; color: var(--w2-sgs-bortle-fg, inherit);
}
.sgs-bortle[data-b="1"], .sgs-bortle[data-b="2"] { color: var(--w2-sgs-bortle-fg, #6ee7b7); border-color: rgba(110, 231, 183, 0.5); }
.sgs-bortle[data-b="3"], .sgs-bortle[data-b="4"] { color: var(--w2-sgs-bortle-fg, var(--warning)); border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5); }
.sgs-bortle[data-b="5"], .sgs-bortle[data-b="6"] { color: var(--w2-sgs-bortle-fg, #f59e0b); border-color: rgba(245, 158, 11, 0.5); }
.sgs-bortle[data-b="7"], .sgs-bortle[data-b="8"], .sgs-bortle[data-b="9"] { color: var(--w2-sgs-bortle-fg, var(--error)); border-color: rgba(239, 68, 68, 0.5); }
.sgs-desc { margin: var(--hf-s-sm) 0 var(--hf-s-xs); font-size: var(--hf-f-xs); line-height: 1.5; opacity: 0.82; }
.sgs-meta { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); opacity: 0.6; }
.sgs-pick {
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(138, 180, 255, 0.45);
  border-radius: var(--hf-r-pill); background: rgba(138, 180, 255, 0.12); color: var(--w2-sgs-pick-fg, #8ab4ff); cursor: pointer;
  transition: all calc(var(--hf-motion-sm) + 10ms);
}
.sgs-pick:hover:not(:disabled) { background: rgba(138, 180, 255, 0.22); }
.sgs-pick:disabled { opacity: 0.55; cursor: default; }
.sgs-empty { padding: var(--hf-s-lg); text-align: center; font-size: var(--hf-f-sm); opacity: 0.55; }

/* W2 浅底对比度补偿：浅色背景下文字/语义色翻深（深底 fallback 保持原值，零视觉变化） */
[data-bg="light"] .sgs-prov { --w2-sgs-prov-fg: var(--text-secondary); opacity: 1; }
[data-bg="light"] .sgs-pick { --w2-sgs-pick-fg: #1a4fb0; }
[data-bg="light"] .sgs-bortle { --w2-sgs-bortle-fg: var(--text-secondary); opacity: 1; }
[data-bg="light"] .sgs-bortle[data-b="1"], [data-bg="light"] .sgs-bortle[data-b="2"] { --w2-sgs-bortle-fg: #0f7a52; }
[data-bg="light"] .sgs-bortle[data-b="3"], [data-bg="light"] .sgs-bortle[data-b="4"] { --w2-sgs-bortle-fg: #8a6200; }
[data-bg="light"] .sgs-bortle[data-b="5"], [data-bg="light"] .sgs-bortle[data-b="6"] { --w2-sgs-bortle-fg: #9a5b00; }
[data-bg="light"] .sgs-bortle[data-b="7"], [data-bg="light"] .sgs-bortle[data-b="8"], [data-bg="light"] .sgs-bortle[data-b="9"] { --w2-sgs-bortle-fg: #b3261e; }
[data-bg="light"] .sgs-count { color: #1a4fb0; } /* 亮蓝 1.76→深蓝 5.0 */
</style>
