<template>
  <section class="lgrid" aria-label="生命格子">
    <div class="lgrid-head">
      <div class="lgrid-titles">
        <span class="lgrid-title">◍ 生命格子</span>
        <span class="lgrid-sub">把度过的时光，铺成一片星光</span>
      </div>
      <div class="lgrid-gran" role="group" aria-label="粒度切换">
        <button type="button" :class="{ active: gran === 'week' }" @click="gran = 'week'">周</button>
        <button type="button" :class="{ active: gran === 'month' }" @click="gran = 'month'">月</button>
      </div>
    </div>

    <p v-if="isDefaultBirth" class="lgrid-hint">尚未设置真实出生日期，先在下面对齐你的生辰。</p>

    <div class="lgrid-setup">
      <label class="lgrid-field">
        <span>出生日期</span>
        <input type="date" :value="config.birthDate" @change="onBirth" />
      </label>
      <span class="lgrid-summary">已度过 {{ overview.elapsed.years }} 年 {{ overview.elapsed.months }} 个月</span>
    </div>

    <div class="lgrid-legend" aria-hidden="true">
      <span><i class="sw sw-lived"></i>已度</span>
      <span><i class="sw sw-current"></i>当下</span>
      <span><i class="sw sw-milestone"></i>里程碑</span>
      <span><i class="sw sw-future"></i>未来</span>
    </div>

    <div
      class="lgrid-grid"
      :style="{ gridTemplateColumns: `repeat(${grid.perRow}, 1fr)` }"
      role="img"
      :aria-label="`生命格子（${gran === 'week' ? '周' : '月'}粒度），已度 ${grid.livedCount} / ${grid.totalCells}`"
    >
      <span
        v-for="c in grid.cells"
        :key="c.index"
        class="lgrid-cell"
        :class="{ lived: c.lived, current: c.isCurrent, milestone: !!c.milestone }"
        :title="cellTitle(c)"
      ></span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useLifeEpoch, buildLifeGrid, DEFAULT_LIFE_CONFIG } from '../modules/life-epoch/life-epoch'

const { config, overview, setBirthDate } = useLifeEpoch()

const gran = ref<'week' | 'month'>('week')
const isDefaultBirth = computed(() => config.value.birthDate === DEFAULT_LIFE_CONFIG.birthDate)

const grid = computed(() => buildLifeGrid(config.value, gran.value))

function onBirth(e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (v) setBirthDate(v)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function cellTitle(c: { start: Date; milestone: string | null; isCurrent: boolean }): string {
  const d = c.start
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const parts = [date]
  if (c.milestone) parts.push(c.milestone)
  if (c.isCurrent) parts.push('当下')
  return parts.join(' · ')
}
</script>

<style scoped>
.lgrid {
  position: relative;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.lgrid-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.lgrid-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lgrid-title {
  font-size: 14px;
  color: rgba(var(--accent-rgb), 0.7);
  letter-spacing: 2px;
}

.lgrid-sub {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.35);
  letter-spacing: 1px;
}

.lgrid-gran {
  display: inline-flex;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: 8px;
  overflow: hidden;
}

.lgrid-gran button {
  font-size: 12px;
  padding: 4px 14px;
  color: rgba(var(--accent-rgb), 0.55);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.lgrid-gran button + button {
  border-left: 1px solid rgba(var(--accent-rgb), 0.18);
}

.lgrid-gran button.active {
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.14);
}

.lgrid-hint {
  margin: 10px 0 0;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
}

.lgrid-setup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.lgrid-field {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(var(--accent-rgb), 0.55);
}

.lgrid-field input {
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 12px;
  color: var(--text, #e8e4dc);
}

.lgrid-summary {
  font-size: 12px;
  color: rgba(var(--accent-rgb), 0.6);
}

.lgrid-legend {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  margin: 12px 0 8px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.45);
}

.lgrid-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.sw {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
}

.sw-lived {
  background: rgba(var(--accent-rgb), 0.45);
}

.sw-current {
  background: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.sw-milestone {
  background: var(--accent);
}

.sw-future {
  background: rgba(var(--accent-rgb), 0.08);
}

.lgrid-grid {
  display: grid;
  gap: 2px;
  max-height: 46vh;
  overflow-y: auto;
  padding-right: 2px;
}

.lgrid-cell {
  aspect-ratio: 1;
  min-width: 0;
  border-radius: 2px;
  background: rgba(var(--accent-rgb), 0.06);
}

.lgrid-cell.lived {
  background: rgba(var(--accent-rgb), 0.45);
}

.lgrid-cell.milestone {
  background: var(--accent);
}

.lgrid-cell.current {
  background: var(--accent);
  box-shadow: 0 0 0 1.5px var(--accent), 0 0 7px rgba(var(--accent-rgb), 0.7);
}

/* 细滚动条 */
.lgrid-grid::-webkit-scrollbar {
  width: 6px;
}

.lgrid-grid::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.2);
  border-radius: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .lgrid-gran button {
    transition: none;
  }
}
</style>
